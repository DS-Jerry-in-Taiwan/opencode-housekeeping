/**
 * DiffDetector - 差異檢測器
 *
 * 負責識別本地和雲端之間的差異，判斷衝突解決策略。
 */

import type { UnifiedMemoryResult } from './memory-adapter.js';

export interface DiffResult {
  /** 本地有、雲端沒有的 key */
  localOnly: string[];
  /** 雲端有、本地沒有的 key */
  cloudOnly: string[];
  /** 兩邊都有但內容不同的 key */
  different: Array<{ key: string; local: UnifiedMemoryResult; cloud: UnifiedMemoryResult }>;
}

export class DiffDetector {
  /**
   * 比較本地和雲端的記憶，找出差異
   *
   * @param local 本地記憶清單
   * @param cloud 雲端記憶清單
   * @returns 差異結果
   */
  detect(local: UnifiedMemoryResult[], cloud: UnifiedMemoryResult[]): DiffResult {
    const localKeys = new Set(local.map(m => m.key));
    const cloudKeys = new Set(cloud.map(m => m.key));

    const localOnly: string[] = [];
    const cloudOnly: string[] = [];
    const different: DiffResult['different'] = [];

    // 找出本地有、雲端沒有的
    for (const key of localKeys) {
      if (!cloudKeys.has(key)) {
        localOnly.push(key);
      }
    }

    // 找出雲端有、本地沒有的
    for (const key of cloudKeys) {
      if (!localKeys.has(key)) {
        cloudOnly.push(key);
      }
    }

    // 找出內容不同的
    for (const localMem of local) {
      const cloudMem = cloud.find(c => c.key === localMem.key);
      if (cloudMem && this.isDifferent(localMem, cloudMem)) {
        different.push({ key: localMem.key, local: localMem, cloud: cloudMem });
      }
    }

    return { localOnly, cloudOnly, different };
  }

  /**
   * 判斷兩筆記憶是否不同
   * 以 updatedAt 為準，較新的保留
   */
  private isDifferent(a: UnifiedMemoryResult, b: UnifiedMemoryResult): boolean {
    // 簡單比較：value 不同或 updatedAt 差異超過 1 秒
    return a.value !== b.value || Math.abs(a.updatedAt - b.updatedAt) > 1000;
  }

  /**
   * 根據 updatedAt 決定保留哪個版本
   * @returns 'local' 或 'cloud'
   */
  resolveConflict(local: UnifiedMemoryResult, cloud: UnifiedMemoryResult): 'local' | 'cloud' {
    return local.updatedAt >= cloud.updatedAt ? 'local' : 'cloud';
  }
}