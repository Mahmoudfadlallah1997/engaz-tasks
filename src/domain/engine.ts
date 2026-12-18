import { isDueOn } from './recurrence.ts';
import type { DateKey, Execution, TaskDef } from './types.ts';

export function execKey(taskId: string, date: DateKey): string {
  return `${taskId}|${date}`;
}

/** ينشئ سجل تنفيذ بنسخة من بيانات المهمة الحالية (لقطة وقت الإنشاء) */
export function newExecution(task: TaskDef, date: DateKey, categoryName: string, carriedFrom: DateKey | null = null): Execution {
  return {
    key: execKey(task.id, date),
    taskId: task.id,
    date,
    status: 'pending',
    title: task.title,
    priority: task.priority,
    categoryId: task.categoryId,
    categoryName,
    order: task.order,
    completedAt: null,
    postponedTo: null,
    postponedAt: null,
    carriedFrom,
  };
}

/** هل المهمة لازم يتعمل لها سجل في هذا اليوم؟ */
export function shouldTrack(task: TaskDef, date: DateKey): boolean {
  return date >= task.trackFrom && isDueOn(task, date);
}

/** السجلات الناقصة ليوم معين — بتتجاهل أي سجل موجود فعلًا فمفيش تكرار أبدًا */
export function missingForDate(
  tasks: Iterable<TaskDef>,
  date: DateKey,
  existing: { has(key: string): boolean },
  categoryName: (id: string) => string,
): Execution[] {
  const out: Execution[] = [];
  for (const t of tasks) {
    if (!shouldTrack(t, date)) continue;
    if (existing.has(execKey(t.id, date))) continue;
    out.push(newExecution(t, date, categoryName(t.categoryId)));
  }
  return out;
}
