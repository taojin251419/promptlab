import crypto from 'node:crypto';
import type { ServerRuntimeConfig } from './config';

interface ClientUsageRecord {
  dateKey: string;
  requests: number;
  tokens: number;
  recentTimestamps: number[];
  activeConcurrent: number;
}

interface DuplicateEntry {
  expiresAt: number;
}

interface QuotaStore {
  dateKey: string;
  siteTokens: number;
  clients: Map<string, ClientUsageRecord>;
  inFlightFingerprints: Map<string, DuplicateEntry>;
}

const globalForQuota = globalThis as unknown as { __promptlabQuotaStore?: QuotaStore };

function getUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getStore(): QuotaStore {
  const today = getUtcDateKey();
  if (!globalForQuota.__promptlabQuotaStore) {
    globalForQuota.__promptlabQuotaStore = {
      dateKey: today,
      siteTokens: 0,
      clients: new Map(),
      inFlightFingerprints: new Map(),
    };
  }
  const store = globalForQuota.__promptlabQuotaStore;
  if (store.dateKey !== today) {
    store.dateKey = today;
    store.siteTokens = 0;
    store.clients.clear();
  }
  return store;
}

function getClientRecord(clientId: string): ClientUsageRecord {
  const store = getStore();
  const today = store.dateKey;
  let rec = store.clients.get(clientId);
  if (!rec || rec.dateKey !== today) {
    rec = {
      dateKey: today,
      requests: 0,
      tokens: 0,
      recentTimestamps: [],
      activeConcurrent: 0,
    };
    store.clients.set(clientId, rec);
  }
  return rec;
}

export function extractClientId(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for');
  const rawIp = forwarded ? forwarded.split(',')[0].trim() : headers.get('x-real-ip') || 'local';
  const authPrefix = (headers.get('authorization') || '').slice(-12);
  return crypto.createHash('sha256').update(`${rawIp}:${authPrefix}`).digest('hex').slice(0, 16);
}

export function createRequestFingerprint(clientId: string, route: string, payload: string): string {
  return crypto
    .createHash('sha256')
    .update(`${clientId}:${route}:${payload}`)
    .digest('hex')
    .slice(0, 24);
}

export interface QuotaAcquireResult {
  allowed: boolean;
  status?: number;
  code?:
    | 'RATE_LIMITED'
    | 'CONCURRENCY_LIMIT'
    | 'DAILY_REQUEST_LIMIT'
    | 'DAILY_TOKEN_LIMIT'
    | 'SITE_BUDGET_LIMIT'
    | 'DUPLICATE_REQUEST';
  error?: string;
  release: (tokensUsed?: number | null) => void;
}

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_PER_MIN = 15;
const DUPLICATE_COOLDOWN_MS = 4_000;

export function acquireQuotaSlot(params: {
  clientId: string;
  fingerprint: string;
  config: ServerRuntimeConfig;
  estimatedCalls?: number;
}): QuotaAcquireResult {
  const store = getStore();
  const rec = getClientRecord(params.clientId);
  const now = Date.now();
  const callsCost = params.estimatedCalls ?? 1;

  // Clean expired duplicate locks
  for (const [key, entry] of store.inFlightFingerprints.entries()) {
    if (entry.expiresAt <= now) {
      store.inFlightFingerprints.delete(key);
    }
  }

  // 1. Duplicate request protection
  if (store.inFlightFingerprints.has(params.fingerprint)) {
    return {
      allowed: false,
      status: 429,
      code: 'DUPLICATE_REQUEST',
      error: '检测到短时间内重复提交相同请求，请稍候再试。',
      release: () => {},
    };
  }

  // 2. Site-wide total token budget protection
  if (store.siteTokens >= params.config.siteDailyTokenLimit) {
    return {
      allowed: false,
      status: 429,
      code: 'SITE_BUDGET_LIMIT',
      error: '全站今日总 Token 消耗已达到保护上限，请明日再试或联系管理员调整预算。',
      release: () => {},
    };
  }

  // 3. Per-client daily request limit
  if (rec.requests + callsCost > params.config.dailyRequestLimit) {
    return {
      allowed: false,
      status: 429,
      code: 'DAILY_REQUEST_LIMIT',
      error: `已达到今日请求额度上限（${params.config.dailyRequestLimit} 次/日）。`,
      release: () => {},
    };
  }

  // 4. Per-client daily token limit
  if (rec.tokens >= params.config.dailyTokenLimit) {
    return {
      allowed: false,
      status: 429,
      code: 'DAILY_TOKEN_LIMIT',
      error: `已达到今日 Token 用量上限（${params.config.dailyTokenLimit.toLocaleString()} tokens/日）。`,
      release: () => {},
    };
  }

  // 5. Sliding-window rate limiting
  rec.recentTimestamps = rec.recentTimestamps.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (rec.recentTimestamps.length >= RATE_MAX_PER_MIN) {
    return {
      allowed: false,
      status: 429,
      code: 'RATE_LIMITED',
      error: '请求频率过高，请稍等片刻后再试。',
      release: () => {},
    };
  }

  // 6. Concurrency limit
  if (rec.activeConcurrent >= params.config.maxConcurrentRequests) {
    return {
      allowed: false,
      status: 429,
      code: 'CONCURRENCY_LIMIT',
      error: `当前并发请求数已达上限（最多 ${params.config.maxConcurrentRequests} 个同时进行）。`,
      release: () => {},
    };
  }

  // Acquire slot
  rec.activeConcurrent += 1;
  rec.requests += callsCost;
  rec.recentTimestamps.push(now);
  store.inFlightFingerprints.set(params.fingerprint, {
    expiresAt: now + DUPLICATE_COOLDOWN_MS,
  });

  let released = false;
  return {
    allowed: true,
    release: (tokensUsed?: number | null) => {
      if (released) return;
      released = true;
      rec.activeConcurrent = Math.max(0, rec.activeConcurrent - 1);
      store.inFlightFingerprints.delete(params.fingerprint);
      if (typeof tokensUsed === 'number' && tokensUsed > 0) {
        rec.tokens += tokensUsed;
        store.siteTokens += tokensUsed;
      }
    },
  };
}

export function getQuotaSnapshot(clientId: string) {
  const store = getStore();
  const rec = getClientRecord(clientId);
  return {
    dateKey: store.dateKey,
    clientRequestsUsed: rec.requests,
    clientTokensUsed: rec.tokens,
    siteTokensUsed: store.siteTokens,
    activeConcurrent: rec.activeConcurrent,
    persistenceMode: 'in-memory-mvp' as const,
  };
}

export function _resetQuotaStoreForTests(): void {
  globalForQuota.__promptlabQuotaStore = {
    dateKey: getUtcDateKey(),
    siteTokens: 0,
    clients: new Map(),
    inFlightFingerprints: new Map(),
  };
}
