import { getTargetModel } from '../models';
import { getScenarioStrategy } from '../scenarios';
import type { OptimizeMode, OutputLanguage, ScenarioId, TargetModelId } from '../types';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

const CORE_QUALITY_RULES = `核心质量红线（必须严格遵守）：
1. 完整保留用户的原始任务目标、已有事实、关键数字与明确约束。
2. 严禁虚构用户未提供的身份、背景数据、参考资料、统计数字或研究结论；如必须做合理假设，须明确标注为【默认假设】。
3. 不堆砌无意义的角色赞美（如“你是世界顶级百年经验大师”），也不将字数长度等同于提示词质量。
4. 严禁要求目标模型输出隐藏思维链（如禁止写“请展示你的内部推理过程”）。
5. 优先保证指令的可执行性、边界清晰度与输出格式可控性。
6. 根据任务实际复杂度自适应选择最合适的提示词结构（简洁自然语言 / Markdown 结构化 / System Prompt / User Prompt / Few-shot / Agent Prompt / 变量模板 / JSON 结构化），不需要的字段坚决不强行添加。`;

function languageInstruction(lang: OutputLanguage): string {
  if (lang === 'en-US') {
    return '最终优化后的提示词主体请使用地道、精准的英文编写；修改说明与结构说明可用简洁中文或英文。';
  }
  if (lang === 'zh-CN') {
    return '最终优化后的提示词主体及修改说明请使用规范、清晰的简体中文编写（针对 Midjourney / Stable Diffusion 等视觉模型可在提示词主体中保留英文视觉词元并附简短中文解释）。';
  }
  return '根据用户原始输入的语言自动匹配输出语言（中文需求输出中文，英文需求输出英文）。';
}

export function buildClarifyMessages(params: {
  prompt: string;
  targetModel: TargetModelId;
  scenario: ScenarioId;
}): ChatMessage[] {
  const model = getTargetModel(params.targetModel);
  const scenario = getScenarioStrategy(params.scenario);

  return [
    {
      role: 'system',
      content: `你是 PromptLab 的意图识别与需求澄清引擎。
你的任务是分析用户原始提示词的真实意图、任务类型、复杂度与缺失的关键信息。
规则：
- 不得把用户未提供的信息当成事实。
- 如果任务简单或信息已足够执行，将 needsClarification 设为 false 且 questions 为空数组，不要强行追问。
- 仅当缺少会显著影响结果质量的关键信息时，提出最多 3 个简短、针对性的澄清问题，并为每个问题提供明确标注的合理默认假设（defaultAssumption）。
- 必须严格输出合法 JSON 对象，不要包含额外 Markdown 围栏或多余文字，字段格式：
{
  "goal": "一句话概括用户真实目标",
  "taskType": "任务类型",
  "complexity": "low" | "medium" | "high",
  "missingInfo": ["缺失项1"],
  "recommendedStructure": "concise-natural" | "markdown-structured" | "system-prompt" | "user-prompt" | "few-shot" | "agent-prompt" | "variable-template" | "json-structured",
  "needsClarification": true | false,
  "questions": [
    {
      "id": "q1",
      "question": "问题内容",
      "placeholder": "填写示例",
      "defaultAssumption": "如果不填写将采用的默认假设"
    }
  ]
}`,
    },
    {
      role: 'user',
      content: `目标模型：${model.name}
任务场景：${scenario.name}（关注重点：${scenario.optimizationFocus.join('、')}）
用户原始需求：
${params.prompt}`,
    },
  ];
}

