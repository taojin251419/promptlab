'use client';

import { useMemo } from 'react';
import { computeLineDiff } from '@/lib/diff';

interface DiffViewerProps {
  beforeLabel?: string;
  afterLabel?: string;
  beforeText: string;
  afterText: string;
}

export default function DiffViewer({
  beforeLabel = '变更前',
  afterLabel = '变更后',
  beforeText,
  afterText,
}: DiffViewerProps) {
  const diff = useMemo(() => computeLineDiff(beforeText, afterText), [beforeText, afterText]);

  return (
    <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden bg-white dark:bg-zinc-900">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/80 text-xs text-zinc-600 dark:text-zinc-400">
        <span>
          {beforeLabel} → {afterLabel}
        </span>
        <div className="flex items-center gap-3 font-mono tabular-nums">
          <span className="text-emerald-600 dark:text-emerald-400">+{diff.addedCount} 行</span>
          <span className="text-rose-600 dark:text-rose-400">-{diff.removedCount} 行</span>
          <span className="text-zinc-500">{diff.unchangedCount} 行未变</span>
        </div>
      </div>

      <div className="max-h-96 overflow-auto font-mono text-xs leading-relaxed">
        {diff.lines.map((line, index) => {
          const rowClass =
            line.type === 'added'
              ? 'bg-emerald-50/80 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200'
              : line.type === 'removed'
                ? 'bg-rose-50/80 dark:bg-rose-950/35 text-rose-900 dark:text-rose-200'
                : 'text-zinc-700 dark:text-zinc-300';
          const prefix = line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' ';

          return (
            <div
              key={`${index}-${line.type}`}
              className={`grid grid-cols-[40px_40px_20px_1fr] px-2 py-0.5 border-b border-zinc-100/60 dark:border-zinc-800/40 ${rowClass}`}
            >
              <span className="text-zinc-400 dark:text-zinc-600 select-none text-right pr-2 tabular-nums">
                {line.oldLineNumber ?? ''}
              </span>
              <span className="text-zinc-400 dark:text-zinc-600 select-none text-right pr-2 tabular-nums">
                {line.newLineNumber ?? ''}
              </span>
              <span className="select-none font-semibold text-center">{prefix}</span>
              <span className="whitespace-pre-wrap break-words">{line.text || ' '}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
