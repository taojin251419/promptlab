'use client';

import { useMemo, useState } from 'react';
import { BookmarkPlus, Check, Search, SlidersHorizontal, Wand2, X } from 'lucide-react';
import VariablePanel from '@/components/VariablePanel';
import { CURATED_TEMPLATES, TEMPLATE_CATEGORIES } from '@/lib/templates';
import type { PromptTemplate, ScenarioId, TargetModelId, TemplateCategory } from '@/lib/types';

interface TemplatesViewProps {
  onUseInWorkbench: (prompt: string, scenario: ScenarioId, targetModel: TargetModelId) => void;
  onSaveTemplateToAssets: (template: PromptTemplate) => Promise<void>;
}

export default function TemplatesView({
  onUseInWorkbench,
  onSaveTemplateToAssets,
}: TemplatesViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<'全部' | TemplateCategory>('全部');
  const [query, setQuery] = useState('');
  const [activeTemplate, setActiveTemplate] = useState<PromptTemplate | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CURATED_TEMPLATES.filter((tpl) => {
      if (selectedCategory !== '全部' && tpl.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.tags.some((t) => t.toLowerCase().includes(q)) ||
        tpl.content.toLowerCase().includes(q)
      );
    });
  }, [selectedCategory, query]);

  const handleSave = async (tpl: PromptTemplate) => {
    await onSaveTemplateToAssets(tpl);
    setSavedIds((prev) => ({ ...prev, [tpl.id]: true }));
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">模板广场</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
            内置 {CURATED_TEMPLATES.length} 套原创质量检查模板，全部支持本地变量实时替换（零 API 消耗）、一键收藏或送入工作台二次优化。
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <label htmlFor="template-search-input" className="sr-only">
            搜索模板
          </label>
          <input
            id="template-search-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索模板名称、标签或用途..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
          />
        </div>
      </div>

      {/* Category filter bar */}
      <div
        role="tablist"
        aria-label="模板分类筛选"
        className="flex items-center gap-1 overflow-x-auto pb-1"
      >
        {(['全部', ...TEMPLATE_CATEGORIES] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            role="tab"
            aria-selected={selectedCategory === cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              selectedCategory === cat
                ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/80'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Active Variable Panel Inspector */}
      {activeTemplate && (
        <section
          aria-label="变量模板填充工作区"
          className="border border-violet-300/80 dark:border-violet-800 rounded-lg bg-white dark:bg-zinc-900 p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-3">
            <div>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                {activeTemplate.name}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                {activeTemplate.category} · 适配 {activeTemplate.targetModel} · 来源：
                {activeTemplate.source}（{activeTemplate.license}）
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTemplate(null)}
              aria-label="关闭变量模板预览"
              className="p-1.5 rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <VariablePanel
            templateName={activeTemplate.name}
            templateDescription={activeTemplate.description}
            content={activeTemplate.content}
            initialDefs={activeTemplate.variables}
            onApplyRendered={(rendered) =>
              onUseInWorkbench(rendered, activeTemplate.scenario, activeTemplate.targetModel)
            }
          />
        </section>
      )}

      {/* Template Grid */}
      {filtered.length === 0 ? (
        <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 p-10 text-center space-y-2">
          <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
            没有找到匹配的模板
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            请尝试清空搜索关键词或切换到「全部」分类。
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSelectedCategory('全部');
            }}
            className="mt-2 px-3 py-1.5 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            重置筛选条件
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((tpl) => {
            const isSaved = Boolean(savedIds[tpl.id]);
            return (
              <article
                key={tpl.id}
                className="border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900/70 p-4 flex flex-col justify-between gap-4 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
              >
                <div className="space-y-2">
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">
                    <span>{tpl.category}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono">{tpl.variables.length} 个变量</span>
                    <span aria-hidden="true"> · </span>
                    <span>{tpl.license}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                    {tpl.name}
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {tpl.description}
                  </p>
                  <div className="text-[11px] text-zinc-400 dark:text-zinc-500 pt-1">
                    {tpl.tags.join(' / ')}
                  </div>
                </div>

                <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTemplate(tpl)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline whitespace-nowrap shrink-0"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    填充变量使用
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSave(tpl)}
                      aria-label={`收藏模板 ${tpl.name}`}
                      className="inline-flex items-center gap-1 text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 whitespace-nowrap shrink-0"
                    >
                      {isSaved ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <BookmarkPlus className="w-3.5 h-3.5" />
                      )}
                      {isSaved ? '已收藏' : '收藏'}
                    </button>
                    <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">
                      ·
                    </span>
                    <button
                      type="button"
                      onClick={() => onUseInWorkbench(tpl.content, tpl.scenario, tpl.targetModel)}
                      aria-label={`在工作台打开 ${tpl.name}`}
                      className="inline-flex items-center gap-1 text-xs text-zinc-700 dark:text-zinc-300 hover:text-violet-600 dark:hover:text-violet-400 whitespace-nowrap shrink-0"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      去优化
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
