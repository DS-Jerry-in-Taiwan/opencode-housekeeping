/**
 * SyncManager - 同步核心管理器
 *
 * 協調本地 Housekeeping 與雲端 Supermemory 的雙向同步。
 * 採用「寫時同步 + 定時拉取」混合策略。
 */

import { createMemoryAdapter, type UnifiedMemoryResult, type AddParams } from './memory-adapter.js';
import { SupermemoryAdapter, type MemoryResult } from './supermemory-adapter.js';
import { SyncQueue } from './sync-queue.js';
import { DiffDetector } from './diff-detector.js';
import { readMemory, writeMemory } from '../storage/memory.js';
import type { SyncConfig } from '../types/sync.js';

export interface SyncManagerOptions {
  directory: string;
  config: SyncConfig;
  supermemoryApiKey?: string;
  supermemoryContainerTag?: string;
}

export class SyncManager {
  private directory: string;
  private config: SyncConfig;
  private memoryAdapter: ReturnType<typeof createMemoryAdapter>;
  private smAdapter: SupermemoryAdapter | null = null;
  private syncQueue: SyncQueue;
  private diffDetector: DiffDetector;
  private syncTimer: ReturnType<typeof setInterval> | null = null;
  private isInitialized: boolean = false;

  constructor(options: SyncManagerOptions) {
    this.directory = options.directory;
    this.config = options.config;
    this.memoryAdapter = createMemoryAdapter(
      this.directory,
      options.supermemoryApiKey,
      options.supermemoryContainerTag
    );
    this.syncQueue = new SyncQueue();
    this.diffDetector = new DiffDetector();

    // 初始化 Supermemory adapter (失敗不影響)
    if (options.supermemoryApiKey || process.env.SUPERMEMORY_API_KEY) {
      try {
        const SupermemoryAdapterClass = require('./supermemory-adapter.js').SupermemoryAdapter;
        this.smAdapter = new SupermemoryAdapterClass({
          apiKey: options.supermemoryApiKey || process.env.SUPERMEMORY_API_KEY,
          containerTag: options.supermemoryContainerTag
        });
      } catch (error) {
        console.warn('[SyncManager] Failed to initialize SupermemoryAdapter:', error);
      }
    }
  }

  /**
   * 初始化同步管理器，啟動定時同步
   */
  async initialize(): Promise<void> {
    if (!this.config.enabled) return;
    this.isInitialized = true;
    this.startPeriodicSync();
  }

  /**
   * 停止同步
   */
  async shutdown(): Promise<void> {
    this.stopPeriodicSync();
    this.isInitialized = false;
  }

  /**
   * 新增記憶並同步 (寫時同步)
   */
  async add(params: AddParams): Promise<{ localId: string; cloudId?: string }> {
    // 直接使用 MemoryAdapter 的 add，它已經處理雙寫
    const result = await this.memoryAdapter.add(params);
    return { localId: result.localId, cloudId: result.cloudId };
  }

  /**
   * 搜尋記憶 (合併結果)
   */
  async search(params: { query: string; category?: string; limit?: number }): Promise<UnifiedMemoryResult[]> {
    return this.memoryAdapter.search(params);
  }

  /**
   * 讀取單筆記憶
   */
  async get(key: string): Promise<UnifiedMemoryResult | null> {
    return this.memoryAdapter.get(key);
  }

  /**
   * 刪除記憶 (雙向刪除)
   */
  async delete(key: string): Promise<{ local: boolean; cloud: boolean }> {
    return this.memoryAdapter.delete(key);
  }

  /**
   * 列出所有記憶 (合併本地和 Supermemory)
   */
  async list(params?: { category?: string; limit?: number }): Promise<UnifiedMemoryResult[]> {
    return this.memoryAdapter.list(params);
  }

  /**
   * 執行雙向同步
   * 從 Supermemory 拉取新記憶，回寫本地
   */
  async sync(): Promise<{ localWritten: number; synced: number; errors: string[] }> {
    if (!this.smAdapter || !this.isInitialized) {
      return { localWritten: 0, synced: 0, errors: ['Supermemory not available'] };
    }

    const errors: string[] = [];
    let localWritten = 0;
    let synced = 0;

    try {
      // 1. 取得本地記憶列表
      const localMemories = await this.memoryAdapter.list({ limit: 100 });

      // 2. 從 Supermemory 搜尋最近的記憶 (用模糊搜尋 "memory" 或空字串)
      let cloudMemories: MemoryResult[] = [];
      try {
        cloudMemories = await this.smAdapter.search({ query: 'memory', limit: 50 });
      } catch (error) {
        // Supermemory 搜尋失敗，降級為空列表
        console.warn('[SyncManager] Cloud search failed:', error);
      }

      // 3. 轉換為 UnifiedMemoryResult 格式
      const cloudUnified = cloudMemories.map(r => ({
        key: r.id,
        value: r.content,
        category: (r.metadata?.category as string) || 'general',
        source: 'supermemory' as const,
        createdAt: r.createdAt || Date.now(),
        updatedAt: r.createdAt || Date.now(),
      }));

      // 4. 檢測差異
      const diff = this.diffDetector.detect(localMemories, cloudUnified);

      // 5. 處理差異：雲端有、本地沒有的 → 回寫本地
      for (const key of diff.cloudOnly) {
        try {
          const cloudMem = cloudUnified.find(c => c.key === key);
          if (cloudMem) {
            await writeMemory(this.directory, key, cloudMem.value, cloudMem.category);
            localWritten++;
          }
        } catch (error) {
          errors.push(`Failed to write ${key} to local: ${error}`);
        }
      }

      // 6. 處理衝突：以 updatedAt 為準
      for (const item of diff.different) {
        const winner = this.diffDetector.resolveConflict(item.local, item.cloud);
        if (winner === 'cloud') {
          try {
            await writeMemory(this.directory, item.key, item.cloud.value, item.cloud.category);
            synced++;
          } catch (error) {
            errors.push(`Failed to sync conflict for ${item.key}: ${error}`);
          }
        }
      }

    } catch (error) {
      errors.push(`Sync failed: ${error}`);
    }

    return { localWritten, synced, errors };
  }

  /**
   * 啟動定時同步
   */
  private startPeriodicSync(): void {
    if (this.syncTimer) return;

    this.syncTimer = setInterval(async () => {
      try {
        await this.sync();
      } catch (error) {
        console.error('[SyncManager] Periodic sync failed:', error);
      }
    }, this.config.syncInterval);
  }

  /**
   * 停止定時同步
   */
  private stopPeriodicSync(): void {
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }
  }
}

/**
 * 建立 SyncManager 工廠函數
 */
export function createSyncManager(options: SyncManagerOptions): SyncManager {
  return new SyncManager(options);
}