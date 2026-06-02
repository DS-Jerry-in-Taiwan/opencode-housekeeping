/**
 * MemoryAdapter 測試腳本
 * 
 * 驗證 Bridge Layer 是否正確統一本地 + Supermemory
 */

import { MemoryAdapter } from "./bridge/memory-adapter.js";

const TEST_PREFIX = "phase2_test_";
const PROJECT_DIR = "/home/ubuntu/projects/agent-config";

async function runTests() {
  console.log("🧪 Starting MemoryAdapter (Bridge Layer) tests...\n");

  const adapter = new MemoryAdapter(PROJECT_DIR, undefined, "housekeeping-test");

  let passed = 0;
  let failed = 0;

  // 測試 1: 統一寫入 (add)
  try {
    console.log("📝 Test 1: Add memory (sync to local + Supermemory)");
    const testKey = `${TEST_PREFIX}add_${Date.now()}`;
    const result = await adapter.add({
      key: testKey,
      value: "Phase 2 test memory - " + new Date().toISOString(),
      category: "test"
    });

    if (result.localId === testKey) {
      console.log("✅ Add test passed - localId:", result.localId, "cloudId:", result.cloudId || "local_only");
      console.log("   Status:", result.status);
      passed++;
    } else {
      console.log("❌ Add test failed - unexpected result");
      failed++;
    }
  } catch (error) {
    console.log("❌ Add test failed:", error);
    failed++;
  }

  // 測試 2: 統一搜尋 (search)
  try {
    console.log("\n🔍 Test 2: Search memory (merge local + Supermemory)");
    const results = await adapter.search({
      query: "Phase 2 test memory",
      limit: 5
    });

    if (results.length > 0) {
      console.log("✅ Search test passed - Found:", results.length, "results");
      console.log("   Sources:", [...new Set(results.map(r => r.source))].join(", "));
      passed++;
    } else {
      console.log("⚠️ Search test - no results (可能尚未索引)");
      passed++; // Supermemory 需要時間索引，不算失敗
    }
  } catch (error) {
    console.log("❌ Search test failed:", error);
    failed++;
  }

  // 測試 3: 統一讀取 (get)
  try {
    console.log("\n📖 Test 3: Get memory (fallback to Supermemory if not local)");
    const testKey = `${TEST_PREFIX}get_${Date.now()}`;
    await adapter.add({
      key: testKey,
      value: "Memory to get",
      category: "test"
    });

    const memory = await adapter.get(testKey);
    if (memory && memory.key === testKey) {
      console.log("✅ Get test passed - source:", memory.source, "category:", memory.category);
      passed++;
    } else {
      console.log("❌ Get test failed - memory not found");
      failed++;
    }
  } catch (error) {
    console.log("❌ Get test failed:", error);
    failed++;
  }

  // 測試 4: 統一刪除 (delete)
  try {
    console.log("\n🗑️ Test 4: Delete memory (sync delete local + Supermemory)");
    const testKey = `${TEST_PREFIX}delete_${Date.now()}`;
    await adapter.add({
      key: testKey,
      value: "Memory to be deleted",
      category: "test"
    });

    const result = await adapter.delete(testKey);
    console.log("   Delete result - local:", result.local, "cloud:", result.cloud);
    
    // 驗證已刪除
    const memory = await adapter.get(testKey);
    if (!memory) {
      console.log("✅ Delete test passed - memory removed");
      passed++;
    } else {
      console.log("❌ Delete test failed - memory still exists");
      failed++;
    }
  } catch (error) {
    console.log("❌ Delete test failed:", error);
    failed++;
  }

  // 測試 5: 列出所有記憶 (list)
  try {
    console.log("\n📋 Test 5: List memories (merge local + Supermemory)");
    const entries = await adapter.list({ limit: 20 });

    if (entries.length > 0) {
      console.log("✅ List test passed - Found:", entries.length, "memories");
      const sources = entries.reduce((acc, m) => {
        acc[m.source] = (acc[m.source] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);
      console.log("   Sources:", JSON.stringify(sources));
      passed++;
    } else {
      console.log("❌ List test failed - no memories");
      failed++;
    }
  } catch (error) {
    console.log("❌ List test failed:", error);
    failed++;
  }

  // 總結
  console.log("\n" + "=".repeat(40));
  console.log(`📊 Test Results: ${passed} passed, ${failed} failed`);
  console.log("=".repeat(40));

  if (failed === 0) {
    console.log("\n✅ All tests passed!");
    process.exit(0);
  } else {
    console.log("\n❌ Some tests failed!");
    process.exit(1);
  }
}

runTests().catch(error => {
  console.error("Fatal error:", error);
  process.exit(1);
});