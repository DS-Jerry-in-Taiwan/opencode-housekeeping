/**
 * Memory Tools - 長期記憶的讀寫功能
 */

import { tool, type ToolDefinition } from "@opencode-ai/plugin/tool";
import { readMemory, writeMemory, listMemories, deleteMemory, searchMemories } from "../storage/memory.js";

export function getMemoryTools(): Record<string, ToolDefinition> {
  return {
    /**
     * 讀取長期記憶
     */
    "memory.read": tool({
      description: "Read from long-term memory. Use this to retrieve stored information, past decisions, or context from previous sessions.",
      args: {
        key: tool.schema.string().describe("The memory key to retrieve"),
      },
      async execute(args, context) {
        try {
          const result = await readMemory(context.directory, args.key);

          if (result === null) {
            return JSON.stringify({
              success: false,
              message: `Memory key "${args.key}" not found`,
              key: args.key
            });
          }

          return JSON.stringify({
            success: true,
            key: args.key,
            value: result.value,
            createdAt: result.createdAt,
            updatedAt: result.updatedAt
          });
        } catch (error) {
          return JSON.stringify({
            success: false,
            message: `Error reading memory: ${error instanceof Error ? error.message : String(error)}`
          });
        }
      }
    }),

    /**
     * 寫入長期記憶
     */
    "memory.write": tool({
      description: "Write to long-term memory. Use this to store important information, decisions, or context that should persist across sessions.",
      args: {
        key: tool.schema.string().describe("The memory key (use snake_case or kebab-case)"),
        value: tool.schema.string().describe("The value to store"),
        category: tool.schema.enum(["general", "decision", "context", "config", "todo"]).optional().describe("Memory category"),
      },
      async execute(args, context) {
        try {
          await writeMemory(context.directory, args.key, args.value, args.category || "general");

          return JSON.stringify({
            success: true,
            message: `Memory "${args.key}" stored successfully`,
            key: args.key,
            category: args.category || "general"
          });
        } catch (error) {
          return JSON.stringify({
            success: false,
            message: `Error writing memory: ${error instanceof Error ? error.message : String(error)}`
          });
        }
      }
    }),

    /**
     * 列出所有記憶
     */
    "memory.list": tool({
      description: "List all stored memories. Returns keys and metadata without values.",
      args: {
        category: tool.schema.enum(["general", "decision", "context", "config", "todo"]).optional().describe("Filter by category"),
        limit: tool.schema.number().optional().describe("Maximum number of items to return"),
      },
      async execute(args, context) {
        try {
          const memories = await listMemories(context.directory, args.category, args.limit || 50);

          return JSON.stringify({
            success: true,
            count: memories.length,
            memories: memories.map(m => ({
              key: m.key,
              category: m.category,
              createdAt: m.createdAt,
              updatedAt: m.updatedAt
            }))
          });
        } catch (error) {
          return JSON.stringify({
            success: false,
            message: `Error listing memories: ${error instanceof Error ? error.message : String(error)}`
          });
        }
      }
    }),

    /**
     * 刪除記憶
     */
    "memory.delete": tool({
      description: "Delete a memory by key.",
      args: {
        key: tool.schema.string().describe("The memory key to delete"),
      },
      async execute(args, context) {
        try {
          const { deleteMemory } = await import("../storage/memory.js");
          const deleted = await deleteMemory(context.directory, args.key);

          if (deleted) {
            return JSON.stringify({
              success: true,
              message: `Memory "${args.key}" deleted`,
              key: args.key
            });
          } else {
            return JSON.stringify({
              success: false,
              message: `Memory key "${args.key}" not found`,
              key: args.key
            });
          }
        } catch (error) {
          return JSON.stringify({
            success: false,
            message: `Error deleting memory: ${error instanceof Error ? error.message : String(error)}`
          });
        }
      }
    }),

    /**
     * 搜尋記憶 (by content)
     */
    "memory.search": tool({
      description: "Search memories by content keywords. Use this when you need to find relevant information but don't know the exact memory key. Returns memories ranked by relevance with truncated values.",
      args: {
        query: tool.schema.string().describe("Search keywords (space-separated)"),
        category: tool.schema.enum(["general", "decision", "context", "config", "todo"]).optional().describe("Filter by category"),
        maxResults: tool.schema.number().optional().describe("Maximum number of results (default 10)"),
        maxTokens: tool.schema.number().optional().describe("Maximum total tokens for all results (default 2000)"),
      },
      async execute(args, context) {
        try {
          const results = await searchMemories(context.directory, {
            query: args.query,
            category: args.category,
            maxResults: args.maxResults || 10,
            maxTokens: args.maxTokens || 2000,
          });

          if (results.length === 0) {
            return JSON.stringify({
              success: true,
              count: 0,
              message: `No memories found matching "${args.query}"`,
              results: [],
            });
          }

          return JSON.stringify({
            success: true,
            count: results.length,
            query: args.query,
            results: results.map(r => ({
              key: r.key,
              value: r.value,
              category: r.category,
              score: r.score,
              createdAt: r.createdAt,
              updatedAt: r.updatedAt,
              truncated: r.truncated,
            })),
          });
        } catch (error) {
          return JSON.stringify({
            success: false,
            message: `Error searching memories: ${error instanceof Error ? error.message : String(error)}`,
          });
        }
      }
    })
  };
}