'use client';

import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileDiff,
  History,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import DiffViewer from '@/components/DiffViewer';
import VariablePanel from '@/components/VariablePanel';
import {
  appendAssetVersion,
  createNewAsset,
  formatAssetAsMarkdown,
  formatAssetAsTxt,
  parseImportedAssetsJson,
  restoreAssetVersion,
  serializeAssetsToJson,
} from '@/lib/storage';
import type { PromptAsset, ScenarioId, TargetModelId } from '@/lib/types';

interface AssetsViewProps {
  assets: PromptAsset[];
  onSaveAsset: (asset: PromptAsset) => Promise<void>;
  onDeleteAsset: (id: string) => Promise<void>;
  onImportAssets: (assets: PromptAsset[]) => Promise<void>;
  onSendToWorkbench: (prompt: string, scenario: ScenarioId, targetModel: TargetModelId) => void;
}

export default function AssetsView({
  assets,
  onSaveAsset,
  onDeleteAsset,
  onImportAssets,
  onSendToWorkbench,
}: AssetsViewProps) {
  const [query, setQuery] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(assets[0]?.id ?? null);

  // Edit state for selected asset
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editContent, setEditContent] = useState('');
  const [versionNote, setVersionNote] = useState('');
  const [activeTab, setActiveTab] = useState<'edit' | 'versions' | 'variables'>('edit');
  const [compareVersionId, setCompareVersionId] = useState<string | null>(null);

  const [notice, setNotice] = useState('');
  const [importError, setImportError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assets.filter((a) => {
      if (onlyFavorites && !a.favorite) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.tags.some((t) => t.toLowerCase().includes(q)) ||
        a.currentContent.toLowerCase().includes(q)
      );
    });
  }, [assets, onlyFavorites, query]);

  const selectedAsset = useMemo(
    () => assets.find((a) => a.id === selectedId) ?? filtered[0] ?? null,
    [assets, filtered, selectedId]
  );

  const loadEditorFromAsset = (asset: PromptAsset) => {
    setSelectedId(asset.id);
    setEditTitle(asset.title);
    setEditCategory(asset.category);
    setEditTags(asset.tags.join(', '));
    setEditContent(asset.currentContent);
    setVersionNote('');
    setCompareVersionId(asset.versions[1]?.id ?? null);
  };

  // Keep editor synced when first asset is selected or created
  const activeTitle = selectedAsset && selectedId === selectedAsset.id ? editTitle : selectedAsset?.title ?? '';
  const activeCategory =
    selectedAsset && selectedId === selectedAsset.id ? editCategory : selectedAsset?.category ?? '';
  const activeTags =
    selectedAsset && selectedId === selectedAsset.id
      ? editTags
      : selectedAsset?.tags.join(', ') ?? '';
  const activeContent =
    selectedAsset && selectedId === selectedAsset.id
      ? editContent
      : selectedAsset?.currentContent ?? '';

  const showTempNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 2600);
  };

  const handleCreateBlank = async () => {
    const created = createNewAsset({
      title: '新建提示词资产',
      category: '个人模板',
      tags: ['自定义'],
      scenario: 'software-dev',
      targetModel: 'deepseek',
      content: '请围绕主题 {{topic}}，面向 {{audience}} 输出结构化内容。\n\n要求：\n1. 结论先行\n2. 仅依据事实，不得编造数据',
      note: '新建初始版本',
    });
    await onSaveAsset(created);
    loadEditorFromAsset(created);
    setActiveTab('edit');
    showTempNotice('已创建新提示词资产并保存在浏览器本地');
  };

  const handleSaveNewVersion = async () => {
    if (!selectedAsset) return;
    const contentToSave = selectedId === selectedAsset.id ? editContent : selectedAsset.currentContent;
    if (!contentToSave.trim()) return;

    const tagsArr = (selectedId === selectedAsset.id ? editTags : selectedAsset.tags.join(', '))
      .split(/[,，]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const updatedBase: PromptAsset = {
      ...selectedAsset,
      title: (selectedId === selectedAsset.id ? editTitle : selectedAsset.title).trim() || '未命名提示词',
      category: (selectedId === selectedAsset.id ? editCategory : selectedAsset.category).trim() || '通用',
      tags: tagsArr,
    };

    const nextAsset =
      contentToSave !== selectedAsset.currentContent
        ? appendAssetVersion(updatedBase, contentToSave, versionNote || '编辑更新')
        : updatedBase;

    await onSaveAsset(nextAsset);
    loadEditorFromAsset(nextAsset);
    showTempNotice(
      contentToSave !== selectedAsset.currentContent
        ? `已保存新版本 v${nextAsset.versions[0].versionNumber}`
        : '已更新资产元数据'
    );
  };

  const handleToggleFavorite = async (asset: PromptAsset) => {
    await onSaveAsset({ ...asset, favorite: !asset.favorite });
  };

  const handleRestoreVersion = async (versionId: string) => {
    if (!selectedAsset) return;
    const restored = restoreAssetVersion(selectedAsset, versionId);
    await onSaveAsset(restored);
    loadEditorFromAsset(restored);
    showTempNotice(`已恢复历史版本并生成 v${restored.versions[0].versionNumber}`);
  };

  const triggerDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportAllJson = () => {
    triggerDownload(
      `promptlab-assets-${new Date().toISOString().slice(0, 10)}.json`,
      serializeAssetsToJson(assets),
      'application/json;charset=utf-8'
    );
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportedAssetsJson(text);
      if (!parsed.ok) {
        setImportError(parsed.error);
        return;
      }
      await onImportAssets(parsed.assets);
      showTempNotice(`成功导入 ${parsed.assets.length} 条提示词资产`);
    } catch {
      setImportError('读取导入文件失败，请重试。');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCopy = async (asset: PromptAsset) => {
    await navigator.clipboard.writeText(asset.currentContent);
    setCopiedId(asset.id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const compareVersion = selectedAsset?.versions.find((v) => v.id === compareVersionId);

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">我的提示词资产库</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
            默认仅保存在当前浏览器本地（IndexedDB），不会未经授权同步至第三方云端。支持版本回滚、变量替换与多格式备份。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
            aria-label="导入 JSON 资产文件"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            导入 JSON
          </button>
          <button
            type="button"
            disabled={assets.length === 0}
            onClick={handleExportAllJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            导出全部 JSON
          </button>
          <button
            type="button"
            onClick={handleCreateBlank}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-violet-600 text-white hover:bg-violet-700 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            新建资产
          </button>
        </div>
      </div>

      {notice && (
        <div className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 px-3 py-2 rounded-md">
          {notice}
        </div>
      )}

      {importError && (
        <div
          role="alert"
          className="flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 px-3 py-2 rounded-md"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{importError}</span>
        </div>
      )}

      {assets.length === 0 ? (
        <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 p-12 text-center space-y-3">
          <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
            本地资产库暂无保存的提示词
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
            你可以在「智能优化」保存优化结果、从「模板广场」收藏模板，或直接新建一条可版本化管理的提示词资产。
          </p>
          <button
            type="button"
            onClick={handleCreateBlank}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90"
          >
            <Plus className="w-3.5 h-3.5" />
            创建第一条提示词资产
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left sidebar list */}
          <div className="lg:col-span-4 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <label htmlFor="assets-search" className="sr-only">
                  搜索本地资产
                </label>
                <input
                  id="assets-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索标题、分类或标签..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                />
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-500 font-mono tabular-nums">共 {filtered.length} 条</span>
                <button
                  type="button"
                  onClick={() => setOnlyFavorites((v) => !v)}
                  className={`inline-flex items-center gap-1 ${
                    onlyFavorites
                      ? 'text-violet-600 dark:text-violet-400 font-medium'
                      : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${onlyFavorites ? 'fill-current' : ''}`} />
                  仅看星标
                </button>
              </div>
            </div>

            <div className="divide-y divide-zinc-100 dark:divide-zinc-800 max-h-[540px] overflow-auto">
              {filtered.map((item) => {
                const isSelected = selectedAsset?.id === item.id;
                return (
                  <div
                    key={item.id}
                    className={`p-3 transition-colors ${
                      isSelected
                        ? 'bg-violet-50/60 dark:bg-violet-950/25'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => loadEditorFromAsset(item)}
                        className="text-left flex-1 min-w-0"
                      >
                        <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                          {item.category} · v{item.versions[0]?.versionNumber ?? 1} ·{' '}
                          {new Date(item.updatedAt).toLocaleDateString('zh-CN')}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleFavorite(item)}
                        aria-label={item.favorite ? `取消星标 ${item.title}` : `星标收藏 ${item.title}`}
                        className="p-1 text-zinc-400 hover:text-amber-500"
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${
                            item.favorite ? 'fill-amber-400 text-amber-400' : ''
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right detail & version editor */}
          {selectedAsset && (
            <div className="lg:col-span-8 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                <div role="tablist" aria-label="资产视图" className="flex items-center gap-1">
                  {(
                    [
                      { id: 'edit', label: '编辑与正文' },
                      { id: 'versions', label: `版本历史 (${selectedAsset.versions.length})` },
                      { id: 'variables', label: '变量测试' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === t.id}
                      onClick={() => setActiveTab(t.id)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        activeTab === t.id
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                          : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCopy(selectedAsset)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
                  >
                    {copiedId === selectedAsset.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedId === selectedAsset.id ? '已复制' : '复制'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownload(
                        `${selectedAsset.title}.md`,
                        formatAssetAsMarkdown(selectedAsset),
                        'text/markdown;charset=utf-8'
                      )
                    }
                    className="px-2.5 py-1 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
                  >
                    导出 MD
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownload(
                        `${selectedAsset.title}.txt`,
                        formatAssetAsTxt(selectedAsset),
                        'text/plain;charset=utf-8'
                      )
                    }
                    className="px-2.5 py-1 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
                  >
                    导出 TXT
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSendToWorkbench(
                        selectedAsset.currentContent,
                        selectedAsset.scenario,
                        selectedAsset.targetModel
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md bg-violet-600 text-white hover:bg-violet-700 whitespace-nowrap shrink-0"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    去优化
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await onDeleteAsset(selectedAsset.id);
                      setSelectedId(null);
                    }}
                    aria-label={`删除资产 ${selectedAsset.title}`}
                    className="p-1.5 text-zinc-400 hover:text-rose-600 rounded-md"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="p-4 space-y-4">
                {activeTab === 'edit' && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label
                          htmlFor="asset-title-input"
                          className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                        >
                          资产名称
                        </label>
                        <input
                          id="asset-title-input"
                          type="text"
                          value={activeTitle}
                          onChange={(e) => {
                            if (selectedId !== selectedAsset.id) loadEditorFromAsset(selectedAsset);
                            setEditTitle(e.target.value);
                          }}
                          className="w-full px-2.5 py-1.5 text-sm rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="asset-cat-input"
                          className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                        >
                          分类
                        </label>
                        <input
                          id="asset-cat-input"
                          type="text"
                          value={activeCategory}
                          onChange={(e) => {
                            if (selectedId !== selectedAsset.id) loadEditorFromAsset(selectedAsset);
                            setEditCategory(e.target.value);
                          }}
                          className="w-full px-2.5 py-1.5 text-sm rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="asset-tags-input"
                          className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                        >
                          标签（逗号分隔）
                        </label>
                        <input
                          id="asset-tags-input"
                          type="text"
                          value={activeTags}
                          onChange={(e) => {
                            if (selectedId !== selectedAsset.id) loadEditorFromAsset(selectedAsset);
                            setEditTags(e.target.value);
                          }}
                          className="w-full px-2.5 py-1.5 text-sm rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="asset-content-input"
                        className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                      >
                        提示词正文（修改正文并保存会自动生成新版本快照）
                      </label>
                      <textarea
                        id="asset-content-input"
                        rows={10}
                        value={activeContent}
                        onChange={(e) => {
                          if (selectedId !== selectedAsset.id) loadEditorFromAsset(selectedAsset);
                          setEditContent(e.target.value);
                        }}
                        className="w-full p-3 text-sm font-mono leading-relaxed rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                      />
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                      <label htmlFor="asset-ver-note" className="sr-only">
                        版本变更备注
                      </label>
                      <input
                        id="asset-ver-note"
                        type="text"
                        value={versionNote}
                        onChange={(e) => setVersionNote(e.target.value)}
                        placeholder="本次修改备注（例如：补充反幻觉约束）"
                        className="flex-1 px-3 py-2 text-xs rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                      />
                      <button
                        type="button"
                        onClick={handleSaveNewVersion}
                        className="px-4 py-2 text-xs font-medium rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 whitespace-nowrap shrink-0"
                      >
                        保存修改 / 生成新版本
                      </button>
                    </div>
                  </>
                )}

                {activeTab === 'versions' && (
                  <div className="space-y-4">
                    <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-md">
                      {selectedAsset.versions.map((ver, index) => (
                        <div
                          key={ver.id}
                          className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                              v{ver.versionNumber}
                            </span>
                            {index === 0 && (
                              <span className="ml-2 text-violet-600 dark:text-violet-400">
                                当前最新
                              </span>
                            )}
                            <span className="mx-2 text-zinc-300 dark:text-zinc-700">·</span>
                            <span className="text-zinc-700 dark:text-zinc-300">{ver.note}</span>
                            <div className="text-[11px] text-zinc-400 mt-0.5 font-mono tabular-nums">
                              {new Date(ver.createdAt).toLocaleString('zh-CN')}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {index > 0 && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setCompareVersionId(ver.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                >
                                  <FileDiff className="w-3.5 h-3.5" />
                                  与当前对比
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRestoreVersion(ver.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-violet-600 text-white hover:bg-violet-700"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  恢复此版本
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {compareVersion ? (
                      <DiffViewer
                        beforeLabel={`历史版本 v${compareVersion.versionNumber}`}
                        afterLabel={`当前版本 v${selectedAsset.versions[0].versionNumber}`}
                        beforeText={compareVersion.content}
                        afterText={selectedAsset.currentContent}
                      />
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-zinc-500">
                        <History className="w-4 h-4" />
                        <span>编辑正文并保存新版本后，可在此对比任意历史版本并一键回滚。</span>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'variables' && (
                  <VariablePanel
                    templateName={selectedAsset.title}
                    templateDescription={selectedAsset.description}
                    content={selectedAsset.currentContent}
                    initialDefs={selectedAsset.variables}
                    onApplyRendered={(rendered) =>
                      onSendToWorkbench(rendered, selectedAsset.scenario, selectedAsset.targetModel)
                    }
                  />
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
