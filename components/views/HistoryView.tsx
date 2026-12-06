'use client';

import { useMemo, useState } from 'react';
import { Clock, Search, Trash2, Wand2 } from 'lucide-react';
import type { HistoryRecord, ScenarioId, TargetModelId } from '@/lib/types';

interface HistoryViewProps {
  records: HistoryRecord[];
  onDeleteRecord: (id: string) => Promise<void>;
  onRestoreToWorkbench: (prompt: string, scenario?: ScenarioId, targetModel?: TargetModelId) => void;
}

const TYPE_LABELS: Record<HistoryRecord['type'], string> = {
  optimize: '智能优化',
  diagnose: '提示词诊断',
  'ab-test': 'A/B 实验',
  reverse: '反向工程',
};

export default function HistoryView({
  records,
  onDeleteRecord,
  onRestoreToWorkbench,
}: HistoryViewProps) {
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return records;
    return records.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.fullInput.toLowerCase().includes(q) ||
        r.fullOutput.toLowerCase().includes(q)
    );
  }, [records, query]);

  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">本地历史记录</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
            自动保存在当前浏览器本地，支持随时回溯输入与生成结果。
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <label htmlFor="history-search" className="sr-only">
            搜索历史记录
          </label>
          <input
            id="history-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索历史任务或结果..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 p-12 text-center space-y-2 text-zinc-500 dark:text-zinc-400">
          <Clock className="w-7 h-7 mx-auto text-zinc-300 dark:text-zinc-700" />
          <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">暂无历史记录</p>
          <p className="text-xs">完成智能优化或 A/B 对照实验后，记录将自动保存于此。</p>
        </div>
      ) : (
        <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 divide-y divide-zinc-100 dark:divide-zinc-800">
          {filtered.map((rec) => {
            const isExpanded = expandedId === rec.id;
            return (
              <div key={rec.id} className="p-4 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : rec.id)}
                    className="text-left flex-1 min-w-0"
                  >
                    <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {rec.title}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono tabular-nums">
                      {TYPE_LABELS[rec.type]} · {new Date(rec.createdAt).toLocaleString('zh-CN')}
                      {rec.mode ? ` · ${rec.mode}` : ''}
                    </div>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onRestoreToWorkbench(rec.fullOutput || rec.fullInput, rec.scenario, rec.targetModel)
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      载入工作台
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRecord(rec.id)}
                      aria-label={`删除历史记录 ${rec.title}`}
                      className="p-1.5 text-zinc-400 hover:text-rose-600 rounded-md"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                    <div className="space-y-1">
                      <div className="text-[11px] font-medium text-zinc-500">原始输入</div>
                      <pre className="p-2.5 text-xs font-mono whitespace-pre-wrap break-words rounded bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 max-h-60 overflow-auto">
                        {rec.fullInput}
                      </pre>
                    </div>
                    <div className="space-y-1">
                      <div className="text-[11px] font-medium text-zinc-500">生成结果</div>
                      <pre className="p-2.5 text-xs font-mono whitespace-pre-wrap break-words rounded bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 max-h-60 overflow-auto">
                        {rec.fullOutput}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
