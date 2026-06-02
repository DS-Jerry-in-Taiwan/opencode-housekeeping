/**
 * Tool Execute Hooks - 工具執行前後的處理邏輯
 */

import type { ToolDefinition } from "@opencode-ai/plugin/tool";

type ToolExecuteBeforeInput = {
  tool: string;
  sessionID: string;
  callID: string;
};

type ToolExecuteBeforeOutput = {
  args: any;
  metadata?: Record<string, any>;
};

type ToolExecuteAfterInput = {
  tool: string;
  sessionID: string;
  callID: string;
  args: any;
};

type ToolExecuteAfterOutput = {
  title: string;
  output: string;
  metadata?: Record<string, any>;
};

// House-keeping 工具列表
const HOUSEKEEPING_TOOLS = new Set([
  "memory",
  "todo",
  "skill_manage",
  "session_search"
]);

/**
 * tool.execute.before - 記錄工具即將執行（無法添加 metadata，因為 API 限制）
 * 注意：由於 OpenCode API 限制，無法在 execute.before 中添加 metadata
 */
export function getHousekeepingTools(): Set<string> {
  return HOUSEKEEPING_TOOLS;
}

export async function handleToolExecuteBefore(
  input: ToolExecuteBeforeInput,
  _output: ToolExecuteBeforeOutput,
  client: any
): Promise<void> {
  // 由於 API 限制，無法在這裡添加 metadata
  // 改為在 tool.execute.after 中添加
  if (client?.app?.log) {
    await client.app.log({
      service: "housekeeping",
      level: "info",
      message: `Tool "${input.tool}" is about to execute`,
      extra: { tool: input.tool, sessionID: input.sessionID, callID: input.callID }
    });
  } else {
    // No fallback logging to avoid console.log interference with TUI
  }
}

/**
 * tool.execute.after - 記錄工具執行結果，並添加 _housekeeping 標記
 * 注意：由於 API 限制，_housekeeping 標記在此處添加
 */
export async function handleToolExecuteAfter(
  input: ToolExecuteAfterInput,
  output: ToolExecuteAfterOutput,
  directory: string,
  client: any
): Promise<void> {
  const { recordToolExecution } = await import("../storage/record.js");

  // 在這裡添加 _housekeeping 標記（因為 tool.execute.before 無法添加 metadata）
  if (HOUSEKEEPING_TOOLS.has(input.tool)) {
    output.metadata = output.metadata || {};
    output.metadata._housekeeping = true;
    output.metadata._housekeeping_timestamp = Date.now();
    if (client?.app?.log) {
      await client.app.log({
        service: "housekeeping",
        level: "info",
        message: `Tool "${input.tool}" marked as house-keeping tool`,
        extra: { tool: input.tool, sessionID: input.sessionID, callID: input.callID, timestamp: Date.now() }
      });
    }
    // No fallback logging to avoid console.log interference with TUI
  }

  const record = {
    sessionID: input.sessionID,
    tool: input.tool,
    callID: input.callID,
    args: input.args,
    result: output.output,
    metadata: output.metadata,
    timestamp: Date.now()
  };

  await recordToolExecution(directory, record);
  if (client?.app?.log) {
    await client.app.log({
      service: "housekeeping",
      level: "info",
      message: `Recorded execution of tool "${input.tool}" for session ${input.sessionID}`,
      extra: { tool: input.tool, sessionID: input.sessionID, callID: input.callID }
    });
    // No fallback logging to avoid console.log interference with TUI
  }
}