'use client';

import { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bookmark,
  Clock,
  FlaskConical,
  Gauge,
  Home,
  Layers,
  Menu,
  Moon,
  Settings,
  Sun,
  Undo2,
  Wand2,
  X,
} from 'lucide-react';
import ABLabView, { type ABLabSeed } from '@/components/views/ABLabView';
import AssetsView from '@/components/views/AssetsView';
import DiagnosisView, { type DiagnosisSeed } from '@/components/views/DiagnosisView';
import HistoryView from '@/components/views/HistoryView';
import HomeView from '@/components/views/HomeView';
import ReverseView from '@/components/views/ReverseView';
import SettingsView from '@/components/views/SettingsView';
import TemplatesView from '@/components/views/TemplatesView';
import WorkbenchView, { type WorkbenchSeed } from '@/components/views/WorkbenchView';
import { createNewAsset, defaultBrowserStorage } from '@/lib/storage';
import { CURATED_TEMPLATES } from '@/lib/templates';
import type {
  HistoryRecord,
  NavSection,
  OptimizeMode,
  PromptAsset,
  PromptTemplate,
  ScenarioId,
  ServerAuthStatus,
  TargetModelId,
} from '@/lib/types';

interface NavItem {
  id: NavSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'core' | 'library' | 'system';
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: '首页', shortLabel: '首页', icon: Home, group: 'core' },
  { id: 'workbench', label: '智能优化', shortLabel: '优化', icon: Wand2, group: 'core' },
  { id: 'ab-lab', label: 'A/B 实验室', shortLabel: 'A/B', icon: FlaskConical, group: 'core' },
  { id: 'diagnosis', label: '提示词诊断', shortLabel: '诊断', icon: Gauge, group: 'core' },
  { id: 'reverse', label: '反向工程', shortLabel: '反向', icon: Undo2, group: 'core' },
  { id: 'templates', label: '模板广场', shortLabel: '模板', icon: Layers, group: 'library' },
  { id: 'assets', label: '我的资产', shortLabel: '资产', icon: Bookmark, group: 'library' },
  { id: 'history', label: '历史记录', shortLabel: '历史', icon: Clock, group: 'library' },
  { id: 'settings', label: '设置', shortLabel: '设置', icon: Settings, group: 'system' },
];

const MOBILE_PRIMARY_TABS: NavSection[] = ['workbench', 'ab-lab', 'templates', 'assets'];

