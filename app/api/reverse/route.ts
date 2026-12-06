import { NextRequest, NextResponse } from 'next/server';
import { getServerConfig } from '@/lib/server/config';
import { callDeepSeekCompletion } from '@/lib/server/deepseek';
import { buildReverseMessages, safeParseJsonObject } from '@/lib/server/prompt-engine';
import {
  acquireQuotaSlot,
  createRequestFingerprint,
  extractClientId,
} from '@/lib/server/quota';
import { jsonErrorResponse, requireBetaAuth } from '@/lib/server/route-helpers';
import type { ReverseEngineeringResult } from '@/lib/types';
import { createReverseSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  const auth = requireBetaAuth(req);
  if (!auth.ok) return auth.response;

  const config = getServerConfig();
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: '请求体 JSON 格式无效' }, { status: 400 });
  }

  const parsed = createReverseSchema(config.maxInputLength).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? '输入参数校验失败' },
      { status: 400 }
    );
  }

  const clientId = extractClientId(req.headers);
  const fingerprint = createRequestFingerprint(
    clientId,
    '/api/reverse',
    JSON.stringify(parsed.data)
  );
  const slot = acquireQuotaSlot({ clientId, fingerprint, config, estimatedCalls: 1 });
  if (!slot.allowed) {
    return NextResponse.json({ error: slot.error, code: slot.code }, { status: slot.status ?? 429 });
  }

  let tokensUsed: number | null = null;
  try {
    const messages = buildReverseMessages(parsed.data);
    const completion = await callDeepSeekCompletion(config, {
      messages,
      model: config.deepseekModel,
      maxTokens: config.maxOutputTokens,
      temperature: 0.35,
      signal: req.signal,
    });
    tokensUsed = completion.usage.totalTokens;

    const raw = safeParseJsonObject<{
      candidatePrompt?: string;
      analysis?: {
        structure?: string;
        toneAndStyle?: string;
        taskCharacteristics?: string;
        outputFormat?: string;
      };
    }>(completion.content);

    if (!raw || !raw.candidatePrompt) {
      return NextResponse.json(
        { error: '反向工程结果解析失败，请稍后重试。', code: 'PARSE_ERROR' },
        { status: 502 }
      );
    }

    const result: ReverseEngineeringResult = {
      candidatePrompt: raw.candidatePrompt,
      analysis: {
        structure: raw.analysis?.structure || '未提取结构特征',
        toneAndStyle: raw.analysis?.toneAndStyle || '未提取风格特征',
        taskCharacteristics: raw.analysis?.taskCharacteristics || '未提取任务特征',
        outputFormat: raw.analysis?.outputFormat || '未提取格式特征',
      },
      disclaimer:
        '提示词反向工程基于样本表面结构与风格特征推导出“可复现类似效果的候选提示词”，无法也不宣称能够还原不可知的真实原始提示词。',
      usage: completion.usage,
    };

    return NextResponse.json(result);
  } catch (err) {
    return jsonErrorResponse(err);
  } finally {
    slot.release(tokensUsed);
  }
}
