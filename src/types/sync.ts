/**
 * 同步類型定義
 */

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

/** 同步狀態 */
export enum SyncStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

/** 同步操作類型 */
export enum SyncDirection {
  LOCAL_TO_CLOUD = 'local_to_cloud',
  CLOUD_TO_LOCAL = 'cloud_to_local',
}

/** 同步任務 */
export interface SyncTask {
  id: string;
  key: string;
  direction: SyncDirection;
  status: SyncStatus;
  createdAt: number;
  updatedAt: number;
  retryCount: number;
  error?: string;
}

/** 同步結果 */
export interface SyncResult {
  success: boolean;
  localWritten: boolean;
  cloudWritten: boolean;
  syncedKeys: string[];
  failedKeys: string[];
  errors: string[];
}