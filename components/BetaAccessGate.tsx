'use client';

import { useState } from 'react';
import { KeyRound, Lock, ShieldCheck, AlertTriangle } from 'lucide-react';
import type { ServerAuthStatus } from '@/lib/types';

interface BetaAccessGateProps {
  status: ServerAuthStatus | null;
  onAuthenticated: (token: string) => void;
  compact?: boolean;
}

export default function BetaAccessGate({
  status,
  onAuthenticated,
  compact = false,
}: BetaAccessGateProps) {
  const [passcode, setPasscode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!status || status.authenticated) {
    return null;
  }

  const isFirstRunSetup = status.needsFirstRunSetup;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (passcode.trim().length < 4) {
      setError('访问口令至少需要 4 位字符。');
      return;
    }

    setLoading(true);
    try {
      const endpoint = isFirstRunSetup ? '/api/auth/setup' : '/api/auth/verify';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setError(data.error || '验证失败，请核对口令。');
        return;
      }
      setPasscode('');
      onAuthenticated(data.token);
    } catch {
      setError('无法连接服务端验证接口，请检查服务状态。');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 ${
        compact ? 'px-4 py-3' : 'p-5'
      }`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {isFirstRunSetup ? (
              <ShieldCheck className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
            ) : (
              <Lock className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
            )}
            <span>
              {isFirstRunSetup
                ? '首次运行：初始化 MVP 内测访问口令'
                : '内测访问验证（MVP 阶段不开放匿名 AI 调用）'}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
            {isFirstRunSetup
              ? '当前未配置 BETA_ACCESS_CODE，请设置一次性预览内测口令（模板广场、变量引擎与本地资产库无需验证即可使用）。'
              : '请输入内测访问口令以解锁服务端 DeepSeek 调用；会话令牌仅保存在内存，不写入本地存储。'}
            {!status.deepseekConfigured && (
              <span className="ml-1.5 inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                <AlertTriangle className="w-3 h-3 inline shrink-0" />
                未配置 DEEPSEEK_API_KEY（不生成模拟结果）
              </span>
            )}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <label htmlFor="beta-passcode-input" className="sr-only">
            内测访问口令
          </label>
          <div className="relative">
            <KeyRound className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="beta-passcode-input"
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder={isFirstRunSetup ? '设置至少 4 位口令' : '输入内测访问口令'}
              autoComplete="off"
              className="w-full sm:w-48 pl-8 pr-3 py-1.5 text-sm rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-white disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            {loading ? '校验中...' : isFirstRunSetup ? '初始化并解锁' : '验证解锁'}
          </button>
        </form>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
}
