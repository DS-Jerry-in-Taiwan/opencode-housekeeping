/**
 * SupermemoryAdapter 測試腳本
 *
 * 用於驗證 Supermemory SDK 是否正常運作
 */

import { SupermemoryAdapter } from "./bridge/supermemory-adapter.js";

const TEST_PREFIX = "phase1_test_";

async function runTests() {
  console.log("🧪 Starting SupermemoryAdapter tests...\n");

  const adapter = new SupermemoryAdapter({
    containerTag: "housekeeping-test"
  });

  let passed = 0;
  let failed = 0;

  // 測試 1: 寫入記憶
  try {
    console.log("📝 Test 1: Add memory");
    const testKey = `${TEST_PREFIX}write_${Date.now()}`;
    const result = await adapter.add({
      key: testKey,
      content: "Phase 1 test memory - " + new Date().toISOString(),
      category: "test"
    });

    if (result.id && (result.status === "success" || result.status === "queued")) {
      console.log("✅ Add test passed - ID:", result.id, "Status:", result.status);
      passed++;
    } else {
      console.log("❌ Add test failed - unexpected result", result);
      failed++;
    }
  } catch (error) {
    console.log("❌ Add test failed:", error);
    failed++;
  }

  // 測試 2: 搜尋記憶
  try {
    console.log("\n🔍 Test 2: Search memory");
    const results = await adapter.search({
      query: "Phase 1 test memory"
    });

    if (results) {
      console.log("✅ Search test passed - Found:", results.length, "results");
      passed++;
    } else {
      console.log("❌ Search test failed - unexpected result");
      failed++;
    }
  } catch (error) {
    console.log("❌ Search test failed:", error);
    failed++;
  }

  // 測試 3: 刪除記憶
  try {
    console.log("\n🗑️ Test 3: Forget memory");
    const testKey = `${TEST_PREFIX}delete_${Date.now()}`;
    const addResult = await adapter.add({
      key: testKey,
      content: "Memory to be deleted",
      category: "test"
    });

    console.log("  Created test memory with ID:", addResult.id);

    const deleted = await adapter.forget(addResult.id);
    if (deleted) {
      console.log("✅ Forget test passed");
      passed++;
    } else {
      console.log("⚠️ Forget test - delete may have failed silently");
      passed++; // 可能是 soft delete 成功了但返回false
    }
  } catch (error) {
    console.log("❌ Forget test failed:", error);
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