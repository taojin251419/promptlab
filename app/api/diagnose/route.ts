import { NextRequest, NextResponse } from 'next/server';
import { getServerConfig } from '@/lib/server/config';
import { callDeepSeekCompletion } from '@/lib/server/deepseek';
import { buildDiagnosisMessages, safeParseJsonObject } from '@/lib/server/prompt-engine';
import {
  acquireQuotaSlot,
  createRequestFingerprint,
  extractClientId,
} from '@/lib/server/quota';
import { jsonErrorResponse, requireBetaAuth } from '@/lib/server/route-helpers';
import type { DiagnosisDimension, DiagnosisResult } from '@/lib/types';
import { createDiagnoseSchema } from '@/lib/validation';

const DEFAULT_DIMENSION_LABELS: Array<{ key: DiagnosisDimension['key']; label: string }> = [
  { key: 'clarity', label: '目标清晰度' },
  { key: 'completeness', label: '信息完整性' },
  { key: 'executability', label: '任务可执行性' },
  { key: 'constraints', label: '约束合理性' },
  { key: 'controllability', label: '输出可控性' },
  { key: 'modelFit', label: '模型适配程度' },
];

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

  const parsed = createDiagnoseSchema(config.maxInputLength).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? '输入参数校验失败' },
      { status: 400 }
    );
  }

  const clientId = extractClientId(req.headers);
  const fingerprint = createRequestFingerprint(
    clientId,
    '/api/diagnose',
    JSON.stringify(parsed.data)
  );
  const slot = acquireQuotaSlot({ clientId, fingerprint, config, estimatedCalls: 1 });
  if (!slot.allowed) {
    return NextResponse.json({ error: slot.error, code: slot.code }, { status: slot.status ?? 429 });
  }

  let tokensUsed: number | null = null;
  try {
    const messages = buildDiagnosisMessages(parsed.data);
    const completion = await callDeepSeekCompletion(config, {
      messages,
      model: config.deepseekModel,
      maxTokens: Math.min(1600, config.maxOutputTokens),
      temperature: 0.2,
      signal: req.signal,
    });
    tokensUsed = completion.usage.totalTokens;

    const raw = safeParseJsonObject<{
      overallScore?: number;
      dimensions?: Partial<DiagnosisDimension>[];
      issues?: string[];
      suggestions?: string[];
      comparisonNote?: string;
    }>(completion.content);

    if (!raw || !Array.isArray(raw.dimensions)) {
      return NextResponse.json(
        { error: '诊断结果解析失败，请稍后重试。', code: 'PARSE_ERROR' },
        { status: 502 }
      );
    }

    const dimMap = new Map(raw.dimensions.map((d) => [d.key, d]));
    const dimensions: DiagnosisDimension[] = DEFAULT_DIMENSION_LABELS.map((item) => {
      const found = dimMap.get(item.key);
      const rawScore = typeof found?.score === 'number' ? found.score : 0;
      const clamped = Math.max(0, Math.min(100, Math.round(rawScore)));
      return {
        key: item.key,
        label: item.label,
        score: clamped,
        rationale: found?.rationale || '模型未返回该项具体依据。',
      };
    });

    const computedAvg = Math.round(
      dimensions.reduce((sum, d) => sum + d.score, 0) / dimensions.length
    );

    const result: DiagnosisResult = {
      overallScore:
        typeof raw.overallScore === 'number'
          ? Math.max(0, Math.min(100, Math.round(raw.overallScore)))
          : computedAvg,
      dimensions,
      issues: Array.isArray(raw.issues) ? raw.issues.slice(0, 8) : [],
      suggestions: Array.isArray(raw.suggestions) ? raw.suggestions.slice(0, 8) : [],
      comparisonNote: raw.comparisonNote || undefined,
      disclaimer:
        '本评分属于 DeepSeek 模型辅助诊断参考，不代表真实生产环境下的客观实验准确率；长度增加本身不会自动提升得分。',
      usage: completion.usage,
    };

    return NextResponse.json(result);
  } catch (err) {
    return jsonErrorResponse(err);
  } finally {
    slot.release(tokensUsed);
  }
}
