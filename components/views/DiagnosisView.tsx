'use client';

import { useState } from 'react';
import { AlertCircle, Gauge, Info, Loader2 } from 'lucide-react';
import BetaAccessGate from '@/components/BetaAccessGate';
import RadarChart from '@/components/RadarChart';
import { TARGET_MODELS } from '@/lib/models';
import { formatUsageLabel } from '@/lib/pricing';
import { SCENARIO_STRATEGIES } from '@/lib/scenarios';
import type { DiagnosisResult, ScenarioId, ServerAuthStatus, TargetModelId } from '@/lib/types';

export interface DiagnosisSeed {
  id: number;
  prompt: string;
  comparePrompt?: string;
}

interface DiagnosisViewProps {
  authToken: string | null;
  authStatus: ServerAuthStatus | null;
  seed?: DiagnosisSeed | null;
  onAuthenticated: (token: string) => void;
  onRefreshStatus: () => void;
  onSendToWorkbench: (prompt: string, scenario: ScenarioId, targetModel: TargetModelId) => void;
}

export default function DiagnosisView({
  authToken,
  authStatus,
  seed,
  onAuthenticated,
  onRefreshStatus,
  onSendToWorkbench,
}: DiagnosisViewProps) {
  const [prompt, setPrompt] = useState(seed?.prompt ?? '');
  const [comparePrompt, setComparePrompt] = useState(seed?.comparePrompt ?? '');
  const [showCompare, setShowCompare] = useState(Boolean(seed?.comparePrompt));
  const [scenario, setScenario] = useState<ScenarioId>('software-dev');
  const [targetModel, setTargetModel] = useState<TargetModelId>('deepseek');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<DiagnosisResult | null>(null);

  const handleDiagnose = async () => {
    setErrorMsg('');
    if (!prompt.trim()) {
      setErrorMsg('请输入待诊断的提示词。');
      return;
    }
    if (!authToken) {
      setErrorMsg('请先通过内测访问口令验证后再执行提示词诊断。');
      return;
    }

    setLoading(true);
    setResult(null);
    try {
      const res = await fetch('/api/diagnose', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          prompt: prompt.trim(),
          comparePrompt: showCompare && comparePrompt.trim() ? comparePrompt.trim() : undefined,
          scenario,
          targetModel,
        }),
      });
      const data = (await res.json()) as DiagnosisResult & { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || '诊断执行失败。');
        return;
      }
      setResult(data);
      onRefreshStatus();
    } catch {
      setErrorMsg('网络中断，无法完成提示词诊断。');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-10">
      <BetaAccessGate status={authStatus} onAuthenticated={onAuthenticated} compact />

      <div>
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">提示词诊断系统</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
          围绕目标清晰度、信息完整性、任务可执行性、约束合理性、输出可控性与模型适配程度给出模型辅助参考评估与具体评分依据。
        </p>
      </div>

      <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="diag-scenario"
              className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              评估场景基准
            </label>
            <select
              id="diag-scenario"
              value={scenario}
              onChange={(e) => setScenario(e.target.value as ScenarioId)}
              className="w-full px-2.5 py-2 text-sm rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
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
              htmlFor="diag-model"
              className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              目标适配模型
            </label>
            <select
              id="diag-model"
              value={targetModel}
              onChange={(e) => setTargetModel(e.target.value as TargetModelId)}
              className="w-full px-2.5 py-2 text-sm rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
            >
              {TARGET_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="diag-prompt-input"
            className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block"
          >
            待诊断提示词
          </label>
          <textarea
            id="diag-prompt-input"
            rows={5}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="粘贴需要体检的提示词..."
            className="w-full p-3 text-sm rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
          />
        </div>

        <div className="flex items-center justify-between flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowCompare((v) => !v)}
            className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
          >
            {showCompare ? '收起对比版本输入框' : '+ 添加原始/对照版本进行对比评估'}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={handleDiagnose}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-md bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Gauge className="w-4 h-4" />}
            {loading ? '正在分析...' : '开始六维诊断'}
          </button>
        </div>

        {showCompare && (
          <div className="space-y-1.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
            <label
              htmlFor="diag-compare-input"
              className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block"
            >
              对照版本提示词（可选）
            </label>
            <textarea
              id="diag-compare-input"
              rows={4}
              value={comparePrompt}
              onChange={(e) => setComparePrompt(e.target.value)}
              placeholder="粘贴原始版本或另一候选版本用于对比..."
              className="w-full p-3 text-sm rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
            />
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
      </div>

      {/* Diagnosis Result */}
      {result && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 p-5">
            {/* Radar + overall reference score */}
            <div className="lg:col-span-5 flex flex-col items-center justify-center border-b lg:border-b-0 lg:border-r border-zinc-200 dark:border-zinc-800 pb-5 lg:pb-0 lg:pr-5">
              <div className="text-center mb-2">
                <div className="text-xs text-zinc-500 dark:text-zinc-400">综合参考评分（模型辅助）</div>
                <div className="text-4xl font-bold font-mono tabular-nums text-zinc-950 dark:text-zinc-50 mt-1">
                  {result.overallScore}
                  <span className="text-sm font-normal text-zinc-400"> / 100</span>
                </div>
              </div>
              <RadarChart dimensions={result.dimensions} size={270} />
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono mt-2">
                {formatUsageLabel(result.usage)}
              </div>
            </div>

            {/* 6-dimension detailed rationale */}
            <div className="lg:col-span-7 space-y-3">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                分项评分与依据
              </h2>
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {result.dimensions.map((dim) => (
                  <div key={dim.key} className="py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                        {dim.label}
                      </span>
                      <span className="text-xs font-mono tabular-nums font-semibold text-violet-700 dark:text-violet-400">
                        {dim.score} / 100
                      </span>
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {dim.rationale}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 p-4 space-y-2">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                定位到的具体问题
              </h3>
              {result.issues.length > 0 ? (
                <ul className="space-y-1.5 text-xs text-zinc-700 dark:text-zinc-300 list-disc pl-4">
                  {result.issues.map((issue, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {issue}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-zinc-500">未发现显著结构性问题。</p>
              )}
            </div>

            <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  可执行改进建议
                </h3>
                <button
                  type="button"
                  onClick={() => onSendToWorkbench(prompt, scenario, targetModel)}
                  className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline whitespace-nowrap shrink-0"
                >
                  送入工作台优化
                </button>
              </div>
              {result.suggestions.length > 0 ? (
                <ul className="space-y-1.5 text-xs text-zinc-700 dark:text-zinc-300 list-disc pl-4">
                  {result.suggestions.map((sug, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {sug}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-zinc-500">暂无补充建议。</p>
              )}
            </div>
          </div>

          {result.comparisonNote && (
            <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 p-4 space-y-1">
              <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                版本对比结论
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {result.comparisonNote}
              </p>
            </div>
          )}

          <div className="flex items-start gap-2 text-xs text-zinc-500 dark:text-zinc-400 px-1">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{result.disclaimer}</span>
          </div>
        </div>
      )}
    </div>
  );
}
