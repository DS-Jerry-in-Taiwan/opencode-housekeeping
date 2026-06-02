/**
 * Session Idle Hook - 監聽 session.idle 事件觸發背景維護
 */

import { readRecords, getSessionStats, markSessionStale } from "../storage/record.js";

interface MaintenanceConfig {
  staleThresholdDays: number;  // 30天標記為 STALE
  archiveThresholdDays: number; // 90天歸檔
  idleThresholdHours: number;   // 閒置2小時觸發維護
}

/**
 * 預設維護配置（與 hermes-agent curator.py 一致）
 */
const DEFAULT_CONFIG: MaintenanceConfig = {
  staleThresholdDays: 30,
  archiveThresholdDays: 90,
  idleThresholdHours: 2
};

/**
 * 處理 session idle 事件 - 執行背景維護
 */
export async function handleSessionIdle(
  sessionID: string,
  directory: string,
  client: any,
  config: MaintenanceConfig = DEFAULT_CONFIG
): Promise<void> {
  // 使用結構化日誌或後備方案
  const logInfo = (message: string, extra?: Record<string, any>) => {
    if (client?.app?.log) {
      return client.app.log({
        service: "housekeeping",
        level: "info",
        message,
        extra: { sessionID, ...extra }
      });
    }
    // No fallback logging to avoid console.log interference with TUI
  };

  const logError = (message: string, error: any) => {
    if (client?.app?.log) {
      return client.app.log({
        service: "housekeeping",
        level: "error",
        message,
        extra: { sessionID, error: error.message || error }
      });
    }
    // No fallback logging to avoid console.log interference with TUI
  };

  await logInfo(`Session ${sessionID} is idle, starting maintenance...`);

  try {
    // 1. 讀取會話的執行記錄
    const records = await readRecords(directory, sessionID);

    if (records.length === 0) {
      await logInfo(`No records found for session ${sessionID}, skipping maintenance`);
      return;
    }

    // 2. 獲取會話統計
    const stats = getSessionStats(records);
    await logInfo(`Session ${sessionID} stats`, { stats });

    // 3. 檢查是否需要標記為 STALE
    const now = Date.now();
    const lastActivity = stats.lastActivity;
    const daysSinceLastActivity = (now - lastActivity) / (1000 * 60 * 60 * 24);

    if (daysSinceLastActivity > config.staleThresholdDays) {
      // 超過30天標記為 STALE
      await markSessionStale(directory, sessionID, "stale");
      await logInfo(`Session ${sessionID} marked as STALE`, { 
        daysSinceLastActivity: daysSinceLastActivity.toFixed(1) 
      });
    } else if (daysSinceLastActivity > config.archiveThresholdDays) {
      // 超過90天標記為歸檔
      await markSessionStale(directory, sessionID, "archived");
      await logInfo(`Session ${sessionID} marked as ARCHIVED`, { 
        daysSinceLastActivity: daysSinceLastActivity.toFixed(1) 
      });
    }

    // 4. 統計 house-keeping 工具使用情況
    const housekeepingUsage = stats.toolUsage.filter(t =>
      ["memory", "todo", "skill_manage", "session_search"].includes(t.tool)
    );

    if (housekeepingUsage.length > 0) {
      await logInfo(`House-keeping tools used in session`, { housekeepingUsage });
    }

    // 5. 清理舊記錄（可選優化）
    await cleanupOldRecords(directory, config.archiveThresholdDays);

    await logInfo(`Maintenance completed for session ${sessionID}`);

  } catch (error) {
    await logError(`Error during maintenance for session ${sessionID}`, error);
  }
}

/**
 * 清理過期記錄
 */
async function cleanupOldRecords(directory: string, thresholdDays: number, client?: any): Promise<void> {
  // 實現邏輯：刪除超過閾值的舊記錄文件
  const threshold = thresholdDays * 24 * 60 * 60 * 1000;
  const now = Date.now();

  // 這裡可以擴展為實際的文件清理邏輯
  // 使用結構化日誌或後備方案
  if (client?.app?.log) {
    await client.app.log({
      service: "housekeeping",
      level: "info",
      message: `Would clean up records older than ${thresholdDays} days`,
      extra: { thresholdDays }
    });
    // No fallback logging to avoid console.log interference with TUI
  }
}