/**
 * Todo Storage - 待辦事項的存儲實現
 */

import { promises as fs } from "fs";
import { join } from "path";

interface Todo {
  id: string;
  title: string;
  priority: "high" | "medium" | "low";
  description: string;
  completed: boolean;
  sessionID: string;
  createdAt: number;
  completedAt: number | null;
}

/**
 * 讀取待辦事項
 */
export async function readTodos(
  directory: string,
  sessionID: string,
  status: "all" | "pending" | "completed" = "all",
  priority: "all" | "high" | "medium" | "low" = "all",
  limit: number = 50
): Promise<Todo[]> {
  const todosDir = join(directory, ".opencode", "housekeeping", "todos");
  const filePath = join(todosDir, `${sessionID}.json`);

  try {
    const content = await fs.readFile(filePath, "utf-8");
    let todos: Todo[] = JSON.parse(content);

    // 過濾 status
    if (status === "pending") {
      todos = todos.filter(t => !t.completed);
    } else if (status === "completed") {
      todos = todos.filter(t => t.completed);
    }

    // 過濾 priority
    if (priority !== "all") {
      todos = todos.filter(t => t.priority === priority);
    }

    // 按優先級和創建時間排序
    const priorityOrder = { high: 0, medium: 1, low: 2 };
    todos.sort((a, b) => {
      // 未完成的優先
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      // 相同優先級按創建時間
      if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
        return priorityOrder[a.priority] - priorityOrder[b.priority];
      }
      return b.createdAt - a.createdAt;
    });

    return todos.slice(0, limit);
  } catch {
    return [];
  }
}

/**
 * 寫入待辦事項
 */
export async function writeTodo(directory: string, todo: Todo): Promise<void> {
  const todosDir = join(directory, ".opencode", "housekeeping", "todos");

  // 確保目錄存在
  await fs.mkdir(todosDir, { recursive: true });

  const filePath = join(todosDir, `${todo.sessionID}.json`);

  let todos: Todo[] = [];

  try {
    const content = await fs.readFile(filePath, "utf-8");
    todos = JSON.parse(content);
  } catch {
    // 文件不存在
  }

  // 添加新待辦
  todos.push(todo);

  await fs.writeFile(filePath, JSON.stringify(todos, null, 2));
}

/**
 * 完成待辦事項
 */
export async function completeTodo(
  directory: string,
  id: string
): Promise<boolean> {
  const todosDir = join(directory, ".opencode", "housekeeping", "todos");

  // 搜尋所有 session 的待辦
  try {
    const files = await fs.readdir(todosDir);

    for (const file of files) {
      if (!file.endsWith(".json")) continue;

      const filePath = join(todosDir, file);
      const content = await fs.readFile(filePath, "utf-8");
      let todos: Todo[] = JSON.parse(content);

      const todoIndex = todos.findIndex(t => t.id === id);

      if (todoIndex >= 0) {
        todos[todoIndex].completed = true;
        todos[todoIndex].completedAt = Date.now();
        await fs.writeFile(filePath, JSON.stringify(todos, null, 2));
        return true;
      }
    }
  } catch {
    // 發生錯誤
  }

  return false;
}

/**
 * 刪除待辦事項
 */
export async function deleteTodo(
  directory: string,
  id: string
): Promise<boolean> {
  const todosDir = join(directory, ".opencode", "housekeeping", "todos");

  try {
    const files = await fs.readdir(todosDir);

    for (const file of files) {
      if (!file.endsWith(".json")) continue;

      const filePath = join(todosDir, file);
      const content = await fs.readFile(filePath, "utf-8");
      let todos: Todo[] = JSON.parse(content);

      const filteredTodos = todos.filter(t => t.id !== id);

      if (filteredTodos.length !== todos.length) {
        await fs.writeFile(filePath, JSON.stringify(filteredTodos, null, 2));
        return true;
      }
    }
  } catch {
    // 發生錯誤
  }

  return false;
}

/**
 * 更新待辦事項
 */
export async function updateTodo(
  directory: string,
  id: string,
  updates: {
    title?: string;
    priority?: "high" | "medium" | "low";
    description?: string;
  }
): Promise<boolean> {
  const todosDir = join(directory, ".opencode", "housekeeping", "todos");

  try {
    const files = await fs.readdir(todosDir);

    for (const file of files) {
      if (!file.endsWith(".json")) continue;

      const filePath = join(todosDir, file);
      const content = await fs.readFile(filePath, "utf-8");
      let todos: Todo[] = JSON.parse(content);

      const todoIndex = todos.findIndex(t => t.id === id);

      if (todoIndex >= 0) {
        if (updates.title !== undefined) todos[todoIndex].title = updates.title;
        if (updates.priority !== undefined) todos[todoIndex].priority = updates.priority;
        if (updates.description !== undefined) todos[todoIndex].description = updates.description;

        await fs.writeFile(filePath, JSON.stringify(todos, null, 2));
        return true;
      }
    }
  } catch {
    // 發生錯誤
  }

  return false;
}