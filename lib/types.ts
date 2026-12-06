export type NavSection =
  | 'home'
  | 'workbench'
  | 'ab-lab'
  | 'diagnosis'
  | 'reverse'
  | 'templates'
  | 'assets'
  | 'history'
  | 'settings';

export type TargetModelId =
  | 'chatgpt'
  | 'claude'
  | 'gemini'
  | 'deepseek'
  | 'grok'
  | 'qwen'
  | 'codex'
  | 'general-llm'
  | 'midjourney'
  | 'stable-diffusion'
  | 'ai-video';

export type ScenarioId =
  | 'social-media'
  | 'long-article'
  | 'software-dev'
  | 'agent-dev'
  | 'math-learning'
  | 'academic-research'
  | 'business-analysis'
  | 'finance-research'
  | 'english-learning'
  | 'workplace-office'
  | 'ai-painting'
  | 'ai-video';

export type OptimizeMode = 'fast' | 'deep' | 'expert';

export type OutputLanguage = 'zh-CN' | 'en-US' | 'auto';

export type PromptStructureType =
  | 'concise-natural'
  | 'markdown-structured'
  | 'system-prompt'
  | 'user-prompt'
  | 'few-shot'
  | 'agent-prompt'
  | 'variable-template'
  | 'json-structured';

export type UsageStatus = 'measured' | 'unknown_interrupted' | 'unavailable';

export interface UsageMetrics {
  status: UsageStatus;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  estimatedCostCNY: number | null;
  estimatedCostUSD: number | null;
  model: string;
  latencyMs: number;
}

export interface ClarificationQuestion {
  id: string;
  question: string;
  placeholder: string;
  defaultAssumption: string;
  required?: boolean;
}

export interface IntentAnalysis {
  goal: string;
  taskType: string;
  complexity: 'low' | 'medium' | 'high';
  missingInfo: string[];
  recommendedStructure: PromptStructureType;
  needsClarification: boolean;
  questions: ClarificationQuestion[];
}

export interface OptimizeResultData {
  optimizedPrompt: string;
  changeSummary: string;
  structureUsed: string;
  assumptionsUsed: string[];
  expertCritique?: string;
  callsMade: number;
  usage: UsageMetrics;
}

export interface DiagnosisDimension {
  key:
    | 'clarity'
    | 'completeness'
    | 'executability'
    | 'constraints'
    | 'controllability'
    | 'modelFit';
  label: string;
  score: number; // 0-100
  rationale: string;
}

export interface DiagnosisResult {
  overallScore: number;
  dimensions: DiagnosisDimension[];
  issues: string[];
  suggestions: string[];
  comparisonNote?: string;
  disclaimer: string;
  usage: UsageMetrics;
}

export interface ABRunOutput {
  label: 'A' | 'B';
  output: string;
  usage: UsageMetrics;
  error?: string;
}

export interface ABEvaluationResult {
  blindMapping: {
    candidate1Was: 'A' | 'B';
    candidate2Was: 'A' | 'B';
  };
  winner: 'A' | 'B' | 'tie';
  taskCompletion: { a: string; b: string };
  formatCompliance: { a: string; b: string };
  logicAndFactCheck: { a: string; b: string };
  summary: string;
  subjectiveNote: string;
  usage: UsageMetrics;
}

export interface ReverseEngineeringResult {
  candidatePrompt: string;
  analysis: {
    structure: string;
    toneAndStyle: string;
    taskCharacteristics: string;
    outputFormat: string;
  };
  disclaimer: string;
  usage: UsageMetrics;
}

export interface VariableDef {
  name: string;
  label: string;
  description: string;
  defaultValue: string;
  required: boolean;
}

export type TemplateCategory =
  | '内容创作'
  | '编程'
  | '科研'
  | '学习'
  | '商业'
  | 'AI 绘画'
  | 'AI 视频'
  | 'Agent 工作流';

export interface PromptTemplate {
  id: string;
  name: string;
  description: string;
  category: TemplateCategory;
  scenario: ScenarioId;
  targetModel: TargetModelId;
  tags: string[];
  content: string;
  variables: VariableDef[];
  source: string;
  license: string;
}

export interface PromptVersion {
  id: string;
  versionNumber: number;
  content: string;
  note: string;
  createdAt: string;
}

export interface PromptAsset {
  id: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  scenario: ScenarioId;
  targetModel: TargetModelId;
  favorite: boolean;
  currentContent: string;
  variables: VariableDef[];
  versions: PromptVersion[];
  createdAt: string;
  updatedAt: string;
}

export interface HistoryRecord {
  id: string;
  type: 'optimize' | 'diagnose' | 'ab-test' | 'reverse';
  title: string;
  inputSummary: string;
  outputSummary: string;
  scenario?: ScenarioId;
  targetModel?: TargetModelId;
  mode?: OptimizeMode;
  fullInput: string;
  fullOutput: string;
  createdAt: string;
}

export interface ServerAuthStatus {
  authenticated: boolean;
  betaAccessConfigured: boolean;
  betaAccessClaimed: boolean;
  needsFirstRunSetup: boolean;
  deepseekConfigured: boolean;
  configuredModel: string;
  configuredReasonerModel: string;
  limits: {
    maxInputLength: number;
    maxOutputTokens: number;
    dailyRequestLimit: number;
    dailyTokenLimit: number;
    siteDailyTokenLimit: number;
    maxConcurrentRequests: number;
  };
  quota: {
    dateKey: string;
    clientRequestsUsed: number;
    clientTokensUsed: number;
    siteTokensUsed: number;
    activeConcurrent: number;
    persistenceMode: 'in-memory-mvp';
  };
}
