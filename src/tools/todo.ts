/**
 * Todo Tools - 待辦事項管理功能
 */

import { tool, type ToolDefinition } from "@opencode-ai/plugin/tool";
import { readTodos, writeTodo, completeTodo, deleteTodo, updateTodo } from "../storage/todo.js";

export function getTodoTools(): Record<string, ToolDefinition> {
  return {
    /**
     * 列出所有待辦事項
     */
    "todo.list": tool({
      description: "List all todo items for the current session or all sessions.",
      args: {
        sessionID: tool.schema.string().optional().describe("Filter by session ID"),
        status: tool.schema.enum(["all", "pending", "completed"]).optional().describe("Filter by status"),
        priority: tool.schema.enum(["all", "high", "medium", "low"]).optional().describe("Filter by priority"),
        limit: tool.schema.number().optional().describe("Maximum number of items to return"),
      },
      async execute(args, context) {
        try {
          const todos = await readTodos(
            context.directory,
            args.sessionID || context.sessionID,
            args.status || "all",
            args.priority || "all",
            args.limit || 50
          );

          // 格式化輸出
          const formattedTodos = todos.map(todo => ({
            id: todo.id,
            title: todo.title,
            priority: todo.priority,
            status: todo.completed ? "completed" : "pending",
            sessionID: todo.sessionID,
            createdAt: todo.createdAt,
            completedAt: todo.completedAt
          }));

          const pendingCount = todos.filter(t => !t.completed).length;
          const completedCount = todos.filter(t => t.completed).length;

          return JSON.stringify({
            success: true,
            total: todos.length,
            pending: pendingCount,
            completed: completedCount,
            todos: formattedTodos
          });
        } catch (error) {
          return JSON.stringify({
            success: false,
            message: `Error listing todos: ${error instanceof Error ? error.message : String(error)}`
          });
        }
      }
    }),

    /**
     * 添加待辦事項
     */
    "todo.add": tool({
      description: "Add a new todo item",
      args: {
        title: tool.schema.string().describe("The todo title"),
        priority: tool.schema.enum(["high", "medium", "low"]).optional().describe("Priority level (default: medium)"),
        description: tool.schema.string().optional().describe("Optional description"),
      },
      async execute(args, context) {
        try {
          const todo = {
            id: generateId(),
            title: args.title,
            priority: args.priority || "medium",
            description: args.description || "",
            completed: false,
            sessionID: context.sessionID,
            createdAt: Date.now(),
            completedAt: null
          };

          await writeTodo(context.directory, todo);

          return JSON.stringify({
            success: true,
            message: "Todo added successfully",
            todo: {
              id: todo.id,
              title: todo.title,
              priority: todo.priority,
              status: "pending"
            }
          });
        } catch (error) {
          return JSON.stringify({
            success: false,
            message: `Error adding todo: ${error instanceof Error ? error.message : String(error)}`
          });
        }
      }
    }),

    /**
     * 完成待辦事項
     */
    "todo.complete": tool({
      description: "Mark a todo item as completed",
      args: {
        id: tool.schema.string().describe("The todo ID to complete"),
      },
      async execute(args, context) {
        try {
          const completed = await completeTodo(context.directory, args.id);

          if (completed) {
            return JSON.stringify({
              success: true,
              message: "Todo marked as completed",
              id: args.id,
              status: "completed"
            });
          } else {
            return JSON.stringify({
              success: false,
              message: `Todo ID "${args.id}" not found`,
              id: args.id
            });
          }
        } catch (error) {
          return JSON.stringify({
            success: false,
            message: `Error completing todo: ${error instanceof Error ? error.message : String(error)}`
          });
        }
      }
    }),

    /**
     * 刪除待辦事項
     */
    "todo.delete": tool({
      description: "Delete a todo item",
      args: {
        id: tool.schema.string().describe("The todo ID to delete"),
      },
      async execute(args, context) {
        try {
          const deleted = await deleteTodo(context.directory, args.id);

          if (deleted) {
            return JSON.stringify({
              success: true,
              message: "Todo deleted",
              id: args.id
            });
          } else {
            return JSON.stringify({
              success: false,
              message: `Todo ID "${args.id}" not found`,
              id: args.id
            });
          }
        } catch (error) {
          return JSON.stringify({
            success: false,
            message: `Error deleting todo: ${error instanceof Error ? error.message : String(error)}`
          });
        }
      }
    }),

    /**
     * 更新待辦事項
     */
    "todo.update": tool({
      description: "Update an existing todo item",
      args: {
        id: tool.schema.string().describe("The todo ID to update"),
        title: tool.schema.string().optional().describe("New title"),
        priority: tool.schema.enum(["high", "medium", "low"]).optional().describe("New priority"),
        description: tool.schema.string().optional().describe("New description"),
      },
      async execute(args, context) {
        try {
          const { updateTodo } = await import("../storage/todo.js");
          const updated = await updateTodo(context.directory, args.id, {
            title: args.title,
            priority: args.priority,
            description: args.description
          });

          if (updated) {
            return JSON.stringify({
              success: true,
              message: "Todo updated",
              id: args.id
            });
          } else {
            return JSON.stringify({
              success: false,
              message: `Todo ID "${args.id}" not found`,
              id: args.id
            });
          }
        } catch (error) {
          return JSON.stringify({
            success: false,
            message: `Error updating todo: ${error instanceof Error ? error.message : String(error)}`
          });
        }
      }
    })
  };
}

/**
 * 生成唯一 ID
 */
function generateId(): string {
  return `todo_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}