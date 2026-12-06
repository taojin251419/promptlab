import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getServerConfig } from '@/lib/server/config';
import { callDeepSeekCompletion } from '@/lib/server/deepseek';
import { buildABEvalMessages, safeParseJsonObject } from '@/lib/server/prompt-engine';
import {
  acquireQuotaSlot,
  createRequestFingerprint,
  extractClientId,
} from '@/lib/server/quota';
import { jsonErrorResponse, requireBetaAuth } from '@/lib/server/route-helpers';
import type { ABEvaluationResult } from '@/lib/types';
import { createABEvaluateSchema } from '@/lib/validation';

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

  const parsed = createABEvaluateSchema(config.maxInputLength).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? '输入参数校验失败' },
      { status: 400 }
    );
  }

  const clientId = extractClientId(req.headers);
  const fingerprint = createRequestFingerprint(
    clientId,
    '/api/ab-evaluate',
    JSON.stringify(parsed.data)
  );
  const slot = acquireQuotaSlot({ clientId, fingerprint, config, estimatedCalls: 1 });
  if (!slot.allowed) {
    return NextResponse.json({ error: slot.error, code: slot.code }, { status: slot.status ?? 429 });
  }

  let tokensUsed: number | null = null;
  try {
    // Randomize order to hide A/B source labels and mitigate position bias
    const swap = crypto.randomInt(0, 2) === 1;
    const candidate1 = swap ? parsed.data.outputB : parsed.data.outputA;
    const candidate2 = swap ? parsed.data.outputA : parsed.data.outputB;
    const candidate1Was: 'A' | 'B' = swap ? 'B' : 'A';
    const candidate2Was: 'A' | 'B' = swap ? 'A' : 'B';

    const messages = buildABEvalMessages({
      testTask: parsed.data.testTask,
      candidate1,
      candidate2,
      criteria: parsed.data.criteria,
    });

    const completion = await callDeepSeekCompletion(config, {
      messages,
      model: config.deepseekModel,
      maxTokens: Math.min(1200, config.maxOutputTokens),
      temperature: 0.1,
      signal: req.signal,
    });
    tokensUsed = completion.usage.totalTokens;

    const raw = safeParseJsonObject<{
      winner?: 'candidate1' | 'candidate2' | 'tie';
      taskCompletion?: { candidate1?: string; candidate2?: string };
      formatCompliance?: { candidate1?: string; candidate2?: string };
      logicAndFactCheck?: { candidate1?: string; candidate2?: string };
      summary?: string;
      subjectiveNote?: string;
    }>(completion.content);

    if (!raw) {
      return NextResponse.json(
        { error: '自动盲评结果解析失败，请稍后重试。', code: 'PARSE_ERROR' },
        { status: 502 }
      );
    }

    const mapWinner = (): 'A' | 'B' | 'tie' => {
      if (raw.winner === 'candidate1') return candidate1Was;
      if (raw.winner === 'candidate2') return candidate2Was;
      return 'tie';
    };

    const mapPair = (pair?: { candidate1?: string; candidate2?: string }) => {
      const c1 = pair?.candidate1 || '无说明';
      const c2 = pair?.candidate2 || '无说明';
      return swap ? { a: c2, b: c1 } : { a: c1, b: c2 };
    };

    const evaluation: ABEvaluationResult = {
      blindMapping: { candidate1Was, candidate2Was },
      winner: mapWinner(),
      taskCompletion: mapPair(raw.taskCompletion),
      formatCompliance: mapPair(raw.formatCompliance),
      logicAndFactCheck: mapPair(raw.logicAndFactCheck),
      summary: raw.summary || '盲评已完成。',
      subjectiveNote:
        raw.subjectiveNote ||
        '自动盲评仅作为辅助参考；涉及风格、创意等主观维度时，请以人工判断为主。',
      usage: completion.usage,
    };

    return NextResponse.json(evaluation);
  } catch (err) {
    return jsonErrorResponse(err);
  } finally {
    slot.release(tokensUsed);
  }
}