export function buildOptimizeMessages(params: {
  prompt: string;
  targetModel: TargetModelId;
  scenario: ScenarioId;
  mode: OptimizeMode;
  outputLanguage: OutputLanguage;
  customRequirements?: string;
  clarificationAnswers?: Array<{ question: string; answer: string }>;
  previousOptimized?: string;
  continueInstruction?: string;
}): ChatMessage[] {
  const model = getTargetModel(params.targetModel);
  const scenario = getScenarioStrategy(params.scenario);

  const modeDirective =
    params.mode === 'fast'
      ? '【快速模式】直奔主题，一次性生成简洁、清晰、立即可执行的高质量提示词，结构精炼，不做过度展开。'
      : params.mode === 'deep'
        ? '【深度模式】在单次生成中综合完成意图分析、自适应结构设计、场景策略融合与约束边界检查，产出高可控性的专业提示词。'
        : '【专家模式 - 候选生成阶段】构建高质量候选提示词：精准拆解任务目标、输入边界、场景关键约束、输出格式与验收标准，为后续批判审校奠定高水准基础。';

  const clarificationBlock =
    params.clarificationAnswers && params.clarificationAnswers.length > 0
      ? `\n用户补充澄清信息：\n${params.clarificationAnswers
          .map((item, idx) => `${idx + 1}. 问：${item.question}\n   答：${item.answer || '（用户跳过，请使用合理默认假设并显式标注）'}`)
          .join('\n')}`
      : '';

  const continueBlock =
    params.previousOptimized && params.continueInstruction
      ? `\n上一轮优化结果：\n${params.previousOptimized}\n\n本轮继续优化指令：\n${params.continueInstruction}\n请在保留既有优点和核心目标的基础上，重点落实上述改进指令。`
      : '';

  return [
    {
      role: 'system',
      content: `你是 PromptLab（提示词实验室）的专业提示词工程引擎。
${CORE_QUALITY_RULES}

${modeDirective}

场景策略（${scenario.name}）：
${scenario.strategyDirective}
评价重点：${scenario.evaluationCriteria.join('；')}

目标模型适配（${model.name}）：
${model.promptGuidelines}

语言要求：
${languageInstruction(params.outputLanguage)}

输出格式要求（请严格按以下两部分分隔输出，便于用户直接复制优化后的提示词）：
第一部分：直接输出优化后的完整提示词正文（不要用整个外层代码块包裹）。
第二部分：换行后写一行精确分隔符：
---PROMPTLAB_META---
紧接着用简洁 Markdown 列出：
- **采用结构**：说明选用的提示词结构及原因
- **核心改进**：3-5 条具体修改说明（直指可执行性与可控性提升）
- **默认假设**（如有）：仅在补全缺失信息时列出，无则写“无额外假设”`,
    },
    {
      role: 'user',
      content: `原始需求 / 提示词：
${params.prompt}${
        params.customRequirements ? `\n\n用户自定义要求：\n${params.customRequirements}` : ''
      }${clarificationBlock}${continueBlock}`,
    },
  ];
}

export function buildExpertCritiqueMessages(params: {
  originalPrompt: string;
  candidateOutput: string;
  targetModel: TargetModelId;
  scenario: ScenarioId;
  outputLanguage: OutputLanguage;
  customRequirements?: string;
}): ChatMessage[] {
  const model = getTargetModel(params.targetModel);
  const scenario = getScenarioStrategy(params.scenario);

  return [
    {
      role: 'system',
      content: `你是 PromptLab 的专家模式批判与精修引擎（第 2 次也是最后一次优化调用）。
你需要严格审视候选提示词，检查是否存在以下问题：
1. 是否偏离原始需求或遗漏原有数字、事实与约束？
2. 是否虚构了用户未提供的背景、数据或文献？
3. 是否存在冗余废话、机械模板堆砌或不必要的字段？
4. 是否符合目标模型（${model.name}）与场景（${scenario.name}）的规范？
5. 是否存在要求输出隐藏思维链的违规描述？

请直接输出修正后的最终定稿，严格保持如下格式：
第一部分：修正后的最终优化提示词正文（直接可复制使用）。
第二部分：换行后写一行精确分隔符：
---PROMPTLAB_META---
紧接着用简洁 Markdown 列出：
- **采用结构**：...
- **核心改进**：...
- **专家审校修正点**：说明第二轮批判发现并修复了什么问题
- **默认假设**：...

语言要求：${languageInstruction(params.outputLanguage)}`,
    },
    {
      role: 'user',
      content: `原始需求：
${params.originalPrompt}
${params.customRequirements ? `\n自定义要求：${params.customRequirements}` : ''}

第 1 轮候选结果：
${params.candidateOutput}`,
    },
  ];
}

export function buildDiagnosisMessages(params: {
  prompt: string;
  comparePrompt?: string;
  targetModel: TargetModelId;
  scenario: ScenarioId;
}): ChatMessage[] {
  const model = getTargetModel(params.targetModel);
  const scenario = getScenarioStrategy(params.scenario);

  return [
    {
      role: 'system',
      content: `你是 PromptLab 的提示词多维诊断评估引擎。
请从以下 6 个维度对提示词进行严格、客观的模型辅助评价（每项 0-100 分）：
1. clarity（目标清晰度）
2. completeness（信息完整性）
3. executability（任务可执行性）
4. constraints（约束合理性）
5. controllability（输出可控性）
6. modelFit（模型适配程度，针对 ${model.name} 与 ${scenario.name} 场景）

严格纪律：
- 严禁单纯因为提示词更长而给更高分；冗长空洞应扣分。
- 每个维度必须给出具体、可核查的评分依据（rationale），指向文本中的具体优点或缺陷。
- 如果提供了对比版本，在 comparisonNote 中客观对比两者的实质差异（不可预设后者必胜）。
- 严格输出合法 JSON，不要附带任何 Markdown 代码围栏或额外说明：
{
  "overallScore": 78,
  "dimensions": [
    { "key": "clarity", "label": "目标清晰度", "score": 80, "rationale": "..." },
    { "key": "completeness", "label": "信息完整性", "score": 70, "rationale": "..." },
    { "key": "executability", "label": "任务可执行性", "score": 82, "rationale": "..." },
    { "key": "constraints", "label": "约束合理性", "score": 75, "rationale": "..." },
    { "key": "controllability", "label": "输出可控性", "score": 76, "rationale": "..." },
    { "key": "modelFit", "label": "模型适配程度", "score": 84, "rationale": "..." }
  ],
  "issues": ["具体问题1", "具体问题2"],
  "suggestions": ["可落地的改进建议1", "可落地的改进建议2"],
  "comparisonNote": "（若提供了对比版本则填写，否则为空字符串）"
}`,
    },
    {
      role: 'user',
      content: `目标模型：${model.name}
场景策略：${scenario.name}（评价标准：${scenario.evaluationCriteria.join('；')}）

待诊断提示词：
${params.prompt}${
        params.comparePrompt
          ? `\n\n待对比版本提示词：\n${params.comparePrompt}`
          : ''
      }`,
    },
  ];
}

