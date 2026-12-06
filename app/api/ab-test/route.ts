import { NextRequest, NextResponse } from 'next/server';
import { buildUsageMetrics } from '@/lib/pricing';
import { getServerConfig } from '@/lib/server/config';
import { callDeepSeekCompletion, DeepSeekApiError } from '@/lib/server/deepseek';
import {
  acquireQuotaSlot,
  createRequestFingerprint,
  extractClientId,
} from '@/lib/server/quota';
import { requireBetaAuth } from '@/lib/server/route-helpers';
import type { ABRunOutput } from '@/lib/types';
import { createABTestSchema } from '@/lib/validation';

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

  const parsed = createABTestSchema(config.maxInputLength).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? '输入参数校验失败' },
      { status: 400 }
    );
  }

  if (!config.deepseekApiKey) {
    return NextResponse.json(
      {
        error:
          '服务端尚未配置 DEEPSEEK_API_KEY。A/B 对照实验需要真实调用 DeepSeek 模型（不会生成模拟结果）。',
        code: 'API_KEY_MISSING',
      },
      { status: 503 }
    );
  }

  const clientId = extractClientId(req.headers);
  const fingerprint = createRequestFingerprint(
    clientId,
    '/api/ab-test',
    JSON.stringify(parsed.data)
  );
  // A/B test executes 2 model calls with identical parameters
  const slot = acquireQuotaSlot({ clientId, fingerprint, config, estimatedCalls: 2 });
  if (!slot.allowed) {
    return NextResponse.json({ error: slot.error, code: slot.code }, { status: slot.status ?? 429 });
  }

  let totalTokensUsed = 0;

  async function runSingle(label: 'A' | 'B', systemPrompt: string): Promise<ABRunOutput> {
    const start = Date.now();
    try {
      const res = await callDeepSeekCompletion(config, {
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: parsed.data!.testTask },
        ],
        model: config.deepseekModel,
        maxTokens: config.maxOutputTokens,
        temperature: parsed.data!.temperature,
        signal: req.signal,
      });
      if (typeof res.usage.totalTokens === 'number') {
        totalTokensUsed += res.usage.totalTokens;
      }
      return {
        label,
        output: res.content,
        usage: res.usage,
      };
    } catch (err) {
      const msg =
        err instanceof DeepSeekApiError ? err.message : '执行该版本时发生错误。';
      return {
        label,
        output: '',
        error: msg,
        usage: buildUsageMetrics({
          status: 'unknown_interrupted',
          model: config.deepseekModel,
          latencyMs: Date.now() - start,
        }),
      };
    }
  }

  try {
    const [resultA, resultB] = await Promise.all([
      runSingle('A', parsed.data.promptA),
      runSingle('B', parsed.data.promptB),
    ]);

    return NextResponse.json({
      model: config.deepseekModel,
      temperature: parsed.data.temperature,
      resultA,
      resultB,
      note: '单次对照实验仅反映当前单样本在相同模型与参数下的真实表现，不代表普遍统计性能。',
    });
  } finally {
    slot.release(totalTokensUsed > 0 ? totalTokensUsed : null);
  }
}
