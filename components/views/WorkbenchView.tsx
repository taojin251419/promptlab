'use client';

import { useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Copy,
  FileDiff,
  FlaskConical,
  Gauge,
  HelpCircle,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Square,
  AlertCircle,
} from 'lucide-react';
import BetaAccessGate from '@/components/BetaAccessGate';
import DiffViewer from '@/components/DiffViewer';
import SafeMarkdown from '@/components/SafeMarkdown';
import VariablePanel from '@/components/VariablePanel';
import { TARGET_MODELS, getTargetModel } from '@/lib/models';
import { formatUsageLabel } from '@/lib/pricing';
import { SCENARIO_STRATEGIES, getScenarioStrategy } from '@/lib/scenarios';
import type {
  IntentAnalysis,
  OptimizeMode,
  OutputLanguage,
  ScenarioId,
  ServerAuthStatus,
  TargetModelId,
  UsageMetrics,
} from '@/lib/types';
import { extractVariableNames } from '@/lib/variables';

export interface WorkbenchSeed {
  id: number;
  prompt?: string;
  scenario?: ScenarioId;
  targetModel?: TargetModelId;
}

interface WorkbenchViewProps {
  authToken: string | null;
  authStatus: ServerAuthStatus | null;
  seed?: WorkbenchSeed | null;
  onAuthenticated: (token: string) => void;
  onRefreshStatus: () => void;
  onSaveToAssets: (payload: {
    title: string;
    content: string;
    scenario: ScenarioId;
    targetModel: TargetModelId;
    note?: string;
  }) => Promise<void>;
  onRecordHistory: (payload: {
    title: string;
    scenario: ScenarioId;
    targetModel: TargetModelId;
    mode: OptimizeMode;
    fullInput: string;
    fullOutput: string;
  }) => Promise<void>;
  onSendToAB: (promptA: string, promptB: string) => void;
  onSendToDiagnosis: (prompt: string, comparePrompt?: string) => void;
}

type OutputTab = 'preview' | 'raw' | 'diff' | 'variables';
type MobilePane = 'input' | 'output';