export default function PromptLabShell() {
  const [section, setSection] = useState<NavSection>('home');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Server auth token stored strictly in React memory (never localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<ServerAuthStatus | null>(null);

  // Local browser persisted data
  const [assets, setAssets] = useState<PromptAsset[]>([]);
  const [history, setHistory] = useState<HistoryRecord[]>([]);

  // Cross-view handoff seeds
  const [workbenchSeed, setWorkbenchSeed] = useState<WorkbenchSeed | null>(null);
  const [abSeed, setAbSeed] = useState<ABLabSeed | null>(null);
  const [diagSeed, setDiagSeed] = useState<DiagnosisSeed | null>(null);

  const applyTheme = useCallback((next: 'light' | 'dark') => {
    setTheme(next);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', next === 'dark');
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem('promptlab_theme', next);
    }
  }, []);

  // Init theme, local IndexedDB data, and initial server status asynchronously
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (typeof window !== 'undefined') {
        const saved = window.localStorage.getItem('promptlab_theme');
        const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
        const initialTheme: 'light' | 'dark' =
          saved === 'dark' || saved === 'light' ? saved : prefersDark ? 'dark' : 'light';
        document.documentElement.classList.toggle('dark', initialTheme === 'dark');
        if (!cancelled) {
          setTheme(initialTheme);
        }
      }

      const [loadedAssets, loadedHistory] = await Promise.all([
        defaultBrowserStorage.listAssets(),
        defaultBrowserStorage.listHistory(),
      ]);
      if (!cancelled) {
        setAssets(loadedAssets);
        setHistory(loadedHistory);
      }

      try {
        const res = await fetch('/api/auth/status', { cache: 'no-store' });
        if (res.ok && !cancelled) {
          const data = (await res.json()) as ServerAuthStatus;
          setAuthStatus(data);
        }
      } catch {
        // Non-fatal offline check
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const refreshServerStatus = useCallback(
    async (tokenOverride?: string | null) => {
      const activeToken = tokenOverride !== undefined ? tokenOverride : authToken;
      try {
        const headers: HeadersInit = {};
        if (activeToken) {
          headers.Authorization = `Bearer ${activeToken}`;
        }
        const res = await fetch('/api/auth/status', { headers, cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as ServerAuthStatus;
          setAuthStatus(data);
        }
      } catch {
        // Non-fatal offline check
      }
    },
    [authToken]
  );

  const handleAuthenticated = (token: string) => {
    setAuthToken(token);
    setAuthStatus((prev) =>
      prev
        ? {
            ...prev,
            authenticated: true,
            needsFirstRunSetup: false,
            betaAccessClaimed: prev.betaAccessConfigured ? prev.betaAccessClaimed : true,
          }
        : prev
    );
    refreshServerStatus(token);
  };

  const handleLogout = () => {
    setAuthToken(null);
    setAuthStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
    refreshServerStatus(null);
  };

  const handleSaveAsset = async (asset: PromptAsset) => {
    await defaultBrowserStorage.saveAsset(asset);
    const updated = await defaultBrowserStorage.listAssets();
    setAssets(updated);
  };

  const handleDeleteAsset = async (id: string) => {
    await defaultBrowserStorage.deleteAsset(id);
    const updated = await defaultBrowserStorage.listAssets();
    setAssets(updated);
  };

  const handleImportAssets = async (imported: PromptAsset[]) => {
    for (const item of imported) {
      await defaultBrowserStorage.saveAsset(item);
    }
    const updated = await defaultBrowserStorage.listAssets();
    setAssets(updated);
  };

  const handleSaveNewAssetQuick = async (payload: {
    title: string;
    content: string;
    scenario?: ScenarioId;
    targetModel?: TargetModelId;
    note?: string;
    category?: string;
    tags?: string[];
  }) => {
    const created = createNewAsset({
      title: payload.title,
      content: payload.content,
      scenario: payload.scenario ?? 'software-dev',
      targetModel: payload.targetModel ?? 'deepseek',
      category: payload.category ?? '优化沉淀',
      tags: payload.tags ?? [],
      note: payload.note ?? '来自 PromptLab',
    });
    await handleSaveAsset(created);
  };

  const handleSaveTemplateToAssets = async (tpl: PromptTemplate) => {
    const created = createNewAsset({
      title: tpl.name,
      description: tpl.description,
      category: tpl.category,
      tags: tpl.tags,
      scenario: tpl.scenario,
      targetModel: tpl.targetModel,
      content: tpl.content,
      favorite: true,
      note: `收藏自模板广场（${tpl.license}）`,
    });
    await handleSaveAsset(created);
  };

  const handleRecordHistory = async (payload: {
    type: HistoryRecord['type'];
    title: string;
    scenario?: ScenarioId;
    targetModel?: TargetModelId;
    mode?: OptimizeMode;
    fullInput: string;
    fullOutput: string;
  }) => {
    const record: HistoryRecord = {
      id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type: payload.type,
      title: payload.title,
      inputSummary: payload.fullInput.slice(0, 100),
      outputSummary: payload.fullOutput.slice(0, 120),
      scenario: payload.scenario,
      targetModel: payload.targetModel,
      mode: payload.mode,
      fullInput: payload.fullInput,
      fullOutput: payload.fullOutput,
      createdAt: new Date().toISOString(),
    };
    await defaultBrowserStorage.addHistory(record);
    const updated = await defaultBrowserStorage.listHistory();
    setHistory(updated);
  };

  const handleDeleteHistory = async (id: string) => {
    await defaultBrowserStorage.deleteHistory(id);
    const updated = await defaultBrowserStorage.listHistory();
    setHistory(updated);
  };

  const handleClearLocalData = async () => {
    await defaultBrowserStorage.clearAll();
    setAssets([]);
    setHistory([]);
  };

  const navigateTo = (next: NavSection) => {
    setSection(next);
    setMobileMenuOpen(false);
  };

  const currentNav = NAV_ITEMS.find((item) => item.id === section) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen flex bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      {/* Desktop Left Sidebar (240px) */}
      <aside
        aria-label="主导航栏"
        className="hidden md:flex md:flex-col w-60 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 sticky top-0 h-screen"
      >
        <div className="h-14 px-5 flex items-center border-b border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-50 whitespace-nowrap shrink-0"
          >
            PromptLab
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-6 overflow-y-auto">
          <div className="space-y-0.5">
            <div className="px-2.5 pb-1.5 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
              工作台与实验
            </div>
            {NAV_ITEMS.filter((i) => i.group === 'core').map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-sm rounded-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 font-medium'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-0.5">
            <div className="px-2.5 pb-1.5 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
              模板与资产
            </div>
            {NAV_ITEMS.filter((i) => i.group === 'library').map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              const count =
                item.id === 'assets'
                  ? assets.length
                  : item.id === 'history'
                    ? history.length
                    : CURATED_TEMPLATES.length;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 text-sm rounded-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 font-medium'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  <span className="text-xs font-mono tabular-nums opacity-65">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-0.5">
            <div className="px-2.5 pb-1.5 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
              系统
            </div>
            {NAV_ITEMS.filter((i) => i.group === 'system').map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-sm rounded-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 font-medium'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400">
          提示词实验室 · DeepSeek 驱动
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar (Compact 56px, strictly adheres to clean breadcrumb + actions contract) */}
        <header className="h-14 px-4 sm:px-6 border-b border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-xs sticky top-0 z-20 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="md:hidden text-sm font-bold tracking-tight text-zinc-950 dark:text-zinc-50 whitespace-nowrap shrink-0"
            >
              PromptLab
            </button>
            <span className="md:hidden text-zinc-300 dark:text-zinc-700" aria-hidden="true">
              /
            </span>
            <nav aria-label="面包屑导航" className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden md:inline text-zinc-400 dark:text-zinc-500 whitespace-nowrap">
                PromptLab
              </span>
              <span className="hidden md:inline text-zinc-300 dark:text-zinc-700" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                {currentNav.label}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => applyTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={theme === 'dark' ? '切换为浅色主题' : '切换为深色主题'}
              className="p-2 rounded-md text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {section !== 'workbench' && (
              <button
                type="button"
                onClick={() => navigateTo('workbench')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md bg-violet-600 text-white hover:bg-violet-700 transition-colors whitespace-nowrap shrink-0"
              >
                <Wand2 className="w-3.5 h-3.5" />
                新建优化
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? '关闭导航菜单' : '打开全部导航菜单'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden p-2 rounded-md text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Mobile slide-down full nav drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-4 py-3 grid grid-cols-3 gap-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-2 text-xs rounded-md whitespace-nowrap ${
                    active
                      ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 font-medium'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Main View Canvas */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 pt-5 pb-20 md:pb-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={section}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
            >
              {section === 'home' && (
                <HomeView
                  authStatus={authStatus}
                  assetCount={assets.length}
                  historyCount={history.length}
                  templateCount={CURATED_TEMPLATES.length}
                  onNavigate={navigateTo}
                  onQuickStartScenario={(scenarioId, samplePrompt) => {
                    setWorkbenchSeed({ id: Date.now(), scenario: scenarioId, prompt: samplePrompt });
                    navigateTo('workbench');
                  }}
                />
              )}

              {section === 'workbench' && (
                <WorkbenchView
                  key={`wb-${workbenchSeed?.id ?? 0}`}
                  authToken={authToken}
                  authStatus={authStatus}
                  seed={workbenchSeed}
                  onAuthenticated={handleAuthenticated}
                  onRefreshStatus={() => refreshServerStatus()}
                  onSaveToAssets={(payload) => handleSaveNewAssetQuick(payload)}
                  onRecordHistory={(payload) =>
                    handleRecordHistory({ type: 'optimize', ...payload })
                  }
                  onSendToAB={(promptA, promptB) => {
                    setAbSeed({ id: Date.now(), promptA, promptB });
                    navigateTo('ab-lab');
                  }}
                  onSendToDiagnosis={(prompt, comparePrompt) => {
                    setDiagSeed({ id: Date.now(), prompt, comparePrompt });
                    navigateTo('diagnosis');
                  }}
                />
              )}

              {section === 'ab-lab' && (
                <ABLabView
                  key={`ab-${abSeed?.id ?? 0}`}
                  authToken={authToken}
                  authStatus={authStatus}
                  seed={abSeed}
                  onAuthenticated={handleAuthenticated}
                  onRefreshStatus={() => refreshServerStatus()}
                  onRecordHistory={(payload) =>
                    handleRecordHistory({ type: 'ab-test', ...payload })
                  }
                />
              )}

              {section === 'diagnosis' && (
                <DiagnosisView
                  key={`diag-${diagSeed?.id ?? 0}`}
                  authToken={authToken}
                  authStatus={authStatus}
                  seed={diagSeed}
                  onAuthenticated={handleAuthenticated}
                  onRefreshStatus={() => refreshServerStatus()}
                  onSendToWorkbench={(prompt, scenario, targetModel) => {
                    setWorkbenchSeed({ id: Date.now(), prompt, scenario, targetModel });
                    navigateTo('workbench');
                  }}
                />
              )}

              {section === 'reverse' && (
                <ReverseView
                  authToken={authToken}
                  authStatus={authStatus}
                  onAuthenticated={handleAuthenticated}
                  onRefreshStatus={() => refreshServerStatus()}
                  onSaveToAssets={(payload) =>
                    handleSaveNewAssetQuick({
                      title: payload.title,
                      content: payload.content,
                      targetModel: payload.targetModel,
                      category: '反向工程',
                      note: '反向工程候选提示词',
                    })
                  }
                  onSendToWorkbench={(prompt, targetModel) => {
                    setWorkbenchSeed({ id: Date.now(), prompt, targetModel });
                    navigateTo('workbench');
                  }}
                />
              )}

              {section === 'templates' && (
                <TemplatesView
                  onUseInWorkbench={(prompt, scenario, targetModel) => {
                    setWorkbenchSeed({ id: Date.now(), prompt, scenario, targetModel });
                    navigateTo('workbench');
                  }}
                  onSaveTemplateToAssets={handleSaveTemplateToAssets}
                />
              )}

              {section === 'assets' && (
                <AssetsView
                  assets={assets}
                  onSaveAsset={handleSaveAsset}
                  onDeleteAsset={handleDeleteAsset}
                  onImportAssets={handleImportAssets}
                  onSendToWorkbench={(prompt, scenario, targetModel) => {
                    setWorkbenchSeed({ id: Date.now(), prompt, scenario, targetModel });
                    navigateTo('workbench');
                  }}
                />
              )}

              {section === 'history' && (
                <HistoryView
                  records={history}
                  onDeleteRecord={handleDeleteHistory}
                  onRestoreToWorkbench={(prompt, scenario, targetModel) => {
                    setWorkbenchSeed({ id: Date.now(), prompt, scenario, targetModel });
                    navigateTo('workbench');
                  }}
                />
              )}

              {section === 'settings' && (
                <SettingsView
                  theme={theme}
                  onToggleTheme={applyTheme}
                  authStatus={authStatus}
                  onAuthenticated={handleAuthenticated}
                  onLogout={handleLogout}
                  assetCount={assets.length}
                  historyCount={history.length}
                  onClearLocalData={handleClearLocalData}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Mobile Bottom Navigation Bar (52px height; combined with 56px top bar = 108px <= 13% of 844px viewport) */}
        <nav
          aria-label="移动端底部导航"
          className="md:hidden fixed bottom-0 inset-x-0 h-[52px] border-t border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-xs z-20 grid grid-cols-5"
        >
          {MOBILE_PRIMARY_TABS.map((id) => {
            const item = NAV_ITEMS.find((n) => n.id === id)!;
            const Icon = item.icon;
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => navigateTo(id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors ${
                  active
                    ? 'text-violet-600 dark:text-violet-400 font-medium'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="whitespace-nowrap">{item.shortLabel}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => navigateTo('settings')}
            aria-current={section === 'settings' ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors ${
              section === 'settings'
                ? 'text-violet-600 dark:text-violet-400 font-medium'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span className="whitespace-nowrap">设置</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
