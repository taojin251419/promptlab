export interface ServerRuntimeConfig {
  deepseekApiKey: string;
  deepseekBaseUrl: string;
  deepseekModel: string;
  deepseekReasonerModel: string;
  betaAccessCode: string;
  maxInputLength: number;
  maxOutputTokens: number;
  dailyRequestLimit: number;
  dailyTokenLimit: number;
  siteDailyTokenLimit: number;
  maxConcurrentRequests: number;
  requestTimeoutMs: number;
}

const DEFAULT_BASE_URL = 'https://api.deepseek.com';

function parsePositiveInt(raw: string | undefined, fallback: number, maxCap: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, maxCap);
}

/**
 * Validates server-configured DEEPSEEK_BASE_URL to ensure HTTPS and prevent private-network SSRF.
 */
export function normalizeDeepSeekBaseUrl(rawUrl: string | undefined): string {
  const candidate = (rawUrl ?? '').trim() || DEFAULT_BASE_URL;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') {
      return DEFAULT_BASE_URL;
    }
    const host = parsed.hostname.toLowerCase();
    // Strictly restrict to official DeepSeek domain
    if (host !== 'api.deepseek.com' && !host.endsWith('.deepseek.com')) {
      return DEFAULT_BASE_URL;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return DEFAULT_BASE_URL;
  }
}

export function getServerConfig(env: NodeJS.ProcessEnv = process.env): ServerRuntimeConfig {
  const deepseekModel = (env.DEEPSEEK_MODEL ?? '').trim() || 'deepseek-flash';
  const deepseekReasonerModel =
    (env.DEEPSEEK_REASONER_MODEL ?? '').trim() || 'deepseek-reasoner';

  return {
    deepseekApiKey: (env.DEEPSEEK_API_KEY ?? '').trim(),
    deepseekBaseUrl: normalizeDeepSeekBaseUrl(env.DEEPSEEK_BASE_URL),
    deepseekModel,
    deepseekReasonerModel,
    betaAccessCode: (env.BETA_ACCESS_CODE ?? '').trim(),
    maxInputLength: parsePositiveInt(env.MAX_INPUT_LENGTH, 6000, 20000),
    maxOutputTokens: parsePositiveInt(env.MAX_OUTPUT_TOKENS, 2048, 8192),
    dailyRequestLimit: parsePositiveInt(env.DAILY_REQUEST_LIMIT, 60, 10000),
    dailyTokenLimit: parsePositiveInt(env.DAILY_TOKEN_LIMIT, 150000, 10000000),
    siteDailyTokenLimit: parsePositiveInt(env.SITE_DAILY_TOKEN_LIMIT, 1000000, 50000000),
    maxConcurrentRequests: parsePositiveInt(env.MAX_CONCURRENT_REQUESTS, 3, 20),
    requestTimeoutMs: parsePositiveInt(env.DEEPSEEK_TIMEOUT_MS, 55000, 120000),
  };
}
