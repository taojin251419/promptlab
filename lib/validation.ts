import { z } from 'zod';

export const TargetModelEnum = z.enum([
  'chatgpt',
  'claude',
  'gemini',
  'deepseek',
  'grok',
  'qwen',
  'codex',
  'general-llm',
  'midjourney',
  'stable-diffusion',
  'ai-video',
]);

export const ScenarioEnum = z.enum([
  'social-media',
  'long-article',
  'software-dev',
  'agent-dev',
  'math-learning',
  'academic-research',
  'business-analysis',
  'finance-research',
  'english-learning',
  'workplace-office',
  'ai-painting',
  'ai-video',
]);

export const OptimizeModeEnum = z.enum(['fast', 'deep', 'expert']);
export const OutputLanguageEnum = z.enum(['zh-CN', 'en-US', 'auto']);

export function createOptimizeSchema(maxInputLength: number) {
  return z.object({
    prompt: z
      .string()
      .trim()
      .min(1, '请输入原始需求或提示词')
      .max(maxInputLength, `输入长度不能超过 ${maxInputLength} 个字符`),
    targetModel: TargetModelEnum.default('deepseek'),
    scenario: ScenarioEnum.default('software-dev'),
    mode: OptimizeModeEnum.default('deep'),
    outputLanguage: OutputLanguageEnum.default('zh-CN'),
    customRequirements: z.string().trim().max(1200, '自定义要求不能超过 1200 个字符').optional().default(''),
    clarificationAnswers: z
      .array(
        z.object({
          question: z.string().max(300),
          answer: z.string().max(500),
        })
      )
      .max(3)
      .optional()
      .default([]),
    previousOptimized: z.string().max(maxInputLength * 2).optional(),
    continueInstruction: z.string().trim().max(800).optional(),
  });
}

export function createClarifySchema(maxInputLength: number) {
  return z.object({
    prompt: z
      .string()
      .trim()
      .min(1, '请输入原始需求或提示词')
      .max(maxInputLength, `输入长度不能超过 ${maxInputLength} 个字符`),
    targetModel: TargetModelEnum.default('deepseek'),
    scenario: ScenarioEnum.default('software-dev'),
  });
}

export function createDiagnoseSchema(maxInputLength: number) {
  return z.object({
    prompt: z
      .string()
      .trim()
      .min(1, '请输入待诊断的提示词')
      .max(maxInputLength, `输入长度不能超过 ${maxInputLength} 个字符`),
    comparePrompt: z
      .string()
      .trim()
      .max(maxInputLength, `对比版本长度不能超过 ${maxInputLength} 个字符`)
      .optional(),
    targetModel: TargetModelEnum.default('deepseek'),
    scenario: ScenarioEnum.default('software-dev'),
  });
}

export function createABTestSchema(maxInputLength: number) {
  return z.object({
    promptA: z
      .string()
      .trim()
      .min(1, '请输入提示词 A')
      .max(maxInputLength, `提示词 A 长度不能超过 ${maxInputLength} 个字符`),
    promptB: z
      .string()
      .trim()
      .min(1, '请输入提示词 B')
      .max(maxInputLength, `提示词 B 长度不能超过 ${maxInputLength} 个字符`),
    testTask: z
      .string()
      .trim()
      .min(1, '请输入相同测试任务内容')
      .max(maxInputLength, `测试任务长度不能超过 ${maxInputLength} 个字符`),
    temperature: z.number().min(0).max(1.2).optional().default(0.3),
  });
}

export function createABEvaluateSchema(maxInputLength: number) {
  return z.object({
    testTask: z.string().trim().min(1).max(maxInputLength),
    outputA: z.string().trim().min(1).max(maxInputLength * 3),
    outputB: z.string().trim().min(1).max(maxInputLength * 3),
    criteria: z.string().trim().max(1000).optional().default(''),
  });
}

export function createReverseSchema(maxInputLength: number) {
  return z.object({
    sampleContent: z
      .string()
      .trim()
      .min(10, '请输入至少 10 个字符的样本内容（文章、文案、代码、Markdown 或 AI 输出）')
      .max(maxInputLength, `样本内容不能超过 ${maxInputLength} 个字符`),
    contentType: z
      .enum(['article', 'copywriting', 'code', 'markdown', 'ai-output', 'other'])
      .default('ai-output'),
    targetModel: TargetModelEnum.default('deepseek'),
    outputLanguage: OutputLanguageEnum.default('zh-CN'),
  });
}

export const VariableDefSchema = z.object({
  name: z.string().min(1).max(64).regex(/^[a-zA-Z0-9_\u4e00-\u9fa5-]+$/),
  label: z.string().min(1).max(100),
  description: z.string().max(300).default(''),
  defaultValue: z.string().max(1000).default(''),
  required: z.boolean().default(false),
});

export const PromptVersionSchema = z.object({
  id: z.string().min(1).max(100),
  versionNumber: z.number().int().positive(),
  content: z.string().max(20000),
  note: z.string().max(300).default(''),
  createdAt: z.string().min(1),
});

export const PromptAssetSchema = z.object({
  id: z.string().min(1).max(100),
  title: z.string().min(1).max(200),
  description: z.string().max(1000).default(''),
  category: z.string().max(80).default('通用'),
  tags: z.array(z.string().max(40)).max(20).default([]),
  scenario: ScenarioEnum.default('software-dev'),
  targetModel: TargetModelEnum.default('deepseek'),
  favorite: z.boolean().default(false),
  currentContent: z.string().min(1).max(20000),
  variables: z.array(VariableDefSchema).max(50).default([]),
  versions: z.array(PromptVersionSchema).min(1).max(100),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const AssetImportBundleSchema = z.object({
  schemaVersion: z.string().optional(),
  exportedAt: z.string().optional(),
  assets: z.array(PromptAssetSchema).max(500),
});

export const BetaPasscodeSchema = z.object({
  passcode: z
    .string()
    .trim()
    .min(4, '内测访问口令至少需要 4 位字符')
    .max(128, '访问口令长度超出限制'),
});
