import { NextRequest, NextResponse } from 'next/server';
import { getBetaAuthConfiguration, verifySessionToken } from '@/lib/server/auth';
import { getServerConfig } from '@/lib/server/config';
import { extractClientId, getQuotaSnapshot } from '@/lib/server/quota';
import type { ServerAuthStatus } from '@/lib/types';

export async function GET(req: NextRequest) {
  const config = getServerConfig();
  const betaConf = getBetaAuthConfiguration();
  const auth = verifySessionToken(req.headers.get('authorization'));
  const clientId = extractClientId(req.headers);
  const quota = getQuotaSnapshot(clientId);

  const payload: ServerAuthStatus = {
    authenticated: auth.valid,
    betaAccessConfigured: betaConf.betaAccessConfigured,
    betaAccessClaimed: betaConf.betaAccessClaimed,
    needsFirstRunSetup: betaConf.needsFirstRunSetup,
    deepseekConfigured: config.deepseekApiKey.length > 0,
    configuredModel: config.deepseekModel,
    configuredReasonerModel: config.deepseekReasonerModel,
    limits: {
      maxInputLength: config.maxInputLength,
      maxOutputTokens: config.maxOutputTokens,
      dailyRequestLimit: config.dailyRequestLimit,
      dailyTokenLimit: config.dailyTokenLimit,
      siteDailyTokenLimit: config.siteDailyTokenLimit,
      maxConcurrentRequests: config.maxConcurrentRequests,
    },
    quota,
  };

  return NextResponse.json(payload, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
