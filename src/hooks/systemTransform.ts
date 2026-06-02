/**
 * System Transform Hook - 自動將記憶注入 system prompt
 *
 * 在每次 LLM call 之前被呼叫，從 housekeeping 記憶中取出最近/相關的記憶，
 * 格式化後注入 system prompt，讓 LLM 可以跨 session 繼承上下文。
 */

import { createSyncManager } from "../bridge/sync-manager.js";
import { estimateTokens, truncateByTokens } from "../storage/search.js";
import { type MemoryConfig, DEFAULT_MEMORY_CONFIG, type SyncConfig, DEFAULT_SYNC_CONFIG } from "../config.js";

/**
 * 格式化記憶為 system prompt context 區塊
 */
function formatMemoryContext(
  memories: Array<{ key: string; value: string; category: string; createdAt: number; updatedAt: number }>,
  maxTokens: number
): string {
  if (memories.length === 0) return "";

  const lines: string[] = [];
  lines.push("");
  lines.push("=== 先前長期記憶 (Housekeeping) ===");

  let totalTokens = estimateTokens(lines.join("\n"));

  for (const m of memories) {
    const date = new Date(m.updatedAt).toISOString().slice(0, 10);
    const entry = `[${m.category}] ${m.key} (${date}): ${m.value}`;
    const entryTokens = estimateTokens(entry);

    if (totalTokens + entryTokens > maxTokens) {
      // 超過預算，截斷這條
      const remaining = maxTokens - totalTokens;
      if (remaining > 10) {
        const { text } = truncateByTokens(entry, remaining);
        lines.push(text);
      }
      break;
    }

    lines.push(entry);
    totalTokens += entryTokens;
  }

  return lines.join("\n");
}

/**
 * 處理 chat.system.transform — 將記憶注入 system prompt
 *
 * @param sessionID - 當前 session ID
 * @param directory - plugin 的工作目錄
 * @param output    - output.system: string[]，可 push 額外 context
 * @param config    - MemoryConfig (可選)
 * @param client    - OpenCode client (for logging)
 */
export async function handleSystemTransform(
  sessionID: string | undefined,
  directory: string,
  output: { system: string[] },
  config: MemoryConfig = DEFAULT_MEMORY_CONFIG,
  client?: any
): Promise<void> {
  if (!config.enableAutoInject) return;

  // 建立 SyncManager
  const syncConfig: SyncConfig = {
    ...DEFAULT_SYNC_CONFIG,
    enabled: config.enableAutoInject,
  };

  const syncManager = createSyncManager({
    directory,
    config: syncConfig,
  });

  try {
    await syncManager.initialize();

    // 先同步一次，確保取得最新資料
    await syncManager.sync();

    // 使用 SyncManager.list() 列出合併後的記憶
    const entries = await syncManager.list({ limit: config.maxSearchResults });

    if (entries.length === 0) {
      return;
    }

    // 格式化並注入（使用 UnifiedMemoryResult 的 source 資訊）
    const context = formatMemoryContext(entries, config.maxContextTokens);
    if (context) {
      output.system.push(context);
    }
  } catch (error) {
    // 優雅降級：任何錯誤不阻斷對話
    console.error("[housekeeping] Error injecting memories:", error instanceof Error ? error.message : String(error));
  } finally {
    await syncManager.shutdown();
  }
}