export default function WorkbenchView({
  authToken,
  authStatus,
  seed,
  onAuthenticated,
  onRefreshStatus,
  onSaveToAssets,
  onRecordHistory,
  onSendToAB,
  onSendToDiagnosis,
}: WorkbenchViewProps) {
  const [rawPrompt, setRawPrompt] = useState(seed?.prompt ?? '');
  const [targetModel, setTargetModel] = useState<TargetModelId>(seed?.targetModel ?? 'deepseek');
  const [scenario, setScenario] = useState<ScenarioId>(seed?.scenario ?? 'software-dev');
  const [mode, setMode] = useState<OptimizeMode>('deep');
  const [outputLanguage, setOutputLanguage] = useState<OutputLanguage>('zh-CN');
  const [customRequirements, setCustomRequirements] = useState('');

  // Smart Clarification state
  const [clarifying, setClarifying] = useState(false);
  const [clarifyAnalysis, setClarifyAnalysis] = useState<IntentAnalysis | null>(null);
  const [clarifyAnswers, setClarifyAnswers] = useState<Record<string, string>>({});

  // Streaming & result state
  const [isGenerating, setIsGenerating] = useState(false);
  const [stageMessage, setStageMessage] = useState('');
  const [streamRawText, setStreamRawText] = useState('');
  const [optimizedPrompt, setOptimizedPrompt] = useState('');
  const [changeSummary, setChangeSummary] = useState('');
  const [usage, setUsage] = useState<UsageMetrics | null>(null);
  const [callsMade, setCallsMade] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState('');

  // Continue optimization (multi-round)
  const [continueOpen, setContinueOpen] = useState(false);
  const [continueInstruction, setContinueInstruction] = useState('');

  // UI view controls
  const [outputTab, setOutputTab] = useState<OutputTab>('preview');
  const [mobilePane, setMobilePane] = useState<MobilePane>('input');
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  const abortRef = useRef<AbortController | null>(null);

  const currentScenario = useMemo(() => getScenarioStrategy(scenario), [scenario]);
  const currentModel = useMemo(() => getTargetModel(targetModel), [targetModel]);
  const maxInputLength = authStatus?.limits.maxInputLength ?? 6000;

  const displayedPrompt = useMemo(() => {
    if (optimizedPrompt) return optimizedPrompt;
    const marker = '---PROMPTLAB_META---';
    const idx = streamRawText.indexOf(marker);
    return idx === -1 ? streamRawText : streamRawText.slice(0, idx).trim();
  }, [optimizedPrompt, streamRawText]);

  const detectedVars = useMemo(() => extractVariableNames(displayedPrompt), [displayedPrompt]);

  const validateBeforeRun = (): boolean => {
    setErrorMsg('');
    const trimmed = rawPrompt.trim();
    if (!trimmed) {
      setErrorMsg('请输入原始需求或提示词后再开始优化。');
      return false;
    }
    if (trimmed.length > maxInputLength) {
      setErrorMsg(`输入长度超出服务端限制（当前 ${trimmed.length} / 上限 ${maxInputLength} 字符）。`);
      return false;
    }
    if (!authToken) {
      setErrorMsg('请先完成上方的内测访问口令验证，未验证的请求无法调用服务端 API。');
      return false;
    }
    return true;
  };

  const handleClarify = async () => {
    if (!validateBeforeRun()) return;
    setClarifying(true);
    setClarifyAnalysis(null);
    setClarifyAnswers({});
    setErrorMsg('');

    try {
      const res = await fetch('/api/clarify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          prompt: rawPrompt.trim(),
          targetModel,
          scenario,
        }),
      });
      const data = (await res.json()) as {
        analysis?: IntentAnalysis;
        error?: string;
      };
      if (!res.ok || !data.analysis) {
        setErrorMsg(data.error || '意图分析失败，请稍后重试。');
        return;
      }
      setClarifyAnalysis(data.analysis);
      onRefreshStatus();
    } catch {
      setErrorMsg('网络请求中断，无法完成意图分析。');
    } finally {
      setClarifying(false);
    }
  };

  const runOptimize = async (isContinuation = false) => {
    if (!validateBeforeRun()) return;
    if (isContinuation && !continueInstruction.trim()) {
      setErrorMsg('请输入本轮继续优化的具体修改方向。');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsGenerating(true);
    setErrorMsg('');
    setStageMessage(
      mode === 'expert'
        ? '专家模式（最多 2 次模型调用）：正在启动候选生成与审校...'
        : '正在连接服务端 DeepSeek 流式引擎...'
    );
    setStreamRawText('');
    if (!isContinuation) {
      setOptimizedPrompt('');
      setChangeSummary('');
    }
    setUsage(null);
    setCallsMade(0);
    setMobilePane('output');

    const answersPayload = clarifyAnalysis?.questions.map((q) => ({
      question: q.question,
      answer: clarifyAnswers[q.id]?.trim() || '',
    }));

    let accumulated = '';
    let finalPrompt = '';
    let finalSummary = '';

    try {
      const res = await fetch('/api/optimize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          prompt: rawPrompt.trim(),
          targetModel,
          scenario,
          mode,
          outputLanguage,
          customRequirements: customRequirements.trim(),
          clarificationAnswers: answersPayload ?? [],
          previousOptimized: isContinuation ? optimizedPrompt : undefined,
          continueInstruction: isContinuation ? continueInstruction.trim() : undefined,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(errJson.error || `优化请求失败（HTTP ${res.status}）`);
        setIsGenerating(false);
        return;
      }

      if (!res.body) {
        setErrorMsg('服务端未返回有效流式响应。');
        setIsGenerating(false);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let currentEvent = 'message';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() ?? '';

        for (const block of parts) {
          const lines = block.split('\n');
          let dataLine = '';
          currentEvent = 'message';
          for (const line of lines) {
            if (line.startsWith('event:')) {
              currentEvent = line.slice('event:'.length).trim();
            } else if (line.startsWith('data:')) {
              dataLine += line.slice('data:'.length).trim();
            }
          }
          if (!dataLine) continue;

          try {
            const payload = JSON.parse(dataLine);
            if (currentEvent === 'stage') {
              setStageMessage(payload.message || '');
            } else if (currentEvent === 'delta') {
              accumulated += payload.text || '';
              setStreamRawText(accumulated);
            } else if (currentEvent === 'done') {
              finalPrompt = payload.optimizedPrompt || accumulated;
              finalSummary = payload.changeSummary || '';
              setOptimizedPrompt(finalPrompt);
              setChangeSummary(finalSummary);
              setUsage(payload.usage || null);
              setCallsMade(payload.callsMade || 1);
              setContinueInstruction('');
              setContinueOpen(false);
              setStageMessage('');
              await onRecordHistory({
                title: `${currentScenario.name} · ${rawPrompt.trim().slice(0, 26)}`,
                scenario,
                targetModel,
                mode,
                fullInput: rawPrompt.trim(),
                fullOutput: finalPrompt,
              });
            } else if (currentEvent === 'error') {
              setErrorMsg(payload.error || '生成过程出现异常中断。');
              if (payload.usage) {
                setUsage(payload.usage);
              }
            }
          } catch {
            // Ignore malformed chunk
          }
        }
      }
      onRefreshStatus();
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        setErrorMsg('已取消生成。因流式响应提前中断，本次用量标记为待核算。');
        setUsage({
          status: 'unknown_interrupted',
          promptTokens: null,
          completionTokens: null,
          totalTokens: null,
          estimatedCostCNY: null,
          estimatedCostUSD: null,
          model: authStatus?.configuredModel ?? 'deepseek-flash',
          latencyMs: 0,
        });
      } else {
        setErrorMsg('网络连接中断，无法完成流式接收。');
      }
    } finally {
      setIsGenerating(false);
      abortRef.current = null;
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const handleCopy = async () => {
    if (!displayedPrompt) return;
    await navigator.clipboard.writeText(displayedPrompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSaveAsset = async () => {
    if (!displayedPrompt) return;
    const title = `${currentScenario.name}：${rawPrompt.trim().slice(0, 24) || '优化提示词'}`;
    await onSaveToAssets({
      title,
      content: displayedPrompt,
      scenario,
      targetModel,
      note: `通过${mode === 'fast' ? '快速' : mode === 'deep' ? '深度' : '专家'}模式生成`,
    });
    setSavedNotice('已保存至本地资产库');
    setTimeout(() => setSavedNotice(''), 2500);
  };

  return (
    <div className="space-y-4 pb-8">
      <BetaAccessGate status={authStatus} onAuthenticated={onAuthenticated} compact />

      {/* Mobile Input / Output switcher */}
      <div className="lg:hidden flex items-center p-1 rounded-lg bg-zinc-200/70 dark:bg-zinc-800/80">
        <button
          type="button"
          onClick={() => setMobilePane('input')}
          className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            mobilePane === 'input'
              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400'
          }`}
        >
          1. 原始需求与参数
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('output')}
          className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            mobilePane === 'output'
              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400'
          }`}
        >
          2. 优化结果与对比
        </button>
      </div>

      {/* Dual-column workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        {/* LEFT COLUMN: Input & Controls */}
        <section
          aria-label="原始需求与优化配置"
          className={`${
            mobilePane === 'input' ? 'flex' : 'hidden lg:flex'
          } flex-col border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 overflow-hidden`}
        >
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                原始需求与优化参数
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                {currentScenario.name} · {currentScenario.shortDesc}
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
              {rawPrompt.length} / {maxInputLength}
            </span>
          </div>

          <div className="p-4 space-y-4 flex-1 flex flex-col">
            {/* Prompt textarea */}
            <div className="space-y-1.5 flex-1 flex flex-col">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="workbench-prompt-input"
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  原始提示词 / 任务想法
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setRawPrompt(currentScenario.samplePlaceholder.replace(/^例如：/, ''))
                  }
                  className="text-xs text-violet-600 dark:text-violet-400 hover:underline whitespace-nowrap shrink-0"
                >
                  填入该场景示例
                </button>
              </div>
              <textarea
                id="workbench-prompt-input"
                value={rawPrompt}
                onChange={(e) => setRawPrompt(e.target.value)}
                rows={7}
                placeholder={currentScenario.samplePlaceholder}
                className="w-full flex-1 min-h-[160px] p-3 text-sm leading-relaxed rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-violet-500/40 resize-y"
              />
            </div>

            {/* Model + Scenario + Language selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="select-scenario"
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  任务场景
                </label>
                <select
                  id="select-scenario"
                  value={scenario}
                  onChange={(e) => setScenario(e.target.value as ScenarioId)}
                  className="w-full px-2.5 py-2 text-sm rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                >
                  {SCENARIO_STRATEGIES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="select-target-model"
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  目标模型适配
                </label>
                <select
                  id="select-target-model"
                  value={targetModel}
                  onChange={(e) => setTargetModel(e.target.value as TargetModelId)}
                  className="w-full px-2.5 py-2 text-sm rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                >
                  {TARGET_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="select-output-lang"
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  输出语言
                </label>
                <select
                  id="select-output-lang"
                  value={outputLanguage}
                  onChange={(e) => setOutputLanguage(e.target.value as OutputLanguage)}
                  className="w-full px-2.5 py-2 text-sm rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                >
                  <option value="zh-CN">简体中文</option>
                  <option value="en-US">English</option>
                  <option value="auto">跟随输入语言</option>
                </select>
              </div>
            </div>

            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              模型适配说明：{currentModel.adaptationSummary}
              {currentModel.isVisualOnly
                ? '（第一阶段仅生成提示词文本，不执行实际图像或视频渲染。）'
                : '（仅用于针对性优化提示词写法，服务端推理统一由官方 DeepSeek API 执行。）'}
            </p>

            {/* Optimization mode segmented control */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">优化模式</span>
                <span className="text-zinc-500 dark:text-zinc-400">
                  {mode === 'fast'
                    ? '1 次快速非思考调用'
                    : mode === 'deep'
                      ? '1 次深度结构与约束优化'
                      : '最多 2 次调用：候选生成 + 审校精修'}
                </span>
              </div>
              <div
                role="radiogroup"
                aria-label="选择优化模式"
                className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800"
              >
                {(
                  [
                    { id: 'fast', label: '快速模式' },
                    { id: 'deep', label: '深度模式' },
                    { id: 'expert', label: '专家模式' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={mode === item.id}
                    onClick={() => setMode(item.id)}
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      mode === item.id
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Custom requirements */}
            <div className="space-y-1">
              <label
                htmlFor="custom-req-input"
                className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                自定义要求（可选）
              </label>
              <input
                id="custom-req-input"
                type="text"
                value={customRequirements}
                onChange={(e) => setCustomRequirements(e.target.value)}
                placeholder="例如：输出为 JSON 格式、包含 {{topic}} 变量占位符、严格控制在 300 字内"
                className="w-full px-3 py-2 text-sm rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
              />
            </div>

            {/* Smart Clarification Panel */}
            {clarifyAnalysis && (
              <div className="p-3.5 rounded-lg border border-violet-200 dark:border-violet-900/60 bg-violet-50/40 dark:bg-violet-950/20 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      意图识别：{clarifyAnalysis.goal}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      复杂度：{clarifyAnalysis.complexity} · 推荐结构：{clarifyAnalysis.recommendedStructure}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setClarifyAnalysis(null)}
                    className="text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 whitespace-nowrap shrink-0"
                  >
                    跳过澄清
                  </button>
                </div>

                {clarifyAnalysis.needsClarification && clarifyAnalysis.questions.length > 0 ? (
                  <div className="space-y-2.5">
                    {clarifyAnalysis.questions.map((q) => (
                      <div key={q.id} className="space-y-1">
                        <label
                          htmlFor={`clarify-${q.id}`}
                          className="text-xs font-medium text-zinc-800 dark:text-zinc-200 block"
                        >
                          {q.question}
                        </label>
                        <input
                          id={`clarify-${q.id}`}
                          type="text"
                          value={clarifyAnswers[q.id] ?? ''}
                          onChange={(e) =>
                            setClarifyAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                          placeholder={`留空将采用默认假设：${q.defaultAssumption}`}
                          className="w-full px-2.5 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    当前需求信息已较清晰，可直接执行优化，无需额外澄清。
                  </p>
                )}
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 p-3 rounded-md border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Primary Actions */}
            <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 dark:border-zinc-800/80">
              <button
                type="button"
                disabled={clarifying || isGenerating}
                onClick={handleClarify}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                {clarifying ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <HelpCircle className="w-3.5 h-3.5" />
                )}
                智能需求澄清（可选）
              </button>

              <div className="flex items-center gap-2">
                {isGenerating ? (
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-md bg-rose-600 text-white hover:bg-rose-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    停止生成
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => runOptimize(false)}
                    className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium rounded-md bg-violet-600 text-white hover:bg-violet-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-4 h-4" />
                    开始优化
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: Streaming Output, Preview, Diff, Variables */}
        <section
          aria-label="优化结果与工作区"
          className={`${
            mobilePane === 'output' ? 'flex' : 'hidden lg:flex'
          } flex-col border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 overflow-hidden`}
        >
          <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
            <div role="tablist" aria-label="输出视图切换" className="flex items-center gap-1">
              {(
                [
                  { id: 'preview', label: 'Markdown 预览' },
                  { id: 'raw', label: '纯文本' },
                  { id: 'diff', label: '版本对比' },
                  {
                    id: 'variables',
                    label: detectedVars.length > 0 ? `变量 (${detectedVars.length})` : '变量引擎',
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={outputTab === tab.id}
                  onClick={() => setOutputTab(tab.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    outputTab === tab.id
                      ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!displayedPrompt}
                onClick={handleCopy}
                aria-label="一键复制优化后的提示词"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? '已复制' : '复制'}
              </button>
              <button
                type="button"
                disabled={!displayedPrompt}
                onClick={handleSaveAsset}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                保存资产
              </button>
            </div>
          </div>

          <div className="p-4 flex-1 flex flex-col gap-4 overflow-auto">
            {isGenerating && stageMessage && (
              <div className="flex items-center gap-2 text-xs text-violet-700 dark:text-violet-300 bg-violet-50/60 dark:bg-violet-950/30 px-3 py-2 rounded-md">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>{stageMessage}</span>
              </div>
            )}

            {savedNotice && (
              <div className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-2 rounded-md">
                {savedNotice}
              </div>
            )}

            {!displayedPrompt && !isGenerating ? (
              <div className="flex-1 min-h-[280px] flex flex-col items-center justify-center text-center px-6 py-10 text-zinc-500 dark:text-zinc-400 space-y-2">
                <SlidersHorizontal className="w-7 h-7 text-zinc-300 dark:text-zinc-700" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  优化后的提示词将在此实时流式呈现
                </p>
                <p className="text-xs max-w-sm leading-relaxed">
                  左侧输入需求并点击「开始优化」后，可一键复制、对比修改差异、继续多轮迭代，或送入 A/B 实验室验证真实效果。
                </p>
              </div>
            ) : (
              <>
                {outputTab === 'preview' && (
                  <div className="min-h-[220px] p-3.5 rounded-md border border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/60">
                    <SafeMarkdown content={displayedPrompt} />
                  </div>
                )}

                {outputTab === 'raw' && (
                  <pre className="min-h-[220px] p-3.5 rounded-md border border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/60 text-xs sm:text-sm font-mono whitespace-pre-wrap break-words text-zinc-800 dark:text-zinc-200 overflow-auto">
                    {displayedPrompt}
                  </pre>
                )}

                {outputTab === 'diff' && (
                  <DiffViewer
                    beforeLabel="原始需求"
                    afterLabel="优化结果"
                    beforeText={rawPrompt}
                    afterText={displayedPrompt}
                  />
                )}

                {outputTab === 'variables' && (
                  <VariablePanel
                    templateName={`${currentScenario.name}提示词`}
                    content={displayedPrompt}
                  />
                )}

                {changeSummary && (
                  <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5">
                    <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      修改说明与结构依据
                    </h3>
                    <SafeMarkdown content={changeSummary} className="text-xs" />
                  </div>
                )}

                {/* Continue optimize panel */}
                {continueOpen && (
                  <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                    <label
                      htmlFor="continue-instruction-input"
                      className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block"
                    >
                      本轮继续优化指令（人工触发，不自动循环）
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        id="continue-instruction-input"
                        type="text"
                        value={continueInstruction}
                        onChange={(e) => setContinueInstruction(e.target.value)}
                        placeholder="例如：精简字数 30%、增加反面约束、改写为 JSON 输出格式"
                        className="flex-1 px-3 py-2 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                      />
                      <button
                        type="button"
                        disabled={isGenerating}
                        onClick={() => runOptimize(true)}
                        className="px-3.5 py-2 text-xs font-medium rounded-md bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        执行本轮优化
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Result Footer: Real usage + Follow-up workflow actions */}
          <div className="px-4 py-2.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/40 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
              {usage ? (
                <span>
                  {usage.model} · {formatUsageLabel(usage)}
                  {callsMade > 0 ? ` · ${callsMade} 次调用` : ''}
                  {usage.latencyMs > 0 ? ` · ${(usage.latencyMs / 1000).toFixed(2)}s` : ''}
                </span>
              ) : (
                <span>等待执行 · 真实用量由 DeepSeek stream_options.include_usage 返回</span>
              )}
            </div>

            {displayedPrompt && !isGenerating && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setContinueOpen((v) => !v)}
                  className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-300 hover:text-violet-600 dark:hover:text-violet-400 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  继续优化
                </button>
                <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => onSendToAB(rawPrompt, displayedPrompt)}
                  className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-300 hover:text-violet-600 dark:hover:text-violet-400 whitespace-nowrap shrink-0"
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  送入 A/B 实测
                </button>
                <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => onSendToDiagnosis(displayedPrompt, rawPrompt)}
                  className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-300 hover:text-violet-600 dark:hover:text-violet-400 whitespace-nowrap shrink-0"
                >
                  <Gauge className="w-3.5 h-3.5" />
                  多维诊断
                </button>
                <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => setOutputTab('diff')}
                  className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-300 hover:text-violet-600 dark:hover:text-violet-400 whitespace-nowrap shrink-0"
                >
                  <FileDiff className="w-3.5 h-3.5" />
                  对比差异
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
