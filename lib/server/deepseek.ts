import { buildUsageMetrics } from '../pricing';
import type { UsageMetrics } from '../types';
import type { ServerRuntimeConfig } from './config';
import type { ChatMessage } from './prompt-engine';

export type DeepSeekErrorCode =
  | 'API_KEY_MISSING'
  | 'API_KEY_INVALID'
  | 'RATE_LIMITED'
  | 'UPSTREAM_ERROR'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'ABORTED';

export class DeepSeekApiError extends Error {
  code: DeepSeekErrorCode;
  httpStatus: number;

  constructor(code: DeepSeekErrorCode, message: string, httpStatus: number) {
    super(message);
    this.name = 'DeepSeekApiError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export interface DeepSeekCallOptions {
  messages: ChatMessage[];
  model?: string;
  maxTokens?: number;
  temperature?: number;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  maxRetries?: number;
}

export interface DeepSeekCompletionResult {
  content: string;
  reasoningContent?: string;
  usage: UsageMetrics;
  model: string;
}

export interface DeepSeekStreamCallbacks {
  onDelta: (chunk: string) => void;
  onReasoningDelta?: (chunk: string) => void;
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

async function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    if (signal) {
      const onAbort = () => {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      };
      if (signal.aborted) {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
}

function mapHttpError(status: number): DeepSeekApiError {
  if (status === 401 || status === 403) {
    return new DeepSeekApiError(
      'API_KEY_INVALID',
      'DeepSeek API Key 无效或权限不足，请检查服务端环境变量配置。',
      502
    );
  }
  if (status === 429) {
    return new DeepSeekApiError(
      'RATE_LIMITED',
      'DeepSeek 上游 API 触发限流，请稍后再试。',
      429
    );
  }
  return new DeepSeekApiError(
    'UPSTREAM_ERROR',
    `DeepSeek API 返回异常状态（HTTP ${status}），请稍后重试。`,
    502
  );
}

function ensureApiKey(config: ServerRuntimeConfig): void {
  if (!config.deepseekApiKey) {
    throw new DeepSeekApiError(
      'API_KEY_MISSING',
      '服务端尚未配置 DEEPSEEK_API_KEY。请在部署环境 Secrets 中配置官方 DeepSeek API Key 后重试（系统不会生成模拟结果）。',
      503
    );
  }
}

function combineSignals(timeoutMs: number, externalSignal?: AbortSignal): {
  signal: AbortSignal;
  cleanup: () => void;
  didTimeout: () => boolean;
} {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException('Timeout', 'TimeoutError'));
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason ?? new DOMException('Aborted', 'AbortError'));
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      onExternalAbort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
    didTimeout: () => timedOut,
  };
}

/**
 * Non-streaming official DeepSeek Chat Completions call with bounded retry, timeout, and cancellation.
 */
