'use client';

import { useMemo, useState } from 'react';
import { Check, Copy, Download, RotateCcw } from 'lucide-react';
import type { VariableDef } from '@/lib/types';
import { exportTemplateAsJson, substituteVariables, syncVariableDefs } from '@/lib/variables';

interface VariablePanelProps {
  templateName?: string;
  templateDescription?: string;
  content: string;
  initialDefs?: VariableDef[];
  onApplyRendered?: (renderedPrompt: string) => void;
}

export default function VariablePanel({
  templateName = '自定义变量模板',
  templateDescription = '',
  content,
  initialDefs = [],
  onApplyRendered,
}: VariablePanelProps) {
  const defs = useMemo(() => syncVariableDefs(content, initialDefs), [content, initialDefs]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);

  const result = useMemo(
    () => substituteVariables(content, defs, values),
    [content, defs, values]
  );

  if (defs.length === 0) {
    return (
      <div className="p-4 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-zinc-50/70 dark:bg-zinc-900/40 text-sm text-zinc-600 dark:text-zinc-400">
        当前提示词未检测到 <code className="font-mono">{'{{variable}}'}</code> 格式变量。在提示词中加入例如{' '}
        <code className="font-mono">{'{{topic}}'}</code>、<code className="font-mono">{'{{audience}}'}</code>{' '}
        即可启用本地零成本变量表单替换。
      </div>
    );
  }

  const handleCopy = async () => {
    if (result.missingRequired.length > 0) return;
    await navigator.clipboard.writeText(result.rendered);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleExport = () => {
    const json = exportTemplateAsJson({
      name: templateName,
      description: templateDescription,
      content,
      variables: defs,
    });
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${templateName.replace(/[^\w\u4e00-\u9fa5-]+/g, '_')}.promptlab.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-zinc-500 dark:text-zinc-400">
          已自动识别 {defs.length} 个变量 · 纯浏览器本地即时替换（不消耗 API 额度）
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setValues({})}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            重置变量
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            导出模板 JSON
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {defs.map((def) => {
          const isMissing = result.missingRequired.includes(def.name);
          const inputId = `var-input-${def.name}`;
          return (
            <div key={def.name} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor={inputId}
                  className="text-xs font-medium text-zinc-800 dark:text-zinc-200"
                >
                  {def.label}{' '}
                  <span className="font-mono text-zinc-400 dark:text-zinc-500">
                    {`{{${def.name}}}`}
                  </span>
                </label>
                <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                  {def.required ? '必填' : '可选'}
                </span>
              </div>
              <input
                id={inputId}
                type="text"
                value={values[def.name] ?? ''}
                onChange={(e) =>
                  setValues((prev) => ({
                    ...prev,
                    [def.name]: e.target.value,
                  }))
                }
                placeholder={def.defaultValue ? `默认：${def.defaultValue}` : def.description}
                className={`w-full px-3 py-2 text-sm rounded-md border bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-violet-500/40 ${
                  isMissing
                    ? 'border-amber-400 dark:border-amber-600'
                    : 'border-zinc-200 dark:border-zinc-800'
                }`}
              />
              {def.description && (
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{def.description}</p>
              )}
            </div>
          );
        })}
      </div>

      {result.missingRequired.length > 0 && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          以下必填变量尚未填写（且无默认值）：{result.missingRequired.join('、')}
        </p>
      )}

      <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden bg-zinc-50/70 dark:bg-zinc-950/70">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
            实时替换预览
          </span>
          <div className="flex items-center gap-2">
            {onApplyRendered && (
              <button
                type="button"
                disabled={result.missingRequired.length > 0}
                onClick={() => onApplyRendered(result.rendered)}
                className="px-2.5 py-1 text-xs font-medium rounded-md bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
              >
                填入工作台继续优化
              </button>
            )}
            <button
              type="button"
              disabled={result.missingRequired.length > 0}
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? '已复制' : '复制完整提示词'}
            </button>
          </div>
        </div>
        <pre className="p-3.5 text-xs sm:text-sm font-mono whitespace-pre-wrap break-words text-zinc-800 dark:text-zinc-200 max-h-72 overflow-auto">
          {result.rendered}
        </pre>
      </div>
    </div>
  );
}
