import type { TargetModelId } from './types';

export interface TargetModelConfig {
  id: TargetModelId;
  name: string;
  group: '通用大语言模型' | '代码与推理模型' | '视觉与视频生成（仅生成提示词）';
  adaptationSummary: string;
  promptGuidelines: string;
  isVisualOnly?: boolean;
}

export const TARGET_MODELS: TargetModelConfig[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    group: '通用大语言模型',
    adaptationSummary: '偏好直接清晰的指令与结构化约束，无需冗余角色铺垫。',
    promptGuidelines:
      '针对 DeepSeek：语言直接紧凑，避免过度冗长的角色扮演与强制输出隐藏思考过程；强调清晰的任务目标、输入边界、输出格式和验收约束。',
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    group: '通用大语言模型',
    adaptationSummary: '适合明确任务拆分、Markdown 结构与清晰的期望输出格式。',
    promptGuidelines:
      '针对 ChatGPT：采用层次清晰的 Markdown 分节，明确目标受众、输出结构、风格要求与禁止项，必要时提供 1-2 个简洁示例。',
  },
  {
    id: 'claude',
    name: 'Claude',
    group: '通用大语言模型',
    adaptationSummary: '对 XML 标签分区、显式上下文与精确边界遵循度极高。',
    promptGuidelines:
      '针对 Claude：优先使用语义清晰的标签分区（如 <context>、<instructions>、<constraints>、<output_format>）或简洁结构化分段，清晰说明判断标准与不确定性处理方式。',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    group: '通用大语言模型',
    adaptationSummary: '擅长长上下文综合与结构化输出，宜明确任务目标与输出模板。',
    promptGuidelines:
      '针对 Gemini：前置核心目标和输出模板，将参考资料与指令明确分离，明确要求基于事实作答并在信息不足时标明缺失项。',
  },
  {
    id: 'grok',
    name: 'Grok',
    group: '通用大语言模型',
    adaptationSummary: '强调直截了当的表达风格，需显式界定严谨度与事实边界。',
    promptGuidelines:
      '针对 Grok：显式指定语气（专业客观/通俗直接）、信息验证要求及输出长度，避免模棱两可的开放式指令。',
  },
  {
    id: 'qwen',
    name: 'Qwen (通义千问)',
    group: '通用大语言模型',
    adaptationSummary: '中文语境理解强，适合清晰的中文结构与分步任务要求。',
    promptGuidelines:
      '针对 Qwen：使用流畅规范的中文结构化指令，明确专业术语口径、逻辑步骤与格式规范。',
  },
  {
    id: 'codex',
    name: 'Codex / 代码模型',
    group: '代码与推理模型',
    adaptationSummary: '侧重技术栈、接口契约、边界条件、安全要求与测试验收标准。',
    promptGuidelines:
      '针对代码生成模型：明确语言版本、框架、输入输出类型契约、错误处理、安全边界、性能约束以及可运行的测试用例要求。',
  },
  {
    id: 'general-llm',
    name: '通用大语言模型',
    group: '通用大语言模型',
    adaptationSummary: '跨模型通用设计，不依赖特定厂商私有语法。',
    promptGuidelines:
      '针对通用大语言模型：使用可移植、简洁、无厂商强依赖的结构化表达，确保在主流大语言模型上均有稳定的可执行性。',
  },
  {
    id: 'midjourney',
    name: 'Midjourney',
    group: '视觉与视频生成（仅生成提示词）',
    adaptationSummary: '仅生成绘画提示词：主体、构图、光线、材质、镜头与参数（--ar 等）。',
    promptGuidelines:
      '针对 Midjourney（第一阶段仅生成图像提示词，不执行出图）：输出精炼英文视觉描述为主（可附简短中文说明），涵盖主体细节、环境氛围、光影、构图视角、材质风格及合理的参数建议（如 --ar、--stylize），避免抽象空话。',
    isVisualOnly: true,
  },
  {
    id: 'stable-diffusion',
    name: 'Stable Diffusion',
    group: '视觉与视频生成（仅生成提示词）',
    adaptationSummary: '仅生成正/负向提示词与权重建议，强调精准画面词元。',
    promptGuidelines:
      '针对 Stable Diffusion（第一阶段仅生成图像提示词，不执行出图）：分别输出清晰的正向提示词（Positive Prompt）与负向提示词（Negative Prompt），使用逗号分隔的精准视觉词元，合理使用少量权重语法，不堆砌无效质量玄学词。',
    isVisualOnly: true,
  },
  {
    id: 'ai-video',
    name: 'AI 视频生成模型',
    group: '视觉与视频生成（仅生成提示词）',
    adaptationSummary: '仅生成视频分镜提示词：主体动作、运镜轨迹、景别、光影与节奏。',
    promptGuidelines:
      '针对 AI 视频生成模型（第一阶段仅生成视频提示词，不执行视频渲染）：聚焦单镜头或分镜时序变化，明确主体动作演进、镜头运动（推/拉/摇/移/跟拍）、景别、光影色调、材质细节与节奏时长控制，避免无法视觉化的内心独白。',
    isVisualOnly: true,
  },
];

export function getTargetModel(id: TargetModelId): TargetModelConfig {
  return TARGET_MODELS.find((m) => m.id === id) ?? TARGET_MODELS[0];
}
