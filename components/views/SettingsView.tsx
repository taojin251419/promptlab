'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  Database,
  LogOut,
  Moon,
  Shield,
  Sun,
  Trash2,
} from 'lucide-react';
import BetaAccessGate from '@/components/BetaAccessGate';
import { DEEPSEEK_PRICING_TABLE } from '@/lib/pricing';
import type { ServerAuthStatus } from '@/lib/types';

interface SettingsViewProps {
  theme: 'light' | 'dark';
  onToggleTheme: (theme: 'light' | 'dark') => void;
  authStatus: ServerAuthStatus | null;
  onAuthenticated: (token: string) => void;
  onLogout: () => void;
  assetCount: number;
  historyCount: number;
  onClearLocalData: () => Promise<void>;
}

export default function SettingsView({
  theme,
  onToggleTheme,
  authStatus,
  onAuthenticated,
  onLogout,
  assetCount,
  historyCount,
  onClearLocalData,
}: SettingsViewProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearedMsg, setClearedMsg] = useState('');

  const handleClear = async () => {
    await onClearLocalData();
    setConfirmClear(false);
    setClearedMsg('已清空当前浏览器本地保存的全部资产与历史记录。');
    setTimeout(() => setClearedMsg(''), 3000);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-10">
      <div>
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">系统设置与安全边界</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
          管理界面主题、内测访问会话、查看服务端只读配额与价格估算基准，以及管理浏览器本地数据。
        </p>
      </div>

      {/* Beta Access Section */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          MVP 内测访问控制
        </h2>
        {authStatus?.authenticated ? (
          <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm">
              <Shield className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div>
                <div className="font-medium text-zinc-900 dark:text-zinc-100">
                  当前会话已通过服务端内测口令验证
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Bearer 会话令牌仅保存在页面内存，不写入 localStorage；刷新或退出后需重新验证。
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              锁定当前会话
            </button>
          </div>
        ) : (
          <BetaAccessGate status={authStatus} onAuthenticated={onAuthenticated} />
        )}
      </section>

      {/* Theme preference */}
      <section className="border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">外观主题</h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            支持浅色与深色高对比专业编辑模式。
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => onToggleTheme('light')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              theme === 'light'
                ? 'bg-white text-zinc-950 shadow-xs'
                : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            浅色主题
          </button>
          <button
            type="button"
            onClick={() => onToggleTheme('dark')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              theme === 'dark'
                ? 'bg-zinc-800 text-zinc-50 shadow-xs'
                : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            深色主题
          </button>
        </div>
      </section>

      {/* Server Read-only Config & Quota */}
      <section className="border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 p-4 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            服务端 DeepSeek 配置与安全配额（只读）
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            API Key、Base URL 与输出上限仅允许服务端环境变量控制，前端无法覆盖或读取密钥。
          </p>
        </div>

        {authStatus && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-1 text-xs">
            <div className="space-y-1">
              <div className="text-zinc-500">DeepSeek API 密钥状态</div>
              <div className="font-medium text-zinc-900 dark:text-zinc-100">
                {authStatus.deepseekConfigured ? '已在服务端 Secrets 配置' : '未配置（请配置 DEEPSEEK_API_KEY）'}
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-zinc-500">默认推理模型 / 专家审校模型</div>
              <div className="font-mono text-zinc-900 dark:text-zinc-100">
                {authStatus.configuredModel} / {authStatus.configuredReasonerModel}
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-zinc-500">单次输入 / 输出上限</div>
              <div className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                {authStatus.limits.maxInputLength.toLocaleString()} 字符 /{' '}
                {authStatus.limits.maxOutputTokens.toLocaleString()} tokens
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-zinc-500">今日客户端请求用量</div>
              <div className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                {authStatus.quota.clientRequestsUsed} / {authStatus.limits.dailyRequestLimit} 次
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-zinc-500">今日客户端 Token 用量</div>
              <div className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                {authStatus.quota.clientTokensUsed.toLocaleString()} /{' '}
                {authStatus.limits.dailyTokenLimit.toLocaleString()}
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-zinc-500">今日全站总消耗保护</div>
              <div className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                {authStatus.quota.siteTokensUsed.toLocaleString()} /{' '}
                {authStatus.limits.siteDailyTokenLimit.toLocaleString()}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Updatable Pricing Reference */}
      <section className="border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 overflow-hidden">
        <div className="p-4 border-b border-zinc-200 dark:border-zinc-800">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            DeepSeek API 成本估算参考表
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            用于前端费用估算，可在服务端源码 <code className="font-mono">lib/pricing.ts</code> 中随时更新；实际计费以 DeepSeek 官方账单为准。
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-50 dark:bg-zinc-950/60 text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th className="px-4 py-2.5 font-medium">模型系列</th>
                <th className="px-4 py-2.5 font-medium text-right">输入 (¥ / 百万 Token)</th>
                <th className="px-4 py-2.5 font-medium text-right">输出 (¥ / 百万 Token)</th>
                <th className="px-4 py-2.5 font-medium text-right">价格参考周期</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {DEEPSEEK_PRICING_TABLE.map((row) => (
                <tr key={row.modelPattern}>
                  <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                    {row.displayName}{' '}
                    <span className="font-mono text-zinc-400">({row.modelPattern})</span>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                    ¥{row.inputPerMillionCNY.toFixed(2)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                    ¥{row.outputPerMillionCNY.toFixed(2)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-zinc-500">
                    {row.updatedAt}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Local Data Management */}
      <section className="border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <Database className="w-4 h-4 text-zinc-500" />
              浏览器本地存储管理
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              当前设备已保存 {assetCount} 条资产、{historyCount} 条历史记录。注意：本地存储不提供跨设备云同步，清理浏览器缓存前请先在「我的资产」导出 JSON 备份。
            </p>
          </div>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-rose-200 dark:border-rose-900/70 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              清空本地数据
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClear}
                className="px-3 py-1.5 text-xs font-medium rounded-md bg-rose-600 text-white hover:bg-rose-700 whitespace-nowrap"
              >
                确认永久清空
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-3 py-1.5 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300"
              >
                取消
              </button>
            </div>
          )}
        </div>
        {clearedMsg && (
          <p className="text-xs text-emerald-700 dark:text-emerald-400">{clearedMsg}</p>
        )}
      </section>

      {/* Honest MVP Commercialization Boundary */}
      <section className="border border-amber-200/80 dark:border-amber-900/50 rounded-lg bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-2 text-xs text-zinc-700 dark:text-zinc-300">
        <div className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-300">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          当前阶段说明：MVP 内测版本（尚未具备公开商业售卖条件）
        </div>
        <p className="leading-relaxed">
          当前配额控制基于单实例内存计数，用户资产保存在浏览器本地（已通过 <code className="font-mono">IPromptStorage</code> 预留未来数据库抽象层）。正式对外开放商业化运营及与 HumanText 统一会员体系打通前，必须完成 P2 阶段：持久化账号认证、服务端用户级数据库配额、跨实例 Redis/数据库全站总预算控制、真实支付订单校验与隐私合规机制。
        </p>
      </section>
    </div>
  );
}
