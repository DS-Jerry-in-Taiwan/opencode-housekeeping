/**
 * MemoryAdapter - Bridge Layer 統一記憶介面
 *
 * 整合本地 Housekeeping 與雲端 Supermemory，提供統一的 CRUD 操作介面。
 * Supermemory 不可用時自動降級為純本地操作。
 */

import { readMemory, writeMemory, deleteMemory, listMemories, searchMemories } from "../storage/memory.js";
import { SupermemoryAdapter, createSupermemoryAdapter } from "./supermemory-adapter.js";
import type { SearchOptions } from "../storage/search.js";

// ============================================================================
// Interface Definitions
// ============================================================================

export interface UnifiedMemoryResult {
  key: string;
  value: string;
  category: string;
  source: 'local' | 'supermemory' | 'merged';
  createdAt: number;
  updatedAt: number;
}

export interface AddParams {
  key: string;
  value: string;
  category?: string;
  metadata?: Record<string, unknown>;
}

export interface SearchParams {
  query: string;
  category?: string;
  limit?: number;
}

export interface AddResult {
  localId: string;
  cloudId?: string;
  status: 'local_only' | 'synced' | 'queued';
}

export interface DeleteResult {
  local: boolean;
  cloud: boolean;
}

// ============================================================================
// MemoryAdapter Class
// ============================================================================

export class MemoryAdapter {
  private directory: string;
  private smAdapter: SupermemoryAdapter | null = null;
  private smAvailable: boolean = false;

  constructor(directory: string, supermemoryApiKey?: string, supermemoryContainerTag?: string) {
    this.directory = directory;

    // 嘗試初始化 Supermemory adapter
    if (supermemoryApiKey || process.env.SUPERMEMORY_API_KEY) {
      try {
        this.smAdapter = createSupermemoryAdapter({
          apiKey: supermemoryApiKey || process.env.SUPERMEMORY_API_KEY,
          containerTag: supermemoryContainerTag
        });
        this.smAvailable = true;
      } catch (error) {
        console.warn("[MemoryAdapter] Failed to initialize Supermemory, falling back to local-only mode:", error instanceof Error ? error.message : String(error));
        this.smAvailable = false;
      }
    }
  }

  /**
   * 新增記憶 - 寫入本地 + 雲端
   */
  async add(params: AddParams): Promise<AddResult> {
    const { key, value, category = 'general', metadata } = params;
    const result: AddResult = {
      localId: key,
      status: 'local_only'
    };

    // 1. 寫入本地 (一定成功)
    try {
      await writeMemory(this.directory, key, value, category);
    } catch (error) {
      console.error("[MemoryAdapter] Failed to write local memory:", error instanceof Error ? error.message : String(error));
      throw error;
    }

    // 2. 嘗試寫入 Supermemory (失敗不影響本地)
    if (this.smAdapter && this.smAvailable) {
      try {
        const smResult = await this.smAdapter.add({
          key,
          content: value,
          category,
          metadata
        });

        result.cloudId = smResult.id;
        result.status = smResult.status === 'queued' ? 'queued' : 'synced';
      } catch (error) {
        console.warn("[MemoryAdapter] Failed to sync to Supermemory:", error instanceof Error ? error.message : String(error));
        // 不拋錯，降級為本地模式
      }
    }

    return result;
  }

  /**
   * 搜尋記憶 - 合併本地 + Supermemory 結果
   */
  async search(params: SearchParams): Promise<UnifiedMemoryResult[]> {
    const { query, category, limit = 20 } = params;
    const results: UnifiedMemoryResult[] = [];
    const seen = new Map<string, UnifiedMemoryResult>();

    // 1. 搜尋本地
    try {
      const localResults = await searchMemories(this.directory, {
        query,
        category,
        limit
      } as SearchOptions);

      for (const r of localResults) {
        const entry: UnifiedMemoryResult = {
          key: r.key,
          value: r.value,
          category: r.category,
          source: 'local',
          createdAt: r.createdAt,
          updatedAt: r.updatedAt
        };
        seen.set(r.key, entry);
        results.push(entry);
      }
    } catch (error) {
      console.warn("[MemoryAdapter] Local search failed:", error instanceof Error ? error.message : String(error));
    }

    // 2. 搜尋 Supermemory (失敗不影響本地結果)
    if (this.smAdapter && this.smAvailable) {
      try {
        const smResults = await this.smAdapter.search({ query, limit });

        for (const r of smResults) {
          // 避免重複 (本地已有則跳過)
          if (!seen.has(r.id)) {
            const metadata = r.metadata || {};
            const entry: UnifiedMemoryResult = {
              key: r.id,
              value: r.content,
              category: (metadata.category as string) || 'general',
              source: 'supermemory',
              createdAt: r.createdAt || Date.now(),
              updatedAt: r.createdAt || Date.now()
            };
            seen.set(r.id, entry);
            results.push(entry);
          }
        }
      } catch (error) {
        console.warn("[MemoryAdapter] Supermemory search failed:", error instanceof Error ? error.message : String(error));
      }
    }

    // 3. 按 updatedAt 排序 (最新的在前)
    results.sort((a, b) => b.updatedAt - a.updatedAt);

    // 4. 限制數量
    return results.slice(0, limit);
  }

