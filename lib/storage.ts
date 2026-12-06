import type { HistoryRecord, PromptAsset, PromptVersion } from './types';
import { AssetImportBundleSchema } from './validation';
import { syncVariableDefs } from './variables';

/**
 * Storage abstraction layer.
 * Phase 0/1 uses BrowserPromptStorage (IndexedDB with localStorage fallback).
 * Phase 2 can drop in a CloudPromptStorage implementing this exact interface.
 */
export interface IPromptStorage {
  readonly backendName: string;
  listAssets(): Promise<PromptAsset[]>;
  saveAsset(asset: PromptAsset): Promise<PromptAsset>;
  deleteAsset(id: string): Promise<void>;
  listHistory(): Promise<HistoryRecord[]>;
  addHistory(record: HistoryRecord): Promise<HistoryRecord>;
  deleteHistory(id: string): Promise<void>;
  clearAll(): Promise<void>;
}

const DB_NAME = 'promptlab_local_db';
const DB_VERSION = 1;
const STORE_ASSETS = 'assets';
const STORE_HISTORY = 'history';
const LS_ASSETS_KEY = 'promptlab_assets_v1';
const LS_HISTORY_KEY = 'promptlab_history_v1';

function hasIndexedDB(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ASSETS)) {
        db.createObjectStore(STORE_ASSETS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_HISTORY)) {
        db.createObjectStore(STORE_HISTORY, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB 打开失败'));
  });
}

function idbGetAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

function idbPut<T>(db: IDBDatabase, storeName: string, value: T): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function idbDelete(db: IDBDatabase, storeName: string, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function idbClear(db: IDBDatabase, storeName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export class BrowserPromptStorage implements IPromptStorage {
  readonly backendName = 'Browser IndexedDB (仅保存在本地浏览器)';

  async listAssets(): Promise<PromptAsset[]> {
    try {
      if (hasIndexedDB()) {
        const db = await openDB();
        const items = await idbGetAll<PromptAsset>(db, STORE_ASSETS);
        db.close();
        return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      }
    } catch {
      // Fallback to localStorage below
    }
    return this.readLocalStorage<PromptAsset>(LS_ASSETS_KEY).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
  }

  async saveAsset(asset: PromptAsset): Promise<PromptAsset> {
    const normalized: PromptAsset = {
      ...asset,
      variables: syncVariableDefs(asset.currentContent, asset.variables),
      updatedAt: new Date().toISOString(),
    };
    try {
      if (hasIndexedDB()) {
        const db = await openDB();
        await idbPut(db, STORE_ASSETS, normalized);
        db.close();
        // Also mirror lightweight backup in localStorage if available
        this.mirrorLocalStorageAssets(normalized);
        return normalized;
      }
    } catch {
      // Fallback below
    }
    this.mirrorLocalStorageAssets(normalized);
    return normalized;
  }

  async deleteAsset(id: string): Promise<void> {
    try {
      if (hasIndexedDB()) {
        const db = await openDB();
        await idbDelete(db, STORE_ASSETS, id);
        db.close();
      }
    } catch {
      // Ignore and clean localStorage
    }
    const existing = this.readLocalStorage<PromptAsset>(LS_ASSETS_KEY).filter((a) => a.id !== id);
    this.writeLocalStorage(LS_ASSETS_KEY, existing);
  }

  async listHistory(): Promise<HistoryRecord[]> {
    try {
      if (hasIndexedDB()) {
        const db = await openDB();
        const items = await idbGetAll<HistoryRecord>(db, STORE_HISTORY);
        db.close();
        return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      }
    } catch {
      // Fallback below
    }
    return this.readLocalStorage<HistoryRecord>(LS_HISTORY_KEY).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }

  async addHistory(record: HistoryRecord): Promise<HistoryRecord> {
    try {
      if (hasIndexedDB()) {
        const db = await openDB();
        await idbPut(db, STORE_HISTORY, record);
        db.close();
      }
    } catch {
      // Fallback below
    }
    const existing = this.readLocalStorage<HistoryRecord>(LS_HISTORY_KEY);
    const updated = [record, ...existing.filter((r) => r.id !== record.id)].slice(0, 120);
    this.writeLocalStorage(LS_HISTORY_KEY, updated);
    return record;
  }

  async deleteHistory(id: string): Promise<void> {
    try {
      if (hasIndexedDB()) {
        const db = await openDB();
        await idbDelete(db, STORE_HISTORY, id);
        db.close();
      }
    } catch {
      // Fallback below
    }
    const updated = this.readLocalStorage<HistoryRecord>(LS_HISTORY_KEY).filter((r) => r.id !== id);
    this.writeLocalStorage(LS_HISTORY_KEY, updated);
  }

  async clearAll(): Promise<void> {
    try {
      if (hasIndexedDB()) {
        const db = await openDB();
        await idbClear(db, STORE_ASSETS);
        await idbClear(db, STORE_HISTORY);
        db.close();
      }
    } catch {
      // Ignore
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(LS_ASSETS_KEY);
      window.localStorage.removeItem(LS_HISTORY_KEY);
    }
  }

  private mirrorLocalStorageAssets(asset: PromptAsset) {
    const existing = this.readLocalStorage<PromptAsset>(LS_ASSETS_KEY);
    const updated = [asset, ...existing.filter((a) => a.id !== asset.id)];
    this.writeLocalStorage(LS_ASSETS_KEY, updated);
  }

  private readLocalStorage<T>(key: string): T[] {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }

  private writeLocalStorage<T>(key: string, items: T[]): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(key, JSON.stringify(items));
    } catch {
      // Quota exceeded; IndexedDB remains primary
    }
  }
}

