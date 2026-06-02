/**
 * SyncQueue - 同步任務佇列
 *
 * 管理待同步的任務佇列，支援 enqueue/dequeue/update 操作。
 */

import { SyncStatus, type SyncDirection, type SyncTask } from '../types/sync.js';

export class SyncQueue {
  private queue: Map<string, SyncTask> = new Map();

  /**
   * 加入同步任務
   */
  enqueue(key: string, direction: SyncDirection): SyncTask {
    const id = `sync_${key}_${Date.now()}`;
    const task: SyncTask = {
      id,
      key,
      direction,
      status: SyncStatus.PENDING,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      retryCount: 0,
    };
    this.queue.set(key, task);
    return task;
  }

  /**
   * 取出待處理任務 (依 createdAt 順序)
   */
  dequeue(limit: number): SyncTask[] {
    const tasks = Array.from(this.queue.values())
      .filter(t => t.status === SyncStatus.PENDING)
      .sort((a, b) => a.createdAt - b.createdAt)
      .slice(0, limit);
    return tasks;
  }

  /**
   * 更新任務狀態
   */
  updateTask(key: string, status: SyncStatus, error?: string): void {
    const task = this.queue.get(key);
    if (task) {
      task.status = status;
      task.updatedAt = Date.now();
      if (error) task.error = error;
      if (status === SyncStatus.FAILED) task.retryCount++;
    }
  }

  /**
   * 移除已完成任務
   */
  remove(key: string): void {
    this.queue.delete(key);
  }

  /**
   * 清空佇列
   */
  clear(): void {
    this.queue.clear();
  }

  /**
   * 取得佇列大小
   */
  size(): number {
    return this.queue.size;
  }

  /**
   * 取得指定 key 的任務
   */
  getTask(key: string): SyncTask | undefined {
    return this.queue.get(key);
  }

  /**
   * 檢查 key 是否在佇列中
   */
  has(key: string): boolean {
    return this.queue.has(key);
  }
}