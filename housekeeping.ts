import type { Plugin, Hooks } from "@opencode-ai/plugin";

export const HousekeepingPlugin: Plugin = async (input, _options) => {
  // 延遲導入避免循環依賴
  const { handleToolExecuteBefore, getHousekeepingTools } = await import("./src/hooks/toolExecute.js");
  const { handleToolExecuteAfter } = await import("./src/hooks/toolExecute.js");
  const { handleSessionIdle } = await import("./src/hooks/sessionIdle.js");
  const { getMemoryTools } = await import("./src/tools/memory.js");
  const { getTodoTools } = await import("./src/tools/todo.js");
  const { initStorage } = await import("./src/storage/record.js");
  const { handleSystemTransform } = await import("./src/hooks/systemTransform.js");
  const { handleSessionCompacting } = await import("./src/hooks/compacting.js");

  // 從 PluginInput 解構 client 與 directory
  const { client, directory } = input;

    // 初始化存儲目錄
    await initStorage(directory, client);

    return {
      // 監聽事件
      event: async ({ event }) => {
        if (event.type === "session.idle") {
          await handleSessionIdle(event.properties.sessionID, directory, client);
        }
      },

      // 自定義工具
      tool: {
        ...getMemoryTools(),
        ...getTodoTools()
      },

      // 工具執行前 - 記錄即將執行的工具（無法添加 metadata）
      "tool.execute.before": async (toolInput, output) => {
        await handleToolExecuteBefore(toolInput, output, client);
      },

      // 工具執行後 - 記錄執行結果並添加 _housekeeping 標記
      "tool.execute.after": async (toolInput, output) => {
        await handleToolExecuteAfter(toolInput, output, directory, client);
      },

      // ⭐ 每次 LLM call 前注入記憶
      "experimental.chat.system.transform": async (input, output) => {
        await handleSystemTransform(input.sessionID, directory, output, undefined, client);
      },

      // 對話壓縮時自動摘要寫入記憶
      "experimental.session.compacting": async (input, output) => {
        await handleSessionCompacting(input.sessionID, directory, output, undefined, client);
      },
    } as Hooks;
};

export default HousekeepingPlugin;