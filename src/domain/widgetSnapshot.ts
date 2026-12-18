import { addDays, formatLong } from './dates.ts';
import { execKey, shouldTrack } from './engine.ts';
import { calcPercent } from './stats.ts';
import type { DateKey, Execution, TaskDef } from './types.ts';

// لقطة بيانات للـ Widget: الحساب كله هنا (TypeScript) والـ Kotlin بيقرا بس.
// بنحسب أيام قدّام عشان الـ Widget تعرض مهام اليوم الجديد حتى لو التطبيق ماتفتحش.

export interface WidgetTask {
  key: string;
  title: string;
  priority: 'high' | 'medium' | 'low';
  done: boolean;
}

export interface WidgetDay {
  date: DateKey;
  label: string;
  /** إجمالي المستحق (يشمل المؤجل) */
  total: number;
  /** percentByDone[k] = نسبة الإنجاز لما يبقى k مهمة مكتملة — محسوبة هنا فقط */
  percentByDone: number[];
  tasks: WidgetTask[];
}

export interface WidgetSnapshot {
  version: 1;
  generatedAt: string;
  days: Record<DateKey, WidgetDay>;
}

export const WIDGET_DAYS_AHEAD = 14;

interface Row {
  key: string;
  title: string;
  priority: WidgetTask['priority'];
  status: Execution['status'];
  order: number;
}

export function buildWidgetSnapshot(
  tasks: readonly TaskDef[],
  executions: readonly Execution[],
  today: DateKey,
  generatedAt: string,
  daysAhead: number = WIDGET_DAYS_AHEAD,
): WidgetSnapshot {
  const byDate = new Map<DateKey, Execution[]>();
  const have = new Set<string>();
  for (const e of executions) {
    have.add(e.key);
    if (e.date < today || e.date > addDays(today, daysAhead)) continue;
    const l = byDate.get(e.date);
    if (l) l.push(e);
    else byDate.set(e.date, [e]);
  }

  const days: Record<DateKey, WidgetDay> = {};
  for (let i = 0; i <= daysAhead; i++) {
    const date = addDays(today, i);
    const rows: Row[] = (byDate.get(date) ?? []).map((e) => ({
      key: e.key,
      title: e.title,
      priority: e.priority,
      status: e.status,
      order: e.order,
    }));
    // أيام لم تُنشأ سجلاتها بعد: نحسبها بنفس قاعدة التكرار
    if (i > 0) {
      for (const t of tasks) {
        const key = execKey(t.id, date);
        if (!have.has(key) && shouldTrack(t, date)) {
          rows.push({ key, title: t.title, priority: t.priority, status: 'pending', order: t.order });
        }
      }
    }
    rows.sort((a, b) => a.order - b.order);
    const total = rows.length;
    const percentByDone: number[] = [];
    for (let k = 0; k <= total; k++) percentByDone.push(calcPercent(k, total) ?? 0);
    days[date] = {
      date,
      label: formatLong(date),
      total,
      percentByDone,
      tasks: rows
        .filter((r) => r.status !== 'postponed')
        .map((r) => ({ key: r.key, title: r.title, priority: r.priority, done: r.status === 'done' })),
    };
  }
  return { version: 1, generatedAt, days };
}

export interface WidgetAction {
  key: string;
  done: boolean;
  at: string;
}