export function buildABEvalMessages(params: {
  testTask: string;
  candidate1: string;
  candidate2: string;
  criteria?: string;
}): ChatMessage[] {
  return [
    {
      role: 'system',
      content: `你是 PromptLab A/B 对照实验室的盲评分析引擎。
你将看到同一个测试任务下的两份匿名候选输出（Candidate 1 与 Candidate 2）。你不知道它们分别来自哪个提示词版本，不得存在先入为主的偏好。
请严格依据以下维度进行客观对比分析：
1. 任务完成情况
2. 格式遵循程度
3. 事实或逻辑问题
4. 若涉及文风/创意等主观偏好，必须在 subjectiveNote 中明确说明“该维度受主观偏好影响，建议以人工选择为准”。

严格输出合法 JSON（禁止 Markdown 围栏）：
{
  "winner": "candidate1" | "candidate2" | "tie",
  "taskCompletion": { "candidate1": "...", "candidate2": "..." },
  "formatCompliance": { "candidate1": "...", "candidate2": "..." },
  "logicAndFactCheck": { "candidate1": "...", "candidate2": "..." },
  "summary": "客观综合对比结论（明确说明单次样本不代表普遍性能）",
  "subjectiveNote": "关于主观偏好与自动评估边界的说明"
}`,
    },
    {
      role: 'user',
      content: `测试任务：
${params.testTask}
${params.criteria ? `\n自定义评价标准：\n${params.criteria}` : ''}

=== Candidate 1 ===
${params.candidate1}

=== Candidate 2 ===
${params.candidate2}`,
    },
  ];
}

export function buildReverseMessages(params: {
  sampleContent: string;
  contentType: string;
  targetModel: TargetModelId;
  outputLanguage: OutputLanguage;
}): ChatMessage[] {
  const model = getTargetModel(params.targetModel);
  return [
    {
      role: 'system',
      content: `你是 PromptLab 的提示词反向工程分析引擎。
任务：分析用户提供的样本内容（文章、文案、代码、Markdown 或 AI 生成结果），提炼其结构特征、语言风格、任务特征与输出格式，并编写一个能够复现类似风格与结构效果的“候选提示词”（可适当抽离 {{变量}} 以便复用）。

核心诚信约束：
- 不得宣称恢复了不可知的真实原始提示词；只能提供基于样本特征推导出的候选复现提示词。
- 针对目标模型（${model.name}）优化提示词写法。
- ${languageInstruction(params.outputLanguage)}

严格输出合法 JSON（禁止 Markdown 围栏）：
{
  "candidatePrompt": "生成的候选提示词正文（可含 {{variable}} 占位符）",
  "analysis": {
    "structure": "样本的结构层次与段落组织特征",
    "toneAndStyle": "语言风格、语气与表达习惯分析",
    "taskCharacteristics": "推断的核心任务目标与隐含约束",
    "outputFormat": "排版、代码块、列表或特定输出规范"
  }
}`,
    },
    {
      role: 'user',
      content: `样本类型：${params.contentType}
样本内容：
${params.sampleContent}`,
    },
  ];
}

export function splitOptimizeOutput(raw: string): {
  optimizedPrompt: string;
  changeSummary: string;
} {
  const marker = '---PROMPTLAB_META---';
  const idx = raw.indexOf(marker);
  if (idx === -1) {
    return {
      optimizedPrompt: raw.trim(),
      changeSummary: '',
    };
  }
  return {
    optimizedPrompt: raw.slice(0, idx).trim(),
    changeSummary: raw.slice(idx + marker.length).trim(),
  };
}

export function safeParseJsonObject<T>(raw: string): T | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}