/**
 * In-memory storage implementation for deterministic automated testing.
 */
export class MemoryPromptStorage implements IPromptStorage {
  readonly backendName = 'MemoryStorage (Test)';
  private assets = new Map<string, PromptAsset>();
  private history = new Map<string, HistoryRecord>();

  async listAssets(): Promise<PromptAsset[]> {
    return Array.from(this.assets.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
  }

  async saveAsset(asset: PromptAsset): Promise<PromptAsset> {
    const next: PromptAsset = {
      ...asset,
      variables: syncVariableDefs(asset.currentContent, asset.variables),
      updatedAt: new Date().toISOString(),
    };
    this.assets.set(next.id, next);
    return next;
  }

  async deleteAsset(id: string): Promise<void> {
    this.assets.delete(id);
  }

  async listHistory(): Promise<HistoryRecord[]> {
    return Array.from(this.history.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }

  async addHistory(record: HistoryRecord): Promise<HistoryRecord> {
    this.history.set(record.id, record);
    return record;
  }

  async deleteHistory(id: string): Promise<void> {
    this.history.delete(id);
  }

  async clearAll(): Promise<void> {
    this.assets.clear();
    this.history.clear();
  }
}

export function createNewAsset(params: {
  title: string;
  description?: string;
  category?: string;
  tags?: string[];
  scenario: PromptAsset['scenario'];
  targetModel: PromptAsset['targetModel'];
  content: string;
  favorite?: boolean;
  note?: string;
}): PromptAsset {
  const now = new Date().toISOString();
  const id = `asset_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const v1: PromptVersion = {
    id: `ver_${Date.now()}_1`,
    versionNumber: 1,
    content: params.content,
    note: params.note || '初始版本',
    createdAt: now,
  };
  return {
    id,
    title: params.title.trim() || '未命名提示词',
    description: params.description?.trim() || '',
    category: params.category || '通用',
    tags: params.tags ?? [],
    scenario: params.scenario,
    targetModel: params.targetModel,
    favorite: params.favorite ?? false,
    currentContent: params.content,
    variables: syncVariableDefs(params.content, []),
    versions: [v1],
    createdAt: now,
    updatedAt: now,
  };
}

export function appendAssetVersion(
  asset: PromptAsset,
  newContent: string,
  note: string
): PromptAsset {
  const now = new Date().toISOString();
  const nextNumber =
    asset.versions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;
  const newVer: PromptVersion = {
    id: `ver_${Date.now()}_${nextNumber}`,
    versionNumber: nextNumber,
    content: newContent,
    note: note.trim() || `版本 v${nextNumber}`,
    createdAt: now,
  };
  return {
    ...asset,
    currentContent: newContent,
    variables: syncVariableDefs(newContent, asset.variables),
    versions: [newVer, ...asset.versions],
    updatedAt: now,
  };
}

export function restoreAssetVersion(asset: PromptAsset, versionId: string): PromptAsset {
  const target = asset.versions.find((v) => v.id === versionId);
  if (!target) return asset;
  return appendAssetVersion(asset, target.content, `恢复自 v${target.versionNumber}`);
}

export function serializeAssetsToJson(assets: PromptAsset[]): string {
  return JSON.stringify(
    {
      schemaVersion: 'promptlab-assets-v1',
      exportedAt: new Date().toISOString(),
      assets,
    },
    null,
    2
  );
}

export function parseImportedAssetsJson(rawJson: string):
  | { ok: true; assets: PromptAsset[] }
  | { ok: false; error: string } {
  let decoded: unknown;
  try {
    decoded = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'JSON 语法解析失败，请检查文件是否为合法的 JSON 格式。' };
  }

  // Support either { assets: [...] } bundle or direct array of PromptAsset
  const wrapped = Array.isArray(decoded) ? { assets: decoded } : decoded;
  const parsed = AssetImportBundleSchema.safeParse(wrapped);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const path = firstIssue?.path.join('.') || 'root';
    return {
      ok: false,
      error: `JSON 数据结构不符合 PromptLab 资产规范（字段 ${path}：${firstIssue?.message ?? '格式错误'}）。`,
    };
  }

  return { ok: true, assets: parsed.data.assets };
}

export function formatAssetAsMarkdown(asset: PromptAsset): string {
  const lines = [
    `# ${asset.title}`,
    '',
    `- 分类：${asset.category}`,
    `- 场景：${asset.scenario}`,
    `- 目标模型：${asset.targetModel}`,
    `- 标签：${asset.tags.length > 0 ? asset.tags.join('、') : '无'}`,
    `- 更新时间：${asset.updatedAt}`,
    '',
    asset.description ? `> ${asset.description}\n` : '',
    '## 提示词正文',
    '',
    asset.currentContent,
    '',
  ];
  return lines.join('\n');
}

export function formatAssetAsTxt(asset: PromptAsset): string {
  return `${asset.title}\n${'='.repeat(24)}\n\n${asset.currentContent}\n`;
}

export const defaultBrowserStorage = new BrowserPromptStorage();
