/**
 * Bridge Module - 統一的記憶存取介面
 *
 * 整合本地 Housekeeping 與雲端 Supermemory，提供：
 * - MemoryAdapter: 統一 CRUD 操作介面
 * - SupermemoryAdapter: Supermemory SDK 包裝
 * - SyncManager: 雙向同步核心
 * - SyncQueue: 同步任務佇列
 * - DiffDetector: 差異檢測器
 */

// Supermemory 模組
export { SupermemoryAdapter, createSupermemoryAdapter } from "./supermemory-adapter.js";
export type { AddParams as SupermemoryAddParams, SearchParams as SupermemorySearchParams, MemoryResult } from "./supermemory-adapter.js";

// MemoryAdapter 模組
export { MemoryAdapter, createMemoryAdapter } from "./memory-adapter.js";
export type { UnifiedMemoryResult, AddParams, SearchParams, AddResult, DeleteResult } from "./memory-adapter.js";

// Sync 模組
export { SyncManager, createSyncManager } from "./sync-manager.js";
export type { SyncManagerOptions } from "./sync-manager.js";
export { SyncQueue } from "./sync-queue.js";
export { DiffDetector } from "./diff-detector.js";
export type { DiffResult } from "./diff-detector.js";

// Re-export sync types
export { SyncStatus, SyncDirection } from "../types/sync.js";
export type { SyncConfig, SyncTask, SyncResult } from "../types/sync.js";