export async function callDeepSeekCompletion(
  config: ServerRuntimeConfig,
  options: DeepSeekCallOptions
): Promise<DeepSeekCompletionResult> {
  ensureApiKey(config);

  const fetchFn = options.fetchImpl ?? fetch;
  const model = options.model || config.deepseekModel;
  const maxTokens = Math.min(options.maxTokens ?? config.maxOutputTokens, config.maxOutputTokens);
  const maxRetries = Math.min(options.maxRetries ?? 1, 2);
  const endpoint = `${config.deepseekBaseUrl}/chat/completions`;

  const startedAt = Date.now();
  let lastError: DeepSeekApiError | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (options.signal?.aborted) {
      throw new DeepSeekApiError('ABORTED', '请求已被用户取消。', 499);
    }

    const { signal, cleanup, didTimeout } = combineSignals(
      config.requestTimeoutMs,
      options.signal
    );

    try {
      const payload: Record<string, unknown> = {
        model,
        messages: options.messages,
        max_tokens: maxTokens,
        stream: false,
      };
      if (typeof options.temperature === 'number' && !model.includes('reasoner')) {
        payload.temperature = options.temperature;
      }

      const response = await fetchFn(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.deepseekApiKey}`,
        },
        body: JSON.stringify(payload),
        signal,
      });

      if (!response.ok) {
        const mapped = mapHttpError(response.status);
        if (isRetryableStatus(response.status) && attempt < maxRetries) {
          lastError = mapped;
          cleanup();
          await sleep(400 * (attempt + 1), options.signal);
          continue;
        }
        throw mapped;
      }

      const data = (await response.json()) as {
        model?: string;
        choices?: Array<{
          message?: {
            content?: string;
            reasoning_content?: string;
          };
        }>;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          total_tokens?: number;
        };
      };

      const latencyMs = Date.now() - startedAt;
      const content = data.choices?.[0]?.message?.content ?? '';
      const reasoningContent = data.choices?.[0]?.message?.reasoning_content;
      const resolvedModel = data.model || model;

      const usage = buildUsageMetrics({
        status: data.usage ? 'measured' : 'unavailable',
        model: resolvedModel,
        latencyMs,
        promptTokens: data.usage?.prompt_tokens ?? null,
        completionTokens: data.usage?.completion_tokens ?? null,
        totalTokens: data.usage?.total_tokens ?? null,
      });

      return {
        content,
        reasoningContent,
        usage,
        model: resolvedModel,
      };
    } catch (err) {
      if (err instanceof DeepSeekApiError) {
        throw err;
      }
      if (didTimeout()) {
        lastError = new DeepSeekApiError(
          'TIMEOUT',
          'DeepSeek API 响应超时，请缩短输入或稍后重试。',
          504
        );
      } else if (options.signal?.aborted) {
        throw new DeepSeekApiError('ABORTED', '请求已被用户取消。', 499);
      } else {
        lastError = new DeepSeekApiError(
          'NETWORK_ERROR',
          '无法连接到 DeepSeek 官方接口，请检查网络或稍后重试。',
          502
        );
      }
      if (attempt < maxRetries && lastError.code !== 'ABORTED') {
        cleanup();
        await sleep(400 * (attempt + 1), options.signal);
        continue;
      }
      throw lastError;
    } finally {
      cleanup();
    }
  }

  throw (
    lastError ??
    new DeepSeekApiError('UPSTREAM_ERROR', 'DeepSeek 调用失败，请稍后重试。', 502)
  );
}

/**
 * Streaming official DeepSeek Chat Completions call using SSE + stream_options.include_usage.
 * If the stream interrupts before final usage arrives, usage.status is strictly 'unknown_interrupted'.
 */
export async function streamDeepSeekCompletion(
  config: ServerRuntimeConfig,
  options: DeepSeekCallOptions,
  callbacks: DeepSeekStreamCallbacks
): Promise<DeepSeekCompletionResult> {
  ensureApiKey(config);

  const fetchFn = options.fetchImpl ?? fetch;
  const model = options.model || config.deepseekModel;
  const maxTokens = Math.min(options.maxTokens ?? config.maxOutputTokens, config.maxOutputTokens);
  const endpoint = `${config.deepseekBaseUrl}/chat/completions`;
  const startedAt = Date.now();

  const { signal, cleanup, didTimeout } = combineSignals(
    config.requestTimeoutMs,
    options.signal
  );

  let fullContent = '';
  let fullReasoning = '';
  let resolvedModel = model;
  let measuredUsage: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  } | null = null;
  let streamCompletedNormally = false;

  try {
    const payload: Record<string, unknown> = {
      model,
      messages: options.messages,
      max_tokens: maxTokens,
      stream: true,
      stream_options: { include_usage: true },
    };
    if (typeof options.temperature === 'number' && !model.includes('reasoner')) {
      payload.temperature = options.temperature;
    }

    const response = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.deepseekApiKey}`,
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (!response.ok) {
      throw mapHttpError(response.status);
    }

    if (!response.body) {
      throw new DeepSeekApiError('UPSTREAM_ERROR', 'DeepSeek 流式响应体为空。', 502);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || !line.startsWith('data:')) continue;
        const dataStr = line.slice('data:'.length).trim();
        if (dataStr === '[DONE]') {
          streamCompletedNormally = true;
          continue;
        }
        try {
          const parsed = JSON.parse(dataStr) as {
            model?: string;
            choices?: Array<{
              delta?: {
                content?: string;
                reasoning_content?: string;
              };
              finish_reason?: string | null;
            }>;
            usage?: {
              prompt_tokens?: number;
              completion_tokens?: number;
              total_tokens?: number;
            };
          };

          if (parsed.model) resolvedModel = parsed.model;
          const delta = parsed.choices?.[0]?.delta;
          if (delta?.content) {
            fullContent += delta.content;
            callbacks.onDelta(delta.content);
          }
          if (delta?.reasoning_content && callbacks.onReasoningDelta) {
            fullReasoning += delta.reasoning_content;
            callbacks.onReasoningDelta(delta.reasoning_content);
          }
          if (parsed.choices?.[0]?.finish_reason) {
            streamCompletedNormally = true;
          }
          if (parsed.usage) {
            measuredUsage = parsed.usage;
          }
        } catch {
          // Ignore malformed keep-alive fragments
        }
      }
    }

    const latencyMs = Date.now() - startedAt;
    if (measuredUsage) {
      return {
        content: fullContent,
        reasoningContent: fullReasoning || undefined,
        model: resolvedModel,
        usage: buildUsageMetrics({
          status: 'measured',
          model: resolvedModel,
          latencyMs,
          promptTokens: measuredUsage.prompt_tokens ?? null,
          completionTokens: measuredUsage.completion_tokens ?? null,
          totalTokens: measuredUsage.total_tokens ?? null,
        }),
      };
    }

    // Stream ended without usage payload
    return {
      content: fullContent,
      reasoningContent: fullReasoning || undefined,
      model: resolvedModel,
      usage: buildUsageMetrics({
        status: streamCompletedNormally ? 'unavailable' : 'unknown_interrupted',
        model: resolvedModel,
        latencyMs,
      }),
    };
  } catch (err) {
    if (err instanceof DeepSeekApiError) {
      throw err;
    }
    if (didTimeout()) {
      throw new DeepSeekApiError('TIMEOUT', '流式生成超时中断，用量待核算。', 504);
    }
    if (options.signal?.aborted) {
      throw new DeepSeekApiError('ABORTED', '流式生成已由用户取消，用量待核算。', 499);
    }
    throw new DeepSeekApiError(
      'NETWORK_ERROR',
      '流式连接意外中断，实际用量待核算。',
      502
    );
  } finally {
    cleanup();
  }
}
