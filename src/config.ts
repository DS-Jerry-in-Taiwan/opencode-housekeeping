/**
 * MemoryConfig - Memory 系統設定
 */

export interface MemoryConfig {
  /** 搜尋結果上限 (預設 10) */
  maxSearchResults: number;
  /** 注入 context 的 token 上限 (預設 2000) */
  maxContextTokens: number;
  /** 單筆記憶 value 的 token 上限 (超過則 truncate，預設 500) */
  maxValueTokens: number;
  /** 啟用自動記憶注入 system prompt (預設 true) */
  enableAutoInject: boolean;
  /** 啟用自動摘要寫入記憶 (預設 true) */
  enableAutoSummarize: boolean;
}

export const DEFAULT_MEMORY_CONFIG: MemoryConfig = {
  maxSearchResults: 10,
  maxContextTokens: 2000,
  maxValueTokens: 500,
  enableAutoInject: true,
  enableAutoSummarize: true,
};

// ============================================================================
// SyncConfig - 同步系統設定
// ============================================================================

/**
 * 同步配置
 */
export interface SyncConfig {
  /** 啟用同步功能 (預設 true) */
  enabled: boolean;
  /** 同步輪詢間隔 (ms，預設 30000) */
  syncInterval: number;
  /** 每批同步數量上限 (預設 20) */
  syncBatchSize: number;
  /** 同步重試次數 (預設 3) */
  syncRetryAttempts: number;
  /** 同步重試間隔 (ms，預設 5000) */
  syncRetryDelay: number;
}

export const DEFAULT_SYNC_CONFIG: SyncConfig = {
  enabled: true,
  syncInterval: 30000,
  syncBatchSize: 20,
  syncRetryAttempts: 3,
  syncRetryDelay: 5000,
};

// DEBUG_MODE - 除錯開關 (預設 true)
export const DEBUG_MODE = true;
