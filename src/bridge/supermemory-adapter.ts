/**
 * SupermemoryAdapter - Supermemory SDK 封裝層
 *
 * 提供統一介面操作 Supermemory，作為 Bridge Layer 的底層依賴。
 */

import Supermemory from "supermemory";

export interface AddParams {
  key: string;           // 自訂 ID (customId)
  content: string;        // 記憶內容
  category?: string;      // 分類 (放 metadata)
  metadata?: Record<string, unknown>;      // 額外資料
}

export interface SearchParams {
  query: string;
  limit?: number;
  containerTag?: string;
}

export interface MemoryResult {
  id: string;
  content: string;
  metadata?: Record<string, unknown>;
  createdAt?: number;
  score?: number;
}

export class SupermemoryAdapter {
  private client: Supermemory;
  private defaultContainerTag: string;

  constructor(config?: { apiKey?: string; containerTag?: string }) {
    const apiKey = config?.apiKey || process.env.SUPERMEMORY_API_KEY;
    if (!apiKey) {
      throw new Error("SUPERMEMORY_API_KEY environment variable is required");
    }

    this.client = new Supermemory({ apiKey });
    this.defaultContainerTag = config?.containerTag || "housekeeping";
  }

  /**
   * 寫入記憶到 Supermemory
   * 
   * 注意：Supermemory 的 add() 是非同步的，回傳 status='queued'
   * 內容需要時間索引（約幾秒），之後才能被搜尋到
   */
  async add(params: AddParams): Promise<{ id: string; status: string }> {
    const { key, content, category, metadata } = params;

    try {
      const result = await this.client.add({
        content,
        containerTag: this.defaultContainerTag,
        customId: key,
        metadata: {
          category: category || "general",
          key: key, // 保存自訂 key 以便後續查詢
          ...metadata
        }
      });

      // Supermemory 回傳 status 可能是 'queued' 或 'success'
      // 只要有 id 就是寫入成功
      return {
        id: result.id,
        status: result.status || "queued"
      };
    } catch (error) {
      throw new Error(`Failed to add memory: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * 搜尋記憶
   */
  async search(params: SearchParams): Promise<MemoryResult[]> {
    const { query, containerTag } = params;
    const tag = containerTag || this.defaultContainerTag;

    try {
      const profile = await this.client.profile({
        q: query,
        containerTag: tag
      });

      if (!profile.searchResults) {
        return [];
      }

      // 解析搜尋結果 - 根據 Supermemory SDK，results 是記憶物件陣列
      const results = profile.searchResults.results as Array<{
        id: string;
        memory?: string;
        content?: string;
        metadata?: Record<string, unknown>;
        createdAt?: number | string;
        created_at?: number | string;
        score?: number;
      }>;

      return results.map(r => ({
        id: r.id,
        content: r.memory || r.content || "",
        metadata: r.metadata,
        createdAt: r.createdAt ? new Date(r.createdAt).getTime() : r.created_at ? new Date(r.created_at as string).getTime() : undefined,
        score: r.score
      }));
    } catch (error) {
      throw new Error(`Failed to search memories: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * 讀取單筆記錄 (透過搜尋)
   */
  async get(id: string): Promise<MemoryResult | null> {
    try {
      const results = await this.search({ query: id, limit: 1 });
      // 嘗試精確匹配 ID
      return results.find(r => r.id === id) || null;
    } catch (error) {
      throw new Error(`Failed to get memory: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * 刪除記憶 (soft delete)
   */
  async forget(id: string): Promise<boolean> {
    try {
      const response = await this.client.memories.forget({
        containerTag: this.defaultContainerTag,
        id: id
      });

      return response.forgotten;
    } catch (error) {
      // 如果找不到記憶體，可能已經被刪除
      console.error(`Failed to forget memory: ${error}`);
      return false;
    }
  }
}

// 方便快速使用的工廠函數
export function createSupermemoryAdapter(config?: { apiKey?: string; containerTag?: string }) {
  return new SupermemoryAdapter(config);
}

export default { SupermemoryAdapter, createSupermemoryAdapter };