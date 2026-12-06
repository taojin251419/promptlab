import type { ScenarioId, PromptStructureType } from './types';

export interface ScenarioStrategy {
  id: ScenarioId;
  name: string;
  shortDesc: string;
  optimizationFocus: string[];
  evaluationCriteria: string[];
  preferredStructures: PromptStructureType[];
  strategyDirective: string;
  samplePlaceholder: string;
}

export const SCENARIO_STRATEGIES: ScenarioStrategy[] = [
  {
    id: 'social-media',
    name: '自媒体文案',
    shortDesc: '受众画像、传播钩子、平台语感与内容真实性',
    optimizationFocus: ['目标受众与痛点', '平台风格与篇幅节奏', '开头吸引力与互动引导', '事实真实性与合规边界'],
    evaluationCriteria: ['传播目标是否明确', '受众与平台语气是否匹配', '是否避免夸大虚假宣传'],
    preferredStructures: ['markdown-structured', 'variable-template', 'concise-natural'],
    strategyDirective:
      '强化受众画像、发布平台语感、信息密度与真实性约束；禁止编造亲身经历、虚假数据或夸张营销承诺。',
    samplePlaceholder: '例如：帮我写一篇小红书笔记，分享大学生用 AI 整理课堂笔记的实用方法，面向大一新生。',
  },
  {
    id: 'long-article',
    name: '长文章创作',
    shortDesc: '论点主线、章节结构、论证深度与风格一致性',
    optimizationFocus: ['核心论点与读者定位', '章节提纲与逻辑递进', '案例与证据边界', '行文风格与去模板化'],
    evaluationCriteria: ['结构是否连贯', '论证标准是否清晰', '是否限制空泛套话与虚构引用'],
    preferredStructures: ['markdown-structured', 'user-prompt'],
    strategyDirective:
      '明确文章中心论点、目标读者认知水平、大纲层级、字数范围和语言风格；要求不得虚构权威统计或人物引语。',
    samplePlaceholder: '例如：写一篇 2500 字的深度专栏，分析开源大模型对独立开发者的影响，理性克制风格。',
  },
  {
    id: 'software-dev',
    name: '软件开发',
    shortDesc: '技术栈、架构边界、安全规范与验收测试',
    optimizationFocus: ['技术栈与运行环境', '模块职责与接口契约', '异常处理与安全边界', '可验证的验收标准'],
    evaluationCriteria: ['技术栈和约束是否明确', '是否覆盖边界条件与安全要求', '输出代码是否可直接落地验证'],
    preferredStructures: ['markdown-structured', 'system-prompt'],
    strategyDirective:
      '聚焦技术栈版本、输入输出契约、项目目录规范、错误处理、安全校验（如输入验证/防注入）和单元测试验收条件。',
    samplePlaceholder: '例如：用 TypeScript 写一个带指数退避重试和超时取消功能的 HTTP 请求封装函数。',
  },
  {
    id: 'agent-dev',
    name: 'Agent 开发',
    shortDesc: '工具调用策略、状态流转、失败回退与安全护栏',
    optimizationFocus: ['角色边界与决策循环', '工具调用条件与参数规范', '不确定性处理与拒答策略', '结构化输出协议'],
    evaluationCriteria: ['工具边界是否清晰', '是否存在越权或死循环风险', '输出格式是否利于程序解析'],
    preferredStructures: ['agent-prompt', 'system-prompt', 'json-structured'],
    strategyDirective:
      '清晰定义 Agent 权限边界、工具调用前置条件、信息缺失时的追问或回退策略、最大步骤约束及严格的输出 Schema。',
    samplePlaceholder: '例如：设计一个客服工单分流 Agent 的系统提示词，负责分类、提取关键信息并决定是否转人工。',
  },
  {
    id: 'math-learning',
    name: '数学学习',
    shortDesc: '循序渐进推导、概念直觉、易错点提示与分步检验',
    optimizationFocus: ['学习者当前基础', '分步引导而非直接给答案', '关键定理与符号规范', '变式练习与自检'],
    evaluationCriteria: ['是否匹配学习阶段', '推导步骤是否严谨清晰', '是否避免跳步或错误结论'],
    preferredStructures: ['markdown-structured', 'concise-natural'],
    strategyDirective:
      '强调教学互动节奏、概念直觉解释、严谨符号推导与常见误区剖析；要求逐步检查计算并避免直接省略关键步骤。',
    samplePlaceholder: '例如：给我讲懂线性代数里的特征值和特征向量，我是大二工科生，需要结合几何直观。',
  },
  {
    id: 'academic-research',
    name: '学术科研',
    shortDesc: '研究问题、证据来源、方法论严谨性与事实准确性',
    optimizationFocus: ['研究问题与假设边界', '证据来源与引用诚实性', '方法论与局限性说明', '学术写作规范'],
    evaluationCriteria: ['是否严禁编造文献与实验数据', '研究方法与评判口径是否明确', '学术表达是否严谨客观'],
    preferredStructures: ['markdown-structured', 'system-prompt'],
    strategyDirective:
      '严禁虚构参考文献、作者、DOI 或实验数据；明确研究问题、分析维度、证据来源界定与局限性披露要求。',
    samplePlaceholder: '例如：帮我梳理大语言模型幻觉缓解方法的文献综述提纲，指出各路线核心假设与局限。',
  },
  {
    id: 'business-analysis',
    name: '商业分析',
    shortDesc: '决策问题、分析框架、假设声明与可落地行动项',
    optimizationFocus: ['商业决策目标', '市场与竞争分析维度', '显式标注假设前提', '量化指标与风险评估'],
    evaluationCriteria: ['是否面向真实商业决策', '是否区分事实与推测', '结论是否可执行'],
    preferredStructures: ['markdown-structured', 'variable-template'],
    strategyDirective:
      '要求以决策问题为起点，选择适配的分析框架，明确区分已知事实与推理假设，禁止编造行业规模数据，输出可执行建议与风险。',
    samplePlaceholder: '例如：分析一款面向大学生的 AI 笔记订阅工具的定价策略和潜在风险。',
  },
  {
    id: 'finance-research',
    name: '金融研究',
    shortDesc: '口径定义、财务逻辑、风险提示与合规免责边界',
    optimizationFocus: ['研究标的与时间窗口', '财务与估值指标口径', '情景假设与风险因子', '非投资建议合规声明'],
    evaluationCriteria: ['指标口径是否清晰', '是否杜绝编造财报数字', '是否包含风险与信息时效提醒'],
    preferredStructures: ['markdown-structured', 'json-structured'],
    strategyDirective:
      '严格要求仅基于用户提供数据或明确标注的通用框架进行分析，禁止杜撰股价、财报数据或收益承诺，并包含必要的风险边界。',
    samplePlaceholder: '例如：根据我提供的年报摘要，拆解公司毛利率变化原因、现金流质量和主要经营风险。',
  },
  {
    id: 'english-learning',
    name: '英语学习',
    shortDesc: '语言水平分级、地道表达纠错、语境练习与即时反馈',
    optimizationFocus: ['当前英语水平（如四六级/雅思）', '纠错粒度与解释方式', '真实语境例句', '输出练习闭环'],
    evaluationCriteria: ['难度是否适配', '反馈是否具体可改进', '表达是否自然地道'],
    preferredStructures: ['markdown-structured', 'few-shot', 'concise-natural'],
    strategyDirective:
      '明确学习者的目标场景与水平分级，要求逐句指出语法、搭配和语域问题，提供更自然的改写版本并说明原因。',
    samplePlaceholder: '例如：帮我批改一段雅思大作文段落，指出中式表达并给出 Band 7.5 水平的改写建议。',
  },
  {
    id: 'workplace-office',
    name: '职场办公',
    shortDesc: '结论先行、对象明确、高效沟通与格式即用性',
    optimizationFocus: ['汇报对象与沟通目的', '结论先行与要点提炼', '得体语气与篇幅控制', '即拿即用的排版结构'],
    evaluationCriteria: ['信息是否简洁精准', '是否符合职场沟通礼仪', '是否可直接用于邮件/文档/周报'],
    preferredStructures: ['concise-natural', 'markdown-structured', 'variable-template'],
    strategyDirective:
      '遵循结论先行原则，清晰界定收件人角色、核心诉求、关键事实与后续行动项，避免冗余客套和空洞汇报。',
    samplePlaceholder: '例如：把这周完成的 4 项开发任务整理成发给研发总监的简洁周报，突出阻塞风险和下周计划。',
  },
  {
    id: 'ai-painting',
    name: 'AI 绘画',
    shortDesc: '视觉主体、构图光影、风格材质与参数控制（仅生成提示词）',
    optimizationFocus: ['主体动作与细节', '环境与构图视角', '光影氛围与色彩关系', '材质媒介与生成参数'],
    evaluationCriteria: ['画面元素是否具体可视', '是否存在矛盾风格描述', '是否适配目标绘图模型语法'],
    preferredStructures: ['concise-natural', 'markdown-structured'],
    strategyDirective:
      '第一阶段仅生成绘画提示词，不执行出图。将抽象想法转译为具体、可视觉化的主体、构图、光线、色彩与材质词汇，并适配所选模型语法。',
    samplePlaceholder: '例如：画一张极简工业风的智能降噪耳机产品静物图，用于官网首屏展示。',
  },
  {
    id: 'ai-video',
    name: 'AI 视频制作',
    shortDesc: '镜头运动、主体动态、光影演进与节奏时长（仅生成提示词）',
    optimizationFocus: ['单镜头动态演进', '运镜方式与景别切换', '光影色调与空间氛围', '物理合理性与时长节奏'],
    evaluationCriteria: ['动作描述是否连贯可拍摄', '运镜指令是否清晰无冲突', '是否避免过载多场景堆砌'],
    preferredStructures: ['markdown-structured', 'concise-natural'],
    strategyDirective:
      '第一阶段仅生成视频提示词，不执行视频生成。将脚本聚焦于可执行的视觉动态、镜头运动轨迹、景别光影和时序节奏。',
    samplePlaceholder: '例如：生成一段 5 秒城市清晨咖啡馆手冲咖啡的电影感特写镜头提示词。',
  },
];

export function getScenarioStrategy(id: ScenarioId): ScenarioStrategy {
  return SCENARIO_STRATEGIES.find((s) => s.id === id) ?? SCENARIO_STRATEGIES[0];
}
