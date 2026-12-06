import crypto from 'node:crypto';
import { getServerConfig } from './config';

interface BetaAuthState {
  signingKey: Buffer;
  claimedSalt: string | null;
  claimedHash: Buffer | null;
}

const globalForAuth = globalThis as unknown as { __promptlabBetaAuth?: BetaAuthState };

function getAuthState(): BetaAuthState {
  if (!globalForAuth.__promptlabBetaAuth) {
    globalForAuth.__promptlabBetaAuth = {
      signingKey: crypto.randomBytes(32),
      claimedSalt: null,
      claimedHash: null,
    };
  }
  return globalForAuth.__promptlabBetaAuth;
}

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

function hashPasscode(passcode: string, salt: string): Buffer {
  return crypto.scryptSync(passcode, salt, 32);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    // Compare against dummy buffer of equal length to reduce timing leaks
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getBetaAuthConfiguration(env: NodeJS.ProcessEnv = process.env) {
  const config = getServerConfig(env);
  const state = getAuthState();
  const envConfigured = config.betaAccessCode.length > 0;
  const claimed = state.claimedHash !== null && state.claimedSalt !== null;

  return {
    betaAccessConfigured: envConfigured,
    betaAccessClaimed: claimed,
    needsFirstRunSetup: !envConfigured && !claimed,
  };
}

/**
 * One-time first-run beta passcode claim when BETA_ACCESS_CODE env secret is not configured.
 * Always locked once claimed or whenever BETA_ACCESS_CODE is configured in Secrets.
 */
export function claimFirstRunPasscode(
  passcode: string,
  env: NodeJS.ProcessEnv = process.env
): { ok: true; token: string } | { ok: false; error: string; status: number } {
  const config = getServerConfig(env);
  if (config.betaAccessCode.length > 0) {
    return {
      ok: false,
      error: '服务端已通过环境变量配置内测访问口令，禁止重复初始化。',
      status: 409,
    };
  }

  const state = getAuthState();
  if (state.claimedHash !== null) {
    return {
      ok: false,
      error: '内测口令已初始化完成，请直接验证口令。',
      status: 409,
    };
  }

  const salt = crypto.randomBytes(16).toString('hex');
  state.claimedSalt = salt;
  state.claimedHash = hashPasscode(passcode, salt);

  return { ok: true, token: issueSessionToken('beta-user') };
}

export function verifyBetaPasscode(
  passcode: string,
  env: NodeJS.ProcessEnv = process.env
): { ok: true; token: string } | { ok: false; error: string; status: number } {
  const config = getServerConfig(env);
  const state = getAuthState();

  // Configured env secret always takes precedence over claimed fallback hash
  if (config.betaAccessCode.length > 0) {
    if (timingSafeStringEqual(passcode, config.betaAccessCode)) {
      return { ok: true, token: issueSessionToken('beta-user') };
    }
    return { ok: false, error: '内测访问口令无效，请核对后重试。', status: 401 };
  }

  if (state.claimedHash && state.claimedSalt) {
    const candidateHash = hashPasscode(passcode, state.claimedSalt);
    if (crypto.timingSafeEqual(candidateHash, state.claimedHash)) {
      return { ok: true, token: issueSessionToken('beta-user') };
    }
    return { ok: false, error: '内测访问口令无效，请核对后重试。', status: 401 };
  }

  return {
    ok: false,
    error: '尚未配置内测访问口令。请先完成首次内测口令初始化或在服务端 Secrets 配置 BETA_ACCESS_CODE。',
    status: 403,
  };
}

export function issueSessionToken(subject: string): string {
  const state = getAuthState();
  const payload = {
    sub: subject,
    exp: Date.now() + TOKEN_TTL_MS,
    nonce: crypto.randomBytes(8).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', state.signingKey)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(authHeader: string | null): {
  valid: boolean;
  subject?: string;
} {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { valid: false };
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };

  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return { valid: false };

  const state = getAuthState();
  const expectedSig = crypto
    .createHmac('sha256', state.signingKey)
    .update(encoded)
    .digest('base64url');

  if (!timingSafeStringEqual(providedSig, expectedSig)) {
    return { valid: false };
  }

  try {
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
    };
    if (!decoded.exp || decoded.exp < Date.now()) {
      return { valid: false };
    }
    return { valid: true, subject: decoded.sub ?? 'beta-user' };
  } catch {
    return { valid: false };
  }
}

/**
 * Helper for automated tests to reset in-memory beta auth state cleanly.
 */
export function _resetBetaAuthStateForTests(): void {
  globalForAuth.__promptlabBetaAuth = {
    signingKey: crypto.randomBytes(32),
    claimedSalt: null,
    claimedHash: null,
  };
}
