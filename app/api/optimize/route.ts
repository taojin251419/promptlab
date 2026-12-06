import { NextRequest, NextResponse } from 'next/server';
import { buildUsageMetrics } from '@/lib/pricing';
import { getServerConfig } from '@/lib/server/config';
import {
  callDeepSeekCompletion,
  DeepSeekApiError,
  streamDeepSeekCompletion,
} from '@/lib/server/deepseek';
import {
  buildExpertCritiqueMessages,
  buildOptimizeMessages,
  splitOptimizeOutput,
} from '@/lib/server/prompt-engine';
import {
  acquireQuotaSlot,
  createRequestFingerprint,
  extractClientId,
} from '@/lib/server/quota';
import { requireBetaAuth } from '@/lib/server/route-helpers';
import { createOptimizeSchema } from '@/lib/validation';

function formatSseEvent(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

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

  const parsed = createOptimizeSchema(config.maxInputLength).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? '输入参数校验失败' },
      { status: 400 }
    );
  }

  // Fail fast if API key is missing before opening SSE stream
  if (!config.deepseekApiKey) {
    return NextResponse.json(
      {
        error:
          '服务端尚未配置 DEEPSEEK_API_KEY。请在部署环境 Secrets 中配置官方 DeepSeek API Key 后重试（系统不会生成模拟结果）。',
        code: 'API_KEY_MISSING',
      },
      { status: 503 }
    );
  }

  const isExpert = parsed.data.mode === 'expert';
  const clientId = extractClientId(req.headers);
  const fingerprint = createRequestFingerprint(
    clientId,
    '/api/optimize',
    JSON.stringify(parsed.data)
  );
  const slot = acquireQuotaSlot({
    clientId,
    fingerprint,
    config,
    estimatedCalls: isExpert ? 2 : 1,
  });

  if (!slot.allowed) {
    return NextResponse.json({ error: slot.error, code: slot.code }, { status: slot.status ?? 429 });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let totalTokensTracked: number | null = null;
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(encoder.encode(formatSseEvent(event, data)));
        } catch {
          // Stream already closed by client
        }
      };

      const startedAt = Date.now();
      try {
        const baseMessages = buildOptimizeMessages(parsed.data);

        if (!isExpert) {
          // Fast & Deep modes: strictly 1 non-thinking model call via SSE stream
          send('stage', {
            stage: 'generating',
            message:
              parsed.data.mode === 'fast'
                ? '快速模式：正在生成精炼可执行提示词...'
                : '深度模式：正在综合分析意图、结构与约束并流式生成...',
          });

          const result = await streamDeepSeekCompletion(
            config,
            {
              messages: baseMessages,
              model: config.deepseekModel,
              maxTokens: config.maxOutputTokens,
              temperature: parsed.data.mode === 'fast' ? 0.3 : 0.4,
              signal: req.signal,
            },
            {
              onDelta: (chunk) => send('delta', { text: chunk }),
            }
          );

          totalTokensTracked = result.usage.totalTokens;
          const split = splitOptimizeOutput(result.content);
          send('done', {
            optimizedPrompt: split.optimizedPrompt,
            changeSummary: split.changeSummary,
            callsMade: 1,
            usage: result.usage,
          });
        } else {
          // Expert mode: strictly capped at 2 calls (1. candidate draft, 2. critique & refine streamed)
          send('stage', {
            stage: 'candidate',
            message: '专家模式（1/2）：正在生成首轮候选提示词...',
          });

          const candidate = await callDeepSeekCompletion(config, {
            messages: baseMessages,
            model: config.deepseekModel,
            maxTokens: config.maxOutputTokens,
            temperature: 0.45,
            signal: req.signal,
          });

          send('stage', {
            stage: 'critique',
            message: '专家模式（2/2）：正在使用审校推理引擎进行批判修正并输出定稿...',
          });

          const critiqueMessages = buildExpertCritiqueMessages({
            originalPrompt: parsed.data.prompt,
            candidateOutput: candidate.content,
            targetModel: parsed.data.targetModel,
            scenario: parsed.data.scenario,
            outputLanguage: parsed.data.outputLanguage,
            customRequirements: parsed.data.customRequirements,
          });

          const refined = await streamDeepSeekCompletion(
            config,
            {
              messages: critiqueMessages,
              model: config.deepseekReasonerModel,
              maxTokens: config.maxOutputTokens,
              signal: req.signal,
            },
            {
              onDelta: (chunk) => send('delta', { text: chunk }),
            }
          );

          // Combine usage honestly; if either call lacked usage, mark unavailable/interrupted
          const combinedMeasured =
            candidate.usage.status === 'measured' && refined.usage.status === 'measured';
          const combinedPromptTokens = combinedMeasured
            ? (candidate.usage.promptTokens ?? 0) + (refined.usage.promptTokens ?? 0)
            : null;
          const combinedCompletionTokens = combinedMeasured
            ? (candidate.usage.completionTokens ?? 0) + (refined.usage.completionTokens ?? 0)
            : null;
          const combinedTotalTokens =
            combinedPromptTokens !== null && combinedCompletionTokens !== null
              ? combinedPromptTokens + combinedCompletionTokens
              : null;

          totalTokensTracked = combinedTotalTokens ?? candidate.usage.totalTokens;

          const combinedUsage = buildUsageMetrics({
            status: combinedMeasured
              ? 'measured'
              : refined.usage.status === 'unknown_interrupted'
                ? 'unknown_interrupted'
                : 'unavailable',
            model: refined.model,
            latencyMs: Date.now() - startedAt,
            promptTokens: combinedPromptTokens,
            completionTokens: combinedCompletionTokens,
            totalTokens: combinedTotalTokens,
          });

          const split = splitOptimizeOutput(refined.content);
          send('done', {
            optimizedPrompt: split.optimizedPrompt,
            changeSummary: split.changeSummary,
            callsMade: 2,
            usage: combinedUsage,
          });
        }
      } catch (err) {
        const latencyMs = Date.now() - startedAt;
        const apiErr =
          err instanceof DeepSeekApiError
            ? err
            : new DeepSeekApiError('UPSTREAM_ERROR', '流式优化过程发生异常中断，用量待核算。', 502);

        send('error', {
          error: apiErr.message,
          code: apiErr.code,
          usage: buildUsageMetrics({
            status: 'unknown_interrupted',
            model: isExpert ? config.deepseekReasonerModel : config.deepseekModel,
            latencyMs,
          }),
        });
      } finally {
        slot.release(totalTokensTracked);
        try {
          controller.close();
        } catch {
          // Already closed
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
