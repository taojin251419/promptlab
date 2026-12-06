'use client';

import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Scale,
  ThumbsUp,
} from 'lucide-react';
import BetaAccessGate from '@/components/BetaAccessGate';
import DiffViewer from '@/components/DiffViewer';
import SafeMarkdown from '@/components/SafeMarkdown';
import { formatUsageLabel } from '@/lib/pricing';
import type { ABEvaluationResult, ABRunOutput, ServerAuthStatus } from '@/lib/types';

export interface ABLabSeed {
  id: number;
  promptA: string;
  promptB: string;
}

interface ABLabViewProps {
  authToken: string | null;
  authStatus: ServerAuthStatus | null;
  seed?: ABLabSeed | null;
  onAuthenticated: (token: string) => void;
  onRefreshStatus: () => void;
  onRecordHistory: (payload: {
    title: string;
    fullInput: string;
    fullOutput: string;
  }) => Promise<void>;
}

export default function ABLabView({
  authToken,
  authStatus,
  seed,
  onAuthenticated,
  onRefreshStatus,
  onRecordHistory,
}: ABLabViewProps) {
  const [promptA, setPromptA] = useState(
    seed?.promptA ?? '请帮我总结下面这段产品更新说明，重点突出对用户有价值的变化。'
  );
  const [promptB, setPromptB] = useState(
    seed?.promptB ??
      '你是产品发布编辑。请根据用户提供的更新说明，按以下三部分输出简明公告：\n1. 核心新增能力（最多3条，每条说明具体用户收益）\n2. 重要修复与体验改进\n3. 升级注意事项（若原文未提及则省略）\n约束：仅基于原文事实，不编造未提及功能，总字数不超过 220 字。'
  );
  const [testTask, setTestTask] = useState(
    '本次 2.3 版本新增了浏览器本地 IndexedDB 提示词版本快照功能，支持一键回滚历史版本；修复了暗色模式下代码块文字对比度偏低的问题；移除了旧版未使用的导出格式。注意：升级不会清空原有收藏，但建议先导出 JSON 备份。'
  );
  const [criteria, setCriteria] = useState('信息准确无编造、结构清晰、可直接发给终端用户阅读');
  const [temperature, setTemperature] = useState(0.3);

  const [running, setRunning] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [resultA, setResultA] = useState<ABRunOutput | null>(null);
  const [resultB, setResultB] = useState<ABRunOutput | null>(null);
  const [runMeta, setRunMeta] = useState<{ model: string; temperature: number; note: string } | null>(
    null
  );
  const [manualWinner, setManualWinner] = useState<'A' | 'B' | 'tie' | null>(null);
  const [aiEval, setAiEval] = useState<ABEvaluationResult | null>(null);
  const [showDiff, setShowDiff] = useState(false);

  const handleRunAB = async () => {
    setErrorMsg('');
    if (!promptA.trim() || !promptB.trim() || !testTask.trim()) {
      setErrorMsg('请完整填写提示词 A、提示词 B 以及相同测试任务。');
      return;
    }
    if (!authToken) {
      setErrorMsg('请先通过内测访问验证后再运行真实 A/B 对照实验。');
      return;
    }

    setRunning(true);
    setResultA(null);
    setResultB(null);
    setAiEval(null);
    setManualWinner(null);

    try {
      const res = await fetch('/api/ab-test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          promptA: promptA.trim(),
          promptB: promptB.trim(),
          testTask: testTask.trim(),
          temperature,
        }),
      });
      const data = (await res.json()) as {
        model?: string;
        temperature?: number;
        note?: string;
        resultA?: ABRunOutput;
        resultB?: ABRunOutput;
        error?: string;
      };
      if (!res.ok || !data.resultA || !data.resultB) {
        setErrorMsg(data.error || 'A/B 对照执行失败。');
        return;
      }

      setResultA(data.resultA);
      setResultB(data.resultB);
      setRunMeta({
        model: data.model || '',
        temperature: data.temperature ?? temperature,
        note: data.note || '',
      });
      onRefreshStatus();

      await onRecordHistory({
        title: `A/B 对照：${testTask.trim().slice(0, 24)}`,
        fullInput: `[Prompt A]\n${promptA}\n\n[Prompt B]\n${promptB}\n\n[Test Task]\n${testTask}`,
        fullOutput: `[Output A]\n${data.resultA.output}\n\n[Output B]\n${data.resultB.output}`,
      });
    } catch {
      setErrorMsg('网络中断，A/B 对照实验未能完成。');
    } finally {
      setRunning(false);
    }
  };

  const handleBlindEvaluate = async () => {
    if (!resultA?.output || !resultB?.output || !authToken) return;
    setEvaluating(true);
    setErrorMsg('');

    try {
      const res = await fetch('/api/ab-evaluate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          testTask: testTask.trim(),
          outputA: resultA.output,
          outputB: resultB.output,
          criteria: criteria.trim(),
        }),
      });
      const data = (await res.json()) as ABEvaluationResult & { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || '自动盲评失败。');
        return;
      }
      setAiEval(data);
      onRefreshStatus();
    } catch {
      setErrorMsg('网络异常，无法完成自动盲评。');
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-10">
      <BetaAccessGate status={authStatus} onAuthenticated={onAuthenticated} compact />

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">
            A/B 对照实验室
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
            使用完全相同的 DeepSeek 模型与温度参数并行运行两个提示词版本，真实对比输出质量、耗时与成本。
          </p>
        </div>

        {/* Pre-run cost & call-count notice */}
        <div className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/60 px-3 py-2 rounded-md">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>
            预计调用：<strong className="font-mono">2 次</strong> DeepSeek API（可选盲评另需{' '}
            <strong className="font-mono">+1 次</strong>），将产生对应 API Token 费用
          </span>
        </div>
      </div>

      {/* Inputs grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label
            htmlFor="ab-prompt-a"
            className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 block"
          >
            提示词 A（基准版本）
          </label>
          <textarea
            id="ab-prompt-a"
            rows={6}
            value={promptA}
            onChange={(e) => setPromptA(e.target.value)}
            className="w-full p-3 text-sm rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="ab-prompt-b"
            className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 block"
          >
            提示词 B（对照版本）
          </label>
          <textarea
            id="ab-prompt-b"
            rows={6}
            value={promptB}
            onChange={(e) => setPromptB(e.target.value)}
            className="w-full p-3 text-sm rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 p-4">
        <div className="lg:col-span-2 space-y-1.5">
          <label
            htmlFor="ab-test-task"
            className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 block"
          >
            相同测试任务输入（将同时发送给 A 与 B）
          </label>
          <textarea
            id="ab-test-task"
            rows={3}
            value={testTask}
            onChange={(e) => setTestTask(e.target.value)}
            className="w-full p-2.5 text-sm rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
          />
        </div>

        <div className="space-y-3 flex flex-col justify-between">
          <div className="space-y-1.5">
            <label
              htmlFor="ab-criteria"
              className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block"
            >
              自定义评价标准（可选）
            </label>
            <input
              id="ab-criteria"
              type="text"
              value={criteria}
              onChange={(e) => setCriteria(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
              <label htmlFor="ab-temp">温度参数</label>
              <input
                id="ab-temp"
                type="number"
                step={0.1}
                min={0}
                max={1.2}
                value={temperature}
                onChange={(e) => setTemperature(Number(e.target.value))}
                className="w-16 px-2 py-1 text-xs font-mono tabular-nums rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              />
            </div>

            <button
              type="button"
              disabled={running}
              onClick={handleRunAB}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-md bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {running ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FlaskConical className="w-4 h-4" />
              )}
              {running ? '并行运行中...' : '运行真实对照（2 次调用）'}
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 p-3 rounded-md border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Results comparison */}
      {resultA && resultB && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
              实验模型：<span className="font-mono text-zinc-800 dark:text-zinc-200">{runMeta?.model}</span> ·
              温度：<span className="font-mono tabular-nums">{runMeta?.temperature}</span> ·{' '}
              {runMeta?.note}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowDiff((v) => !v)}
                className="px-3 py-1.5 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
              >
                {showDiff ? '隐藏逐行差异' : '查看输出差异 Diff'}
              </button>
              <button
                type="button"
                disabled={evaluating || !resultA.output || !resultB.output}
                onClick={handleBlindEvaluate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-white disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                {evaluating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Scale className="w-3.5 h-3.5" />
                )}
                启用匿名盲评（+1 次调用）
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {[resultA, resultB].map((res) => (
              <div
                key={res.label}
                className={`border rounded-lg bg-white dark:bg-zinc-900 overflow-hidden flex flex-col ${
                  manualWinner === res.label
                    ? 'border-violet-500 dark:border-violet-400'
                    : 'border-zinc-200 dark:border-zinc-800'
                }`}
              >
                <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 bg-zinc-50/70 dark:bg-zinc-950/50">
                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    版本 {res.label} 真实输出
                  </span>
                  <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                    {(res.usage.latencyMs / 1000).toFixed(2)}s · {formatUsageLabel(res.usage)}
                  </span>
                </div>
                <div className="p-4 flex-1 min-h-[200px]">
                  {res.error ? (
                    <p className="text-xs text-rose-600 dark:text-rose-400">{res.error}</p>
                  ) : (
                    <SafeMarkdown content={res.output} />
                  )}
                </div>
                <div className="px-4 py-2.5 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    人工偏好判定
                  </span>
                  <button
                    type="button"
                    onClick={() => setManualWinner(res.label)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      manualWinner === res.label
                        ? 'bg-violet-600 text-white'
                        : 'border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    {manualWinner === res.label ? `已选版本 ${res.label} 胜出` : `选版本 ${res.label} 更好`}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => setManualWinner('tie')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                manualWinner === 'tie'
                  ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                  : 'border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              人工判定：两版旗鼓相当（平局）
            </button>
          </div>

          {showDiff && (
            <DiffViewer
              beforeLabel="版本 A 输出"
              afterLabel="版本 B 输出"
              beforeText={resultA.output}
              afterText={resultB.output}
            />
          )}

          {aiEval && (
            <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    匿名盲评参考报告（自动评估偏向：
                    {aiEval.winner === 'tie' ? '平局' : `版本 ${aiEval.winner}`}）
                  </h3>
                </div>
                <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                  盲测顺序：候选1=版本{aiEval.blindMapping.candidate1Was} / 候选2=版本
                  {aiEval.blindMapping.candidate2Was} · {formatUsageLabel(aiEval.usage)}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="space-y-1.5">
                  <div className="font-semibold text-zinc-800 dark:text-zinc-200">任务完成情况</div>
                  <p className="text-zinc-600 dark:text-zinc-400">
                    <strong className="text-zinc-800 dark:text-zinc-200">A：</strong>
                    {aiEval.taskCompletion.a}
                  </p>
                  <p className="text-zinc-600 dark:text-zinc-400">
                    <strong className="text-zinc-800 dark:text-zinc-200">B：</strong>
                    {aiEval.taskCompletion.b}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="font-semibold text-zinc-800 dark:text-zinc-200">格式遵循程度</div>
                  <p className="text-zinc-600 dark:text-zinc-400">
                    <strong className="text-zinc-800 dark:text-zinc-200">A：</strong>
                    {aiEval.formatCompliance.a}
                  </p>
                  <p className="text-zinc-600 dark:text-zinc-400">
                    <strong className="text-zinc-800 dark:text-zinc-200">B：</strong>
                    {aiEval.formatCompliance.b}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="font-semibold text-zinc-800 dark:text-zinc-200">事实与逻辑检查</div>
                  <p className="text-zinc-600 dark:text-zinc-400">
                    <strong className="text-zinc-800 dark:text-zinc-200">A：</strong>
                    {aiEval.logicAndFactCheck.a}
                  </p>
                  <p className="text-zinc-600 dark:text-zinc-400">
                    <strong className="text-zinc-800 dark:text-zinc-200">B：</strong>
                    {aiEval.logicAndFactCheck.b}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-1 text-xs">
                <p className="text-zinc-800 dark:text-zinc-200">{aiEval.summary}</p>
                <p className="text-zinc-500 dark:text-zinc-400">
                  主观任务区分说明：{aiEval.subjectiveNote}
                  {manualWinner
                    ? `（你当前的人工选择为：${manualWinner === 'tie' ? '平局' : `版本 ${manualWinner}`}）`
                    : ''}
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