  /**
   * 讀取單筆記憶 - 優先本地，若無則查詢 Supermemory
   */
  async get(key: string): Promise<UnifiedMemoryResult | null> {
    // 1. 先查本地
    try {
      const local = await readMemory(this.directory, key);
      if (local) {
        return {
          key: local.key,
          value: local.value,
          category: local.category,
          source: 'local',
          createdAt: local.createdAt,
          updatedAt: local.updatedAt
        };
      }
    } catch (error) {
      console.warn("[MemoryAdapter] Local read failed:", error instanceof Error ? error.message : String(error));
    }

    // 2. 本地沒有，查 Supermemory
    if (this.smAdapter && this.smAvailable) {
      try {
        const smResult = await this.smAdapter.get(key);
        if (smResult) {
          const metadata = smResult.metadata || {};
          return {
            key: smResult.id,
            value: smResult.content,
            category: (metadata.category as string) || 'general',
            source: 'supermemory',
            createdAt: smResult.createdAt || Date.now(),
            updatedAt: smResult.createdAt || Date.now()
          };
        }
      } catch (error) {
        console.warn("[MemoryAdapter] Supermemory get failed:", error instanceof Error ? error.message : String(error));
      }
    }

    return null;
  }

  /**
   * 刪除記憶 - 刪除本地 + Supermemory
   */
  async delete(key: string): Promise<DeleteResult> {
    const result: DeleteResult = { local: false, cloud: false };

    // 1. 刪除本地
    try {
      result.local = await deleteMemory(this.directory, key);
    } catch (error) {
      console.error("[MemoryAdapter] Local delete failed:", error instanceof Error ? error.message : String(error));
    }

    // 2. 刪除 Supermemory
    if (this.smAdapter && this.smAvailable) {
      try {
        result.cloud = await this.smAdapter.forget(key);
      } catch (error) {
        console.warn("[MemoryAdapter] Supermemory delete failed:", error instanceof Error ? error.message : String(error));
      }
    }

    return result;
  }

  /**
   * 列出所有記憶 - 合併本地 + Supermemory
   */
  async list(params?: { category?: string; limit?: number }): Promise<UnifiedMemoryResult[]> {
    const { category, limit = 50 } = params || {};
    const results: UnifiedMemoryResult[] = [];
    const seen = new Map<string, UnifiedMemoryResult>();

    // 1. 列出本地
    try {
      const localEntries = await listMemories(this.directory, category, limit);

      for (const entry of localEntries) {
        // 讀取完整內容
        const memory = await readMemory(this.directory, entry.key);
        const unified: UnifiedMemoryResult = {
          key: entry.key,
          value: memory?.value || '',
          category: entry.category,
          source: 'local',
          createdAt: entry.createdAt,
          updatedAt: entry.updatedAt
        };
        seen.set(entry.key, unified);
        results.push(unified);
      }
    } catch (error) {
      console.warn("[MemoryAdapter] Local list failed:", error instanceof Error ? error.message : String(error));
    }

    // 2. 從 Supermemory 取得完整列表 (目前 Supermemory SDK 不支援直接列出，需搜尋)
    // 注意：這是 Bridge Layer 的限制，Supermemory 主要支援語意搜尋
    // 如需完整列表功能，可能需要配合 Supermemory 的其他 API

    // 3. 按 updatedAt 排序
    results.sort((a, b) => b.updatedAt - a.updatedAt);

    return results.slice(0, limit);
  }
}

// ============================================================================
// Factory Function
// ============================================================================

export function createMemoryAdapter(
  directory: string,
  supermemoryApiKey?: string,
  supermemoryContainerTag?: string
): MemoryAdapter {
  return new MemoryAdapter(directory, supermemoryApiKey, supermemoryContainerTag);
}

// ============================================================================
// Exports
// ============================================================================

export default { MemoryAdapter, createMemoryAdapter };