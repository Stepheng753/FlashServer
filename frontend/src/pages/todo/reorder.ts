import type { Task } from './types';

/**
 * Moves a task into `category`, placed before `beforeId` (or at the end of that column).
 * Returns the same array when nothing would change.
 */
export function moveTask(tasks: Task[], id: number, category: string, beforeId: number | null): Task[] {
  const moving = tasks.find((t) => t.id === id);
  if (!moving || beforeId === id) return tasks;
  const column = tasks.filter((t) => t.category === category);
  const at = column.findIndex((t) => t.id === id);
  if (at >= 0 && (column[at + 1]?.id ?? null) === beforeId) return tasks;
  const rest = tasks.filter((t) => t.id !== id);
  const index = beforeId === null ? rest.length : rest.findIndex((t) => t.id === beforeId);
  rest.splice(index < 0 ? rest.length : index, 0, { ...moving, category });
  return rest;
}

/** Moves the category called `name` before or after the one called `target`. */
export function moveCategory<T extends { name: string }>(list: T[], name: string, target: string, before: boolean): T[] {
  const moving = list.find((c) => c.name === name);
  if (!moving || name === target) return list;
  const rest = list.filter((c) => c.name !== name);
  rest.splice(rest.findIndex((c) => c.name === target) + (before ? 0 : 1), 0, moving);
  return rest.every((c, i) => c === list[i]) ? list : rest;
}
