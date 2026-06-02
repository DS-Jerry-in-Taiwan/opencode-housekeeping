/**
 * Memory Storage - 長期記憶的存儲實現
 */

import { promises as fs } from "fs";
import { join } from "path";
import { searchMemoriesInMemory, type SearchOptions, type SearchResult, estimateTokens } from "./search.js";

interface Memory {
  key: string;
  value: string;
  category: string;
  createdAt: number;
  updatedAt: number;
}

interface MemoryIndex {
  memories: { key: string; category: string; createdAt: number; updatedAt: number }[];
}

/**
 * 讀取記憶
 */
export async function readMemory(
  directory: string,
  key: string
): Promise<Memory | null> {
  const memoriesDir = join(directory, ".opencode", "housekeeping", "memories");
  const filePath = join(memoriesDir, `${key}.json`);

  try {
    const content = await fs.readFile(filePath, "utf-8");
    return JSON.parse(content);
  } catch {
    return null;
  }
}

/**
 * 寫入記憶
 */
export async function writeMemory(
  directory: string,
  key: string,
  value: string,
  category: string = "general"
): Promise<void> {
  const memoriesDir = join(directory, ".opencode", "housekeeping", "memories");

  // 確保目錄存在
  await fs.mkdir(memoriesDir, { recursive: true });

  // 檢查是否已存在
  const existing = await readMemory(directory, key);
  const now = Date.now();

  const memory: Memory = {
    key,
    value,
    category,
    createdAt: existing?.createdAt || now,
    updatedAt: now
  };

  const filePath = join(memoriesDir, `${key}.json`);
  await fs.writeFile(filePath, JSON.stringify(memory, null, 2));

  // 更新索引
  await updateMemoryIndex(directory, key, category, memory.createdAt, now);
}

/**
 * 列出所有記憶
 */
export async function listMemories(
  directory: string,
  category?: string,
  limit: number = 50
): Promise<Array<{ key: string; value?: string; category: string; createdAt: number; updatedAt: number }>> {
  const indexPath = join(directory, ".opencode", "housekeeping", "memories", "index.json");
  const memoriesDir = join(directory, ".opencode", "housekeeping", "memories");

  try {
    const content = await fs.readFile(indexPath, "utf-8");
    const index: MemoryIndex = JSON.parse(content);

    // 過濾 category
    let filtered = index.memories;
    if (category) {
      filtered = filtered.filter(m => m.category === category);
    }

    // 限制數量並按更新時間排序
    filtered = filtered
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, limit);

    return filtered;
  } catch {
    return [];
  }
}

/**
 * 刪除記憶
 */
export async function deleteMemory(
  directory: string,
  key: string
): Promise<boolean> {
  const memoriesDir = join(directory, ".opencode", "housekeeping", "memories");
  const filePath = join(memoriesDir, `${key}.json`);

  try {
    await fs.unlink(filePath);
    // ✅ 同步更新 index，移除該 key
    await removeFromMemoryIndex(directory, key);
    return true;
  } catch {
    return false;
  }
}

/**
 * 更新記憶索引
 */
async function updateMemoryIndex(
  directory: string,
  key: string,
  category: string,
  createdAt: number,
  updatedAt: number
): Promise<void> {
  const indexPath = join(directory, ".opencode", "housekeeping", "memories", "index.json");

  let index: MemoryIndex = { memories: [] };

  try {
    const content = await fs.readFile(indexPath, "utf-8");
    index = JSON.parse(content);
  } catch {
    // 文件不存在
  }

  // 檢查是否已存在
  const existingIndex = index.memories.findIndex(m => m.key === key);

  const newEntry = { key, category, createdAt, updatedAt };

  if (existingIndex >= 0) {
    index.memories[existingIndex] = newEntry;
  } else {
    index.memories.push(newEntry);
  }

  await fs.writeFile(indexPath, JSON.stringify(index, null, 2));
}

/**
 * 從記憶索引中移除指定 key
 */
async function removeFromMemoryIndex(directory: string, key: string): Promise<void> {
  const indexPath = join(directory, ".opencode", "housekeeping", "memories", "index.json");

  try {
    const content = await fs.readFile(indexPath, "utf-8");
    const index: MemoryIndex = JSON.parse(content);

    const filtered = index.memories.filter(m => m.key !== key);

    // 只有真的有移除時才寫入
    if (filtered.length !== index.memories.length) {
      index.memories = filtered;
      await fs.writeFile(indexPath, JSON.stringify(index, null, 2));
    }
  } catch {
    // index 檔案不存在或格式錯誤 — 不做事，不拋錯
  }
}

/**
 * 搜尋記憶 (content-based keyword search)
 *
 * 讀取 index → 載入每筆記憶檔案 → 交給 search engine 比對
 */
export async function searchMemories(
  directory: string,
  options: SearchOptions
): Promise<SearchResult[]> {
  const memoriesDir = join(directory, ".opencode", "housekeeping", "memories");
  const indexPath = join(memoriesDir, "index.json");

  try {
    // 1. 讀取 index
    const indexContent = await fs.readFile(indexPath, "utf-8");
    const index: MemoryIndex = JSON.parse(indexContent);

    // 2. 載入所有記憶 (包含 value)
    const loadedMemories: Array<{ key: string; value: string; category: string; createdAt: number; updatedAt: number }> = [];

    for (const entry of index.memories) {
      // category 過濾 (先做，省 I/O)
      if (options.category && entry.category !== options.category) continue;

      const memory = await readMemory(directory, entry.key);
      if (memory) {
        loadedMemories.push(memory);
      }
    }

    // 3. 交給 search engine
    return searchMemoriesInMemory(loadedMemories, options);
  } catch {
    return [];
  }
}