import { addDays, daysInMonth, startOfWeek, toKey, weekday } from './dates.ts';
import { dayStats, groupByDate } from './stats.ts';
import type { DateKey, Execution } from './types.ts';

/** 0 = لا توجد بيانات، 1 = منخفض، 2 = متوسط، 3 = مرتفع، 4 = كامل */
export type Level = 0 | 1 | 2 | 3 | 4;

export function levelFor(percent: number | null): Level {
  if (percent === null) return 0;
  if (percent >= 100) return 4;
  if (percent >= 67) return 3;
  if (percent >= 34) return 2;
  return 1;
}

export interface CalendarCell {
  date: DateKey;
  inMonth: boolean;
  isToday: boolean;
  isFuture: boolean;
  total: number;
  done: number;
  percent: number | null;
  level: Level;
}

/** شبكة شهر كاملة (أسابيع × 7) مبنية على سجلات التنفيذ الحقيقية فقط */
export function monthGrid(
  executions: readonly Execution[],
  year: number,
  month: number,
  weekStart: number,
  today: DateKey,
): CalendarCell[][] {
  const byDate = groupByDate(executions);
  const first = toKey(year, month, 1);
  const last = toKey(year, month, daysInMonth(year, month));
  const gridStart = startOfWeek(first, weekStart);
  const weeks: CalendarCell[][] = [];
  let cursor = gridStart;
  while (cursor <= last || weekday(cursor) !== weekStart) {
    const week: CalendarCell[] = [];
    for (let i = 0; i < 7; i++) {
      const date = cursor;
      const isFuture = date > today;
      const list = isFuture ? [] : byDate.get(date) ?? [];
      const s = dayStats(list);
      week.push({
        date,
        inMonth: date >= first && date <= last,
        isToday: date === today,
        isFuture,
        total: s.total,
        done: s.done,
        percent: s.percent,
        level: levelFor(s.percent),
      });
      cursor = addDays(cursor, 1);
    }
    weeks.push(week);
    if (cursor > last && weekday(cursor) === weekStart) break;
  }
  return weeks;
}
