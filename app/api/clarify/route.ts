import { NextRequest, NextResponse } from 'next/server';
import { getServerConfig } from '@/lib/server/config';
import { callDeepSeekCompletion } from '@/lib/server/deepseek';
import { buildClarifyMessages, safeParseJsonObject } from '@/lib/server/prompt-engine';
import {
  acquireQuotaSlot,
  createRequestFingerprint,
  extractClientId,
} from '@/lib/server/quota';
import { jsonErrorResponse, requireBetaAuth } from '@/lib/server/route-helpers';
import type { IntentAnalysis } from '@/lib/types';
import { createClarifySchema } from '@/lib/validation';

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

  const parsed = createClarifySchema(config.maxInputLength).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? '输入参数校验失败' },
      { status: 400 }
    );
  }

  const clientId = extractClientId(req.headers);
  const fingerprint = createRequestFingerprint(
    clientId,
    '/api/clarify',
    JSON.stringify(parsed.data)
  );
  const slot = acquireQuotaSlot({ clientId, fingerprint, config, estimatedCalls: 1 });
  if (!slot.allowed) {
    return NextResponse.json({ error: slot.error, code: slot.code }, { status: slot.status ?? 429 });
  }

  let tokensUsed: number | null = null;
  try {
    const messages = buildClarifyMessages(parsed.data);
    const completion = await callDeepSeekCompletion(config, {
      messages,
      model: config.deepseekModel,
      maxTokens: Math.min(900, config.maxOutputTokens),
      temperature: 0.2,
      signal: req.signal,
    });
    tokensUsed = completion.usage.totalTokens;

    const json = safeParseJsonObject<Partial<IntentAnalysis>>(completion.content);
    const questions = Array.isArray(json?.questions) ? json.questions.slice(0, 3) : [];
    const analysis: IntentAnalysis = {
      goal: json?.goal || '优化用户提示词以提升任务可执行性',
      taskType: json?.taskType || parsed.data.scenario,
      complexity:
        json?.complexity === 'low' || json?.complexity === 'high' ? json.complexity : 'medium',
      missingInfo: Array.isArray(json?.missingInfo) ? json.missingInfo.slice(0, 5) : [],
      recommendedStructure: json?.recommendedStructure || 'markdown-structured',
      needsClarification: Boolean(json?.needsClarification && questions.length > 0),
      questions: questions.map((q, idx) => ({
        id: q.id || `q${idx + 1}`,
        question: q.question || '',
        placeholder: q.placeholder || '可留空以使用默认假设',
        defaultAssumption: q.defaultAssumption || '使用通用合理默认假设',
      })),
    };

    return NextResponse.json({
      analysis,
      usage: completion.usage,
    });
  } catch (err) {
    return jsonErrorResponse(err);
  } finally {
    slot.release(tokensUsed);
  }
}
