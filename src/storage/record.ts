/**
 * Execution Record Storage - 工具執行記錄的存儲
 */

import { promises as fs } from "fs";
import { join } from "path";

interface ExecutionRecord {
  sessionID: string;
  tool: string;
  callID: string;
  args: any;
  result: string;
  metadata?: Record<string, any>;
  timestamp: number;
}

interface SessionStats {
  totalExecutions: number;
  toolUsage: { tool: string; count: number }[];
  firstActivity: number;
  lastActivity: number;
}

/**
 * 初始化存儲目錄
 */
export async function initStorage(directory: string, client?: any): Promise<void> {
  const baseDir = join(directory, ".opencode", "housekeeping");

    try {
    await fs.mkdir(baseDir, { recursive: true });
    await fs.mkdir(join(baseDir, "records"), { recursive: true });
    await fs.mkdir(join(baseDir, "memories"), { recursive: true });
    await fs.mkdir(join(baseDir, "todos"), { recursive: true });
    
    // 使用結構化日誌或後備方案
    if (client?.app?.log) {
      await client.app.log({
        service: "housekeeping",
        level: "info",
        message: `Storage initialized`,
        extra: { baseDir }
      });
      // No fallback logging to avoid console.log interference with TUI
    }
  } catch (error) {
    if (client?.app?.log) {
      await client.app.log({
        service: "housekeeping",
        level: "error",
        message: `Error initializing storage`,
        extra: { error: error.message || error }
      });
      // No fallback logging to avoid console.log interference with TUI
    }
  }
}

/**
 * 記錄工具執行
 */
export async function recordToolExecution(
  directory: string,
  record: ExecutionRecord,
  client?: any
): Promise<void> {
  const recordsDir = join(directory, ".opencode", "housekeeping", "records");
  const filePath = join(recordsDir, `${record.sessionID}.json`);

  try {
    let records: ExecutionRecord[] = [];

    try {
      const content = await fs.readFile(filePath, "utf-8");
      records = JSON.parse(content);
    } catch {
      // 文件不存在，從頭開始
    }

    // 添加新記錄（保留最近1000條）
    records.push(record);
    if (records.length > 1000) {
      records = records.slice(-1000);
    }

    await fs.writeFile(filePath, JSON.stringify(records, null, 2));
    } catch (error) {
        // 使用結構化日誌或後備方案
        if (client?.app?.log) {
            await client.app.log({
                service: "housekeeping",
                level: "error",
                message: `Error recording execution`,
                extra: { error: error.message || error }
            });
        }
        // No fallback logging to avoid console.log interference with TUI
    }
}

/**
 * 讀取會話記錄
 */
export async function readRecords(
  directory: string,
  sessionID: string
): Promise<ExecutionRecord[]> {
  const filePath = join(directory, ".opencode", "housekeeping", "records", `${sessionID}.json`);

  try {
    const content = await fs.readFile(filePath, "utf-8");
    return JSON.parse(content);
  } catch {
    return [];
  }
}

/**
 * 獲取會話統計
 */
export function getSessionStats(records: ExecutionRecord[]): SessionStats {
  if (records.length === 0) {
    return {
      totalExecutions: 0,
      toolUsage: [],
      firstActivity: 0,
      lastActivity: 0
    };
  }

  const toolCounts = new Map<string, number>();

  for (const record of records) {
    const count = toolCounts.get(record.tool) || 0;
    toolCounts.set(record.tool, count + 1);
  }

  const toolUsage = Array.from(toolCounts.entries()).map(([tool, count]) => ({
    tool,
    count
  }));

  // 按時間排序
  const sorted = [...records].sort((a, b) => a.timestamp - b.timestamp);

  return {
    totalExecutions: records.length,
    toolUsage,
    firstActivity: sorted[0]?.timestamp || 0,
    lastActivity: sorted[sorted.length - 1]?.timestamp || 0
  };
}

/**
 * 標記會話狀態
 */
export async function markSessionStale(
  directory: string,
  sessionID: string,
  status: "stale" | "archived",
  client?: any
): Promise<void> {
  const statusDir = join(directory, ".opencode", "housekeeping", "status");

  try {
    await fs.mkdir(statusDir, { recursive: true });
    const filePath = join(statusDir, `${sessionID}.json`);

    await fs.writeFile(filePath, JSON.stringify({
      status,
      timestamp: Date.now()
    }, null, 2));
    
    // 使用結構化日誌或後備方案
    if (client?.app?.log) {
      await client.app.log({
        service: "housekeeping",
        level: "info",
        message: `Session marked as ${status}`,
        extra: { sessionID, status }
      });
    }
  } catch (error) {
    // 使用結構化日誌或後備方案
    if (client?.app?.log) {
      await client.app.log({
        service: "housekeeping",
        level: "error",
        message: `Error marking session status`,
        extra: { sessionID, status, error: error.message || error }
      });
    }
    // No fallback logging to avoid console.log interference with TUI
  }
}