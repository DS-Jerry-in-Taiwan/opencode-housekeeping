/**
 * Memory Search Engine - 關鍵詞檢索 + 相關度排序 + Token 預算
 */

export interface SearchOptions {
  /** 搜尋關鍵詞 (以空白分隔) */
  query: string;
  /** 過濾分類 */
  category?: string;
  /** 返回上限 (預設 10) */
  maxResults?: number;
  /** 所有結果的 token 總量上限 (預設 2000) */
  maxTokens?: number;
}

export interface SearchResult {
  key: string;
  value: string;
  category: string;
  /** 相關度分數 0.0 ~ 1.0 */
  score: number;
  createdAt: number;
  updatedAt: number;
  /** value 是否被截斷 */
  truncated: boolean;
}

interface ScoredMemory {
  memory: { key: string; value: string; category: string; createdAt: number; updatedAt: number };
  score: number;
}

/**
 * 粗略估算 token 數 (字元數 / 4)
 * 適用於英文 + CJK 混合的粗略控制
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/**
 * 根據 token 上限截斷字串，保留完整句子
 */
export function truncateByTokens(text: string, maxTokens: number): { text: string; truncated: boolean } {
  const estimated = estimateTokens(text);
  if (estimated <= maxTokens) return { text, truncated: false };

  // 粗略按比例截斷，保留最後完整句子邊界
  const ratio = maxTokens / estimated;
  const truncateLen = Math.floor(text.length * ratio);

  // 找最後的句號/換行做為截斷點
  let cutPoint = text.lastIndexOf(".", truncateLen);
  if (cutPoint < truncateLen * 0.5) cutPoint = text.lastIndexOf("\n", truncateLen);
  if (cutPoint < truncateLen * 0.5) cutPoint = text.lastIndexOf(" ", truncateLen);
  if (cutPoint < truncateLen * 0.3) cutPoint = truncateLen;

  return { text: text.slice(0, cutPoint + 1) + "...", truncated: true };
}

// ──────────────────────────────────────
// 關鍵詞匹配與評分
// ──────────────────────────────────────

/**
 * 將查詢字串拆為關鍵詞陣列 (去除空白、轉小寫)
 */
function tokenizeQuery(query: string): string[] {
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(t => t.length > 0);
}

/**
 * 計算單筆記憶與查詢的相關度分數
 *
 * 評分策略:
 *   1.0  - key 完全匹配查詢
 *   0.8  - key 包含任一關鍵詞
 *   0.6  - category 匹配 + value 包含關鍵詞
 *   0.4  - value 包含關鍵詞
 *   0.2  - recency bonus (7天內更新 +0.2)
 *   0.0  - 無匹配
 */
function calculateScore(
  key: string,
  value: string,
  category: string,
  updatedAt: number,
  keywords: string[],
  queryLower: string
): number {
  const keyLower = key.toLowerCase();
  const valueLower = value.toLowerCase();
  let baseScore = 0;

  // Exact key match (最高分)
  if (keyLower === queryLower) {
    baseScore = 1.0;
  }
  // Key contains keyword
  else if (keywords.some(kw => keyLower.includes(kw))) {
    baseScore = 0.8;
  }
  // Value contains keyword
  else if (keywords.some(kw => valueLower.includes(kw))) {
    baseScore = 0.4;
  }

  if (baseScore === 0) return 0;

  // Recency bonus: 7 天內更新 +0.2
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  if (updatedAt > sevenDaysAgo) {
    baseScore += 0.2;
  }

  // 封頂 1.0
  return Math.min(baseScore, 1.0);
}

/**
 * 對 ScoredMemory 陣列排序與截斷
 */
function rankAndTruncate(
  scored: ScoredMemory[],
  maxResults: number,
  maxTokens: number
): SearchResult[] {
  // 按分數降冪，同分按 updatedAt 降冪
  scored.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    return b.memory.updatedAt - a.memory.updatedAt;
  });

  const results: SearchResult[] = [];
  let tokenBudget = maxTokens;

  for (const item of scored) {
    if (results.length >= maxResults) break;
    if (tokenBudget <= 0) break;

    const { text, truncated } = truncateByTokens(item.memory.value, tokenBudget);

    results.push({
      key: item.memory.key,
      value: text,
      category: item.memory.category,
      score: Math.round(item.score * 100) / 100,
      createdAt: item.memory.createdAt,
      updatedAt: item.memory.updatedAt,
      truncated,
    });

    tokenBudget -= estimateTokens(text);
  }

  return results;
}

/**
 * 主搜尋函式：對一組記憶執行 keyword search
 *
 * @param memories - 要搜尋的記憶陣列 (需含 value)
 * @param options  - 搜尋參數
 * @returns 排序後的 SearchResult[]
 */
export function searchMemoriesInMemory(
  memories: Array<{ key: string; value: string; category: string; createdAt: number; updatedAt: number }>,
  options: SearchOptions
): SearchResult[] {
  const {
    query,
    category,
    maxResults = 10,
    maxTokens = 2000,
  } = options;

  // 空查詢返回空
  if (!query || query.trim().length === 0) return [];

  const keywords = tokenizeQuery(query);
  const queryLower = query.toLowerCase().trim();

  // 過濾 + 評分
  const scored: ScoredMemory[] = [];

  for (const memory of memories) {
    // category 過濾
    if (category && memory.category !== category) continue;

    const score = calculateScore(
      memory.key,
      memory.value,
      memory.category,
      memory.updatedAt,
      keywords,
      queryLower,
    );

    if (score > 0) {
      scored.push({ memory, score });
    }
  }

  return rankAndTruncate(scored, maxResults, maxTokens);
}
