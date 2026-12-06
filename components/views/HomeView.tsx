'use client';

import { ArrowRight, FlaskConical, Gauge, Layers, Sparkles, Wand2, Undo2 } from 'lucide-react';
import { SCENARIO_STRATEGIES } from '@/lib/scenarios';
import type { NavSection, ScenarioId, ServerAuthStatus } from '@/lib/types';

interface HomeViewProps {
  authStatus: ServerAuthStatus | null;
  assetCount: number;
  historyCount: number;
  templateCount: number;
  onNavigate: (section: NavSection) => void;
  onQuickStartScenario: (scenario: ScenarioId, samplePrompt: string) => void;
}

const CAPABILITIES = [
  {
    id: 'workbench' as NavSection,
    title: '01. 自适应智能优化',
    mechanism: '意图识别 · 智能澄清 · 快速/深度/专家三档模式',
    outcome: '基于 12 类场景策略与 11 类目标模型语法，生成简洁、可控、直接可用的提示词。',
    icon: Wand2,
  },
  {
    id: 'ab-lab' as NavSection,
    title: '02. A/B 对照实验室',
    mechanism: '同模型同参数并行真实运行 · 可选匿名盲评',
    outcome: '用真实输出差异、耗时、Token 消耗与估算成本验证优化是否真的带来提升。',
    icon: FlaskConical,
  },
  {
    id: 'diagnosis' as NavSection,
    title: '03. 六维提示词诊断',
    mechanism: '清晰度 · 完整性 · 可执行性 · 约束 · 可控性 · 适配度',
    outcome: '逐项给出评分依据、缺陷定位与改进建议，支持原始版与优化版客观对比。',
    icon: Gauge,
  },
  {
    id: 'reverse' as NavSection,
    title: '04. 提示词反向工程',
    mechanism: '结构拆解 · 语风提取 · 输出格式归纳',
    outcome: '从优秀文章、代码或 AI 样本中提炼可复现类似效果的候选提示词与复用变量。',
    icon: Undo2,
  },
];

export default function HomeView({
  authStatus,
  assetCount,
  historyCount,
  templateCount,
  onNavigate,
  onQuickStartScenario,
}: HomeViewProps) {
  const featuredScenarios = SCENARIO_STRATEGIES.slice(0, 6);

  return (
    <div className="max-w-6xl mx-auto space-y-12 pb-12">
      {/* Hero section */}
      <section className="pt-4 sm:pt-8 pb-8 border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-3xl space-y-5">
          <p className="text-xs font-medium tracking-wide text-violet-600 dark:text-violet-400">
            PromptLab · 提示词实验室
          </p>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 leading-[1.15] [text-wrap:balance]">
            让每一次提问，都接近专业水平。
          </h1>
          <p className="text-base sm:text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-2xl">
            面向大学生、内容创作者、程序员与科研人员的提示词工程工作台。集自适应生成优化、多维诊断、真实 A/B 对照实验、变量模板引擎与本地版本管理于一体。
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('workbench')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              进入智能优化工作台
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('templates')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors whitespace-nowrap shrink-0"
            >
              <Layers className="w-4 h-4" />
              浏览 {templateCount} 套原创模板
            </button>
          </div>
        </div>

        {/* Quiet inline workspace metrics strip (real local & server facts only) */}
        <div className="mt-10 pt-6 border-t border-zinc-200/70 dark:border-zinc-800/70 grid grid-cols-2 sm:grid-cols-4 gap-6">
          <div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">内置质量模板</div>
            <div className="mt-1 text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums font-mono">
              {templateCount}
            </div>
            <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-500">覆盖 8 大高频领域</div>
          </div>
          <div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">本地收藏资产</div>
            <div className="mt-1 text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums font-mono">
              {assetCount}
            </div>
            <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-500">IndexedDB 浏览器本地保存</div>
          </div>
          <div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">历史记录</div>
            <div className="mt-1 text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums font-mono">
              {historyCount}
            </div>
            <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-500">支持随时回溯与版本对比</div>
          </div>
          <div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">服务端推理引擎</div>
            <div className="mt-1 text-base font-semibold text-zinc-900 dark:text-zinc-100 font-mono truncate">
              {authStatus?.configuredModel ?? 'deepseek-flash'}
            </div>
            <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-500">
              {authStatus
                ? authStatus.deepseekConfigured
                  ? 'DeepSeek 官方 API 已就绪'
                  : '待配置 DEEPSEEK_API_KEY'
                : '正在检测服务配置'}
            </div>
          </div>
        </div>
      </section>

      {/* Core workflow capabilities */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              完整提示词工程闭环
            </h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
              从模糊想法到可验证、可复用、可版本化管理的专业提示词资产。
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            return (
              <button
                key={cap.id}
                type="button"
                onClick={() => onNavigate(cap.id)}
                className="group text-left p-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 hover:border-violet-400/70 dark:hover:border-violet-500/60 transition-colors flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-base font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors">
                      {cap.title}
                    </span>
                    <Icon className="w-4 h-4 text-zinc-400 group-hover:text-violet-500 transition-colors" />
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">{cap.mechanism}</p>
                  <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    {cap.outcome}
                  </p>
                </div>
                <div className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400 group-hover:text-violet-600 dark:group-hover:text-violet-400">
                  立即使用
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Scenario quick starters */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              按场景快速启动
            </h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
              每个场景内置独立的优化目标、约束边界与评价标准，一键载入示例需求。
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('workbench')}
            className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline whitespace-nowrap shrink-0"
          >
            查看全部 12 类场景
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {featuredScenarios.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() =>
                onQuickStartScenario(
                  sc.id,
                  sc.samplePlaceholder.replace(/^例如：/, '')
                )
              }
              className="text-left p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors space-y-1.5"
            >
              <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {sc.name}
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                {sc.shortDesc}
              </p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
