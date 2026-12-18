import { addDays, addMonths, daysInMonth, eachDay, minKey, monthRange, startOfWeek, toKey } from './dates.ts';
import { average, dayStats, groupByDate, isCommitted } from './stats.ts';
import type { DateKey, Execution } from './types.ts';

// ===== التقارير: كلها بتعتمد على سجلات التنفيذ اليومية فقط =====

export interface DayReport {
  date: DateKey;
  total: number;
  done: number;
  pending: number;
  postponed: number;
  percent: number | null;
  executions: Execution[];
}

export function dayReport(executions: readonly Execution[], date: DateKey): DayReport {
  const list = executions.filter((e) => e.date === date).sort((a, b) => a.order - b.order);
  const s = dayStats(list);
  return { date, total: s.total, done: s.done, pending: s.pending, postponed: s.postponed, percent: s.percent, executions: list };
}

export interface DayPoint {
  date: DateKey;
  total: number;
  done: number;
  percent: number | null;
  exact: number | null;
}

export interface RangeReport {
  from: DateKey;
  to: DateKey;
  total: number;
  done: number;
  pending: number;
  postponed: number;
  avgPercent: number | null;
  daysWithTasks: number;
  committedDays: number;
  best: DayPoint | null;
  worst: DayPoint | null;
  days: DayPoint[];
}

/**
 * تقرير فترة. الأيام بعد "today" مش بتتحسب (ممكن يكون فيها مهام مرحّلة لسه ماجتش).
 */
export function rangeReport(executions: readonly Execution[], from: DateKey, to: DateKey, today: DateKey): RangeReport {
  const byDate = groupByDate(executions);
  const lastCounted = minKey(to, today);
  const days: DayPoint[] = [];
  let total = 0;
  let done = 0;
  let pending = 0;
  let postponed = 0;
  let committedDays = 0;

  for (const d of eachDay(from, to)) {
    const list = d <= lastCounted ? byDate.get(d) ?? [] : [];
    const s = dayStats(list);
    days.push({ date: d, total: s.total, done: s.done, percent: s.percent, exact: s.exact });
    total += s.total;
    done += s.done;
    pending += s.pending;
    postponed += s.postponed;
    if (isCommitted(s)) committedDays++;
  }

  const withTasks = days.filter((p) => p.total > 0);
  let best: DayPoint | null = null;
  let worst: DayPoint | null = null;
  for (const p of withTasks) {
    if (!best || (p.exact ?? 0) > (best.exact ?? 0)) best = p;
    if (!worst || (p.exact ?? 0) < (worst.exact ?? 0)) worst = p;
  }

  const avg = average(withTasks.map((p) => p.exact ?? 0));
  return {
    from,
    to,
    total,
    done,
    pending,
    postponed,
    avgPercent: avg === null ? null : Math.round(avg),
    daysWithTasks: withTasks.length,
    committedDays,
    best,
    worst,
    days,
  };
}

export function weeklyReport(executions: readonly Execution[], anyDay: DateKey, weekStart: number, today: DateKey): RangeReport {
  const from = startOfWeek(anyDay, weekStart);
  return rangeReport(executions, from, addDays(from, 6), today);
}

export interface MonthlyReport extends RangeReport {
  year: number;
  month: number;
  previous: RangeReport;
  /** الفرق في المتوسط عن الشهر السابق (نقاط مئوية) */
  deltaAvg: number | null;
}

export function monthlyReport(executions: readonly Execution[], year: number, month: number, today: DateKey): MonthlyReport {
  const { from, to } = monthRange(year, month);
  const cur = rangeReport(executions, from, to, today);
  const p = addMonths(year, month, -1);
  const pr = monthRange(p.y, p.m);
  const previous = rangeReport(executions, pr.from, pr.to, today);
  const deltaAvg = cur.avgPercent !== null && previous.avgPercent !== null ? cur.avgPercent - previous.avgPercent : null;
  return { ...cur, year, month, previous, deltaAvg };
}

export interface YearlyReport {
  year: number;
  totalDone: number;
  totalTasks: number;
  months: { month: number; total: number; done: number; avgPercent: number | null }[];
  bestMonth: { month: number; avgPercent: number } | null;
  worstMonth: { month: number; avgPercent: number } | null;
  avgPercent: number | null;
}

export function yearlyReport(executions: readonly Execution[], year: number, today: DateKey): YearlyReport {
  const months: YearlyReport['months'] = [];
  let totalDone = 0;
  let totalTasks = 0;
  for (let m = 1; m <= 12; m++) {
    const r = rangeReport(executions, toKey(year, m, 1), toKey(year, m, daysInMonth(year, m)), today);
    months.push({ month: m, total: r.total, done: r.done, avgPercent: r.avgPercent });
    totalDone += r.done;
    totalTasks += r.total;
  }
  let bestMonth: YearlyReport['bestMonth'] = null;
  let worstMonth: YearlyReport['worstMonth'] = null;
  for (const m of months) {
    if (m.avgPercent === null) continue;
    if (!bestMonth || m.avgPercent > bestMonth.avgPercent) bestMonth = { month: m.month, avgPercent: m.avgPercent };
    if (!worstMonth || m.avgPercent < worstMonth.avgPercent) worstMonth = { month: m.month, avgPercent: m.avgPercent };
  }
  const avg = average(months.filter((m) => m.avgPercent !== null).map((m) => m.avgPercent as number));
  return { year, totalDone, totalTasks, months, bestMonth, worstMonth, avgPercent: avg === null ? null : Math.round(avg) };
}
