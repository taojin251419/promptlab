'use client';

import { useState } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  Copy,
  Info,
  Loader2,
  Undo2,
  Wand2,
} from 'lucide-react';
import BetaAccessGate from '@/components/BetaAccessGate';
import SafeMarkdown from '@/components/SafeMarkdown';
import { TARGET_MODELS } from '@/lib/models';
import { formatUsageLabel } from '@/lib/pricing';
import type {
  OutputLanguage,
  ReverseEngineeringResult,
  ServerAuthStatus,
  TargetModelId,
} from '@/lib/types';

interface ReverseViewProps {
  authToken: string | null;
  authStatus: ServerAuthStatus | null;
  onAuthenticated: (token: string) => void;
  onRefreshStatus: () => void;
  onSaveToAssets: (payload: {
    title: string;
    content: string;
    targetModel: TargetModelId;
  }) => Promise<void>;
  onSendToWorkbench: (prompt: string, targetModel: TargetModelId) => void;
}

export default function ReverseView({
  authToken,
  authStatus,
  onAuthenticated,
  onRefreshStatus,
  onSaveToAssets,
  onSendToWorkbench,
}: ReverseViewProps) {
  const [sampleContent, setSampleContent] = useState('');
  const [contentType, setContentType] = useState<
    'article' | 'copywriting' | 'code' | 'markdown' | 'ai-output' | 'other'
  >('ai-output');
  const [targetModel, setTargetModel] = useState<TargetModelId>('deepseek');
  const [outputLanguage, setOutputLanguage] = useState<OutputLanguage>('zh-CN');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<ReverseEngineeringResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  const handleAnalyze = async () => {
    setErrorMsg('');
    if (sampleContent.trim().length < 10) {
      setErrorMsg('请粘贴至少 10 个字符的样本内容（文章、文案、代码、Markdown 或 AI 输出）。');
      return;
    }
    if (!authToken) {
      setErrorMsg('请先通过内测访问验证后再运行反向工程分析。');
      return;
    }

    setLoading(true);
    setResult(null);
    try {
      const res = await fetch('/api/reverse', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          sampleContent: sampleContent.trim(),
          contentType,
          targetModel,
          outputLanguage,
        }),
      });
      const data = (await res.json()) as ReverseEngineeringResult & { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || '反向工程分析失败。');
        return;
      }
      setResult(data);
      onRefreshStatus();
    } catch {
      setErrorMsg('网络异常，无法完成反向工程分析。');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!result?.candidatePrompt) return;
    await navigator.clipboard.writeText(result.candidatePrompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSave = async () => {
    if (!result?.candidatePrompt) return;
    await onSaveToAssets({
      title: `反向工程候选提示词 · ${sampleContent.trim().slice(0, 18)}`,
      content: result.candidatePrompt,
      targetModel,
    });
    setSavedMsg('已保存至本地资产库');
    setTimeout(() => setSavedMsg(''), 2500);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-10">
      <BetaAccessGate status={authStatus} onAuthenticated={onAuthenticated} compact />

      <div>
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">提示词反向工程</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
          分析优秀文章、文案、代码、Markdown 或 AI 生成样本的结构与语言风格，推导出可复现类似效果的候选提示词（不宣称还原不可知的真实原始提示词）。
        </p>
      </div>

      <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label htmlFor="rev-type" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              样本类型
            </label>
            <select
              id="rev-type"
              value={contentType}
              onChange={(e) => setContentType(e.target.value as typeof contentType)}
              className="w-full px-2.5 py-2 text-sm rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
            >
              <option value="ai-output">AI 生成结果</option>
              <option value="article">深度文章</option>
              <option value="copywriting">营销/自媒体文案</option>
              <option value="code">代码片段</option>
              <option value="markdown">Markdown 文档</option>
              <option value="other">其他文本</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="rev-model" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              目标模型适配
            </label>
            <select
              id="rev-model"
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

          <div className="space-y-1">
            <label htmlFor="rev-lang" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              候选提示词语言
            </label>
            <select
              id="rev-lang"
              value={outputLanguage}
              onChange={(e) => setOutputLanguage(e.target.value as OutputLanguage)}
              className="w-full px-2.5 py-2 text-sm rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
            >
              <option value="zh-CN">简体中文</option>
              <option value="en-US">English</option>
              <option value="auto">跟随样本语言</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="rev-sample-input"
            className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block"
          >
            粘贴目标效果样本
          </label>
          <textarea
            id="rev-sample-input"
            rows={7}
            value={sampleContent}
            onChange={(e) => setSampleContent(e.target.value)}
            placeholder="粘贴你希望复现其结构、语气或格式特征的样本内容..."
            className="w-full p-3 text-sm rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
          />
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

        <div className="flex justify-end">
          <button
            type="button"
            disabled={loading}
            onClick={handleAnalyze}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-md bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Undo2 className="w-4 h-4" />}
            {loading ? '分析样本中...' : '生成候选复现提示词'}
          </button>
        </div>
      </div>

      {result && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { title: '结构层次特征', body: result.analysis.structure },
              { title: '语言与风格特征', body: result.analysis.toneAndStyle },
              { title: '任务与约束特征', body: result.analysis.taskCharacteristics },
              { title: '输出格式规范', body: result.analysis.outputFormat },
            ].map((item) => (
              <div
                key={item.title}
                className="border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 p-3.5 space-y-1"
              >
                <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  {item.title}
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {item.body}
                </p>
              </div>
            ))}
          </div>

          <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                候选复现提示词
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {savedMsg && (
                  <span className="text-xs text-emerald-600 dark:text-emerald-400">{savedMsg}</span>
                )}
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? '已复制' : '复制'}
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  保存到资产库
                </button>
                <button
                  type="button"
                  onClick={() => onSendToWorkbench(result.candidatePrompt, targetModel)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-violet-600 text-white hover:bg-violet-700 whitespace-nowrap shrink-0"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  送入工作台继续精调
                </button>
              </div>
            </div>
            <div className="p-4">
              <SafeMarkdown content={result.candidatePrompt} />
            </div>
            <div className="px-4 py-2 border-t border-zinc-100 dark:border-zinc-800 text-xs font-mono text-zinc-500">
              {formatUsageLabel(result.usage)}
            </div>
          </div>

          <div className="flex items-start gap-2 text-xs text-zinc-500 dark:text-zinc-400 px-1">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{result.disclaimer}</span>
          </div>
        </div>
      )}
    </div>
  );
}
