/**
 * Session Compacting Hook - 壓縮時自動提取關鍵資訊寫入記憶
 *
 * 當 OpenCode 因 token 超標要壓縮對話時觸發。Plugin 在此時：
 * 1. 從執行記錄中提取關鍵決策
 * 2. 自動寫入 category="auto" 的長期記憶 (即使記錄被清除也不會丟失)
 * 3. 在 context 中加入指引，幫助 LLM 保留重要資訊
 */

import { readRecords } from "../storage/record.js";
import { writeMemory } from "../storage/memory.js";
import { estimateTokens, truncateByTokens } from "../storage/search.js";
import { type MemoryConfig, DEFAULT_MEMORY_CONFIG } from "../config.js";

interface ExecutionRecord {
  sessionID: string;
  tool: string;
  callID: string;
  args: any;
  result: string;
  metadata?: Record<string, any>;
  timestamp: number;
}

/**
 * 從執行記錄中提取有意義的資訊摘要
 *
 * 重點關注:
 * - memory.write → 使用者主動存的決策
 * - memory.search → 使用者查了什麼
 * - tool 執行失敗 → 重要的錯誤資訊
 */
function extractKeyInfo(records: ExecutionRecord[]): string[] {
  const items: string[] = [];

  for (const record of records) {
    const date = new Date(record.timestamp).toISOString().slice(0, 16).replace("T", " ");

    // memory.write — 使用者主動存的內容
    if (record.tool === "memory.write") {
      const key = record.args?.key || "?";
      const value = record.args?.value || "";
      const summary = value.length > 100 ? value.slice(0, 100) + "..." : value;
      items.push(`[${date}] 記憶寫入: ${key} = ${summary}`);
    }

    // memory.search — 使用者查詢的主題
    else if (record.tool === "memory.search") {
      const query = record.args?.query || "?";
      items.push(`[${date}] 記憶查詢: "${query}"`);
    }

    // memory.read — 讀取了什麼 key
    else if (record.tool === "memory.read") {
      const key = record.args?.key || "?";
      items.push(`[${date}] 記憶讀取: ${key}`);
    }

    // todo.add — 新增的工作項目
    else if (record.tool === "todo.add") {
      const title = record.args?.title || "?";
      items.push(`[${date}] 新增待辦: ${title}`);
    }

    // todo.complete — 完成的工作項目
    else if (record.tool === "todo.complete") {
      items.push(`[${date}] 完成待辦`);
    }

    // 執行結果包含 "error" 或 "fail" 的工具呼叫
    if (record.result && /error|fail|exception/i.test(record.result)) {
      const errSummary = record.result.length > 80 ? record.result.slice(0, 80) + "..." : record.result;
      items.push(`[${date}] 工具錯誤 (${record.tool}): ${errSummary}`);
    }
  }

  return items;
}

/**
 * 處理 session.compacting — 自動摘要關鍵決策並寫入記憶
 *
 * @param sessionID - 當前 session ID
 * @param directory - plugin 工作目錄
 * @param output    - output.context (string[]) 可 push 額外 context
 * @param config    - MemoryConfig (可選)
 * @param client    - OpenCode client (for logging)
 */
export async function handleSessionCompacting(
  sessionID: string,
  directory: string,
  output: { context: string[]; prompt?: string },
  config: MemoryConfig = DEFAULT_MEMORY_CONFIG,
  client?: any
): Promise<void> {
  if (!config.enableAutoSummarize) return;

  try {
    // 1. 讀取該 session 的工具執行記錄
    const records = await readRecords(directory, sessionID);
    if (records.length === 0) {
      if (client?.app?.log) {
        await client.app.log({
          service: "housekeeping",
          level: "debug",
          message: "No records to summarize for compaction",
          extra: { sessionID },
        });
      }
      return;
    }

    // 2. 提取關鍵資訊
    const keyItems = extractKeyInfo(records);

    if (keyItems.length === 0) {
      if (client?.app?.log) {
        await client.app.log({
          service: "housekeeping",
          level: "debug",
          message: "No key information extracted for compaction",
          extra: { sessionID },
        });
      }
      return;
    }

    // 3. 寫入 category="auto" 的長期記憶 (讓資訊跨 session 存活)
    const summary = keyItems.join("\n");
    const memoryKey = `auto_session_${sessionID}_compact`;

    // Token 預算：由 maxValueTokens 控制
    const { text: safeSummary } = truncateByTokens(summary, config.maxValueTokens);

    await writeMemory(directory, memoryKey, safeSummary, "auto");

    // 4. 在壓縮 context 中加入指引，幫助 LLM 保留關鍵資訊
    const contextLines = [
      "",
      "=== 此 session 的關鍵活動 (由 housekeeping 記錄) ===",
      `總工具呼叫次數: ${records.length}`,
      ...keyItems.slice(0, 15), // context 只放前 15 條 (避免佔太多 token)
      "",
      `完整摘要已存為記憶: ${memoryKey} (category: auto)`,
      "",
    ];
    const contextBlock = contextLines.join("\n");

    // 估算 token，若超過 maxValueTokens 則不 push context (避免增加 compaction 負擔)
    const ctxTokens = estimateTokens(contextBlock);
    if (ctxTokens <= config.maxValueTokens) {
      output.context.push(contextBlock);
    }

    // 5. 可選：自訂壓縮 prompt，要求 LLM 特別保留這些資訊
    // 只在有意義的項目夠多時才自訂 prompt
    if (keyItems.length >= 3) {
      output.prompt = `請壓縮以下對話，特別保留所有技術決策、設定變更、以及重要的上下文資訊。原始壓縮 prompt 的其餘規則仍然適用。`;
    }

    if (client?.app?.log) {
      await client.app.log({
        service: "housekeeping",
        level: "info",
        message: `Auto-summarized session for compaction`,
        extra: {
          sessionID,
          recordCount: records.length,
          keyItemsCount: keyItems.length,
          memoryKey,
          ctxTokens,
        },
      });
    }
  } catch (error) {
    // 優雅降級：任何錯誤不阻斷 compaction
    if (client?.app?.log) {
      await client.app.log({
        service: "housekeeping",
        level: "error",
        message: "Error during session compacting hook",
        extra: { sessionID, error: error instanceof Error ? error.message : String(error) },
      });
    }
  }
}
