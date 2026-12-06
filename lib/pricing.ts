import type { UsageMetrics, UsageStatus } from './types';

export interface ModelPricing {
  modelPattern: string;
  displayName: string;
  inputPerMillionCNY: number;
  outputPerMillionCNY: number;
  inputPerMillionUSD: number;
  outputPerMillionUSD: number;
  updatedAt: string;
}

/**
 * Updatable DeepSeek official pricing reference table.
 * Source reference: https://api-docs.deepseek.com/quick_start/pricing
 * Values are estimates for budgeting transparency; actual billing follows DeepSeek account invoices.
 */
export const DEEPSEEK_PRICING_TABLE: ModelPricing[] = [
  {
    modelPattern: 'deepseek-chat',
    displayName: 'DeepSeek Chat (V3 系列)',
    inputPerMillionCNY: 2.0,
    outputPerMillionCNY: 8.0,
    inputPerMillionUSD: 0.27,
    outputPerMillionUSD: 1.1,
    updatedAt: '2025-05',
  },
  {
    modelPattern: 'deepseek-flash',
    displayName: 'DeepSeek Flash (轻量快速)',
    inputPerMillionCNY: 1.0,
    outputPerMillionCNY: 4.0,
    inputPerMillionUSD: 0.14,
    outputPerMillionUSD: 0.55,
    updatedAt: '2025-05',
  },
  {
    modelPattern: 'deepseek-reasoner',
    displayName: 'DeepSeek Reasoner (思考模式 / R1 系列)',
    inputPerMillionCNY: 4.0,
    outputPerMillionCNY: 16.0,
    inputPerMillionUSD: 0.55,
    outputPerMillionUSD: 2.19,
    updatedAt: '2025-05',
  },
];

export function getPricingForModel(model: string): ModelPricing {
  const normalized = model.toLowerCase();
  const matched = DEEPSEEK_PRICING_TABLE.find((p) =>
    normalized.includes(p.modelPattern.toLowerCase())
  );
  return matched ?? DEEPSEEK_PRICING_TABLE[0];
}

export function estimateCost(
  model: string,
  promptTokens: number | null,
  completionTokens: number | null
): { cny: number | null; usd: number | null } {
  if (promptTokens === null || completionTokens === null) {
    return { cny: null, usd: null };
  }
  const pricing = getPricingForModel(model);
  const cny =
    (promptTokens / 1_000_000) * pricing.inputPerMillionCNY +
    (completionTokens / 1_000_000) * pricing.outputPerMillionCNY;
  const usd =
    (promptTokens / 1_000_000) * pricing.inputPerMillionUSD +
    (completionTokens / 1_000_000) * pricing.outputPerMillionUSD;

  return {
    cny: Number(cny.toFixed(6)),
    usd: Number(usd.toFixed(6)),
  };
}

export function buildUsageMetrics(params: {
  status: UsageStatus;
  model: string;
  latencyMs: number;
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
}): UsageMetrics {
  if (params.status !== 'measured') {
    // Strictly never fabricate 0 tokens when stream was interrupted or usage missing
    return {
      status: params.status,
      promptTokens: null,
      completionTokens: null,
      totalTokens: null,
      estimatedCostCNY: null,
      estimatedCostUSD: null,
      model: params.model,
      latencyMs: params.latencyMs,
    };
  }

  const promptTokens = typeof params.promptTokens === 'number' ? params.promptTokens : null;
  const completionTokens =
    typeof params.completionTokens === 'number' ? params.completionTokens : null;
  const totalTokens =
    typeof params.totalTokens === 'number'
      ? params.totalTokens
      : promptTokens !== null && completionTokens !== null
        ? promptTokens + completionTokens
        : null;

  const cost = estimateCost(params.model, promptTokens, completionTokens);

  return {
    status: promptTokens !== null && completionTokens !== null ? 'measured' : 'unavailable',
    promptTokens,
    completionTokens,
    totalTokens,
    estimatedCostCNY: cost.cny,
    estimatedCostUSD: cost.usd,
    model: params.model,
    latencyMs: params.latencyMs,
  };
}

export function formatUsageLabel(usage: UsageMetrics): string {
  if (usage.status === 'unknown_interrupted') {
    return '用量待核算（流式输出中断）';
  }
  if (usage.status === 'unavailable' || usage.totalTokens === null) {
    return '用量未知（上游未返回）';
  }
  const costStr =
    usage.estimatedCostCNY !== null ? ` · 约 ¥${usage.estimatedCostCNY.toFixed(5)}` : '';
  return `${usage.totalTokens.toLocaleString()} tokens${costStr}`;
}
