import { addDays, diffDays } from './dates.ts';
import type { DateKey, Execution } from './types.ts';

// ===== طبقة حساب الإنجاز الموحدة: كل النسب والإحصائيات تمر من هنا فقط =====

/** نسبة الإنجاز = المكتمل ÷ إجمالي المستحق × 100. لو مفيش مهام: null (مش 100%) */
export function ratio(done: number, total: number): number | null {
  if (total <= 0) return null;
  return (done / total) * 100;
}

export function calcPercent(done: number, total: number): number | null {
  const r = ratio(done, total);
  return r === null ? null : Math.round(r);
}

export interface DayStats {
  total: number;
  done: number;
  pending: number;
  postponed: number;
  percent: number | null;
  /** نسبة غير مقربة تُستخدم في المتوسطات */
  exact: number | null;
}

export function dayStats(execs: readonly Execution[]): DayStats {
  let done = 0;
  let pending = 0;
  let postponed = 0;
  for (const e of execs) {
    if (e.status === 'done') done++;
    else if (e.status === 'postponed') postponed++;
    else pending++;
  }
  const total = execs.length;
  return { total, done, pending, postponed, percent: calcPercent(done, total), exact: ratio(done, total) };
}

/** يوم الالتزام: كل المهام المستحقة اكتملت، ولازم يكون فيه مهام */
export function isCommitted(s: Pick<DayStats, 'total' | 'done'>): boolean {
  return s.total > 0 && s.done === s.total;
}

export function groupByDate(executions: readonly Execution[]): Map<DateKey, Execution[]> {
  const map = new Map<DateKey, Execution[]>();
  for (const e of executions) {
    const list = map.get(e.date);
    if (list) list.push(e);
    else map.set(e.date, [e]);
  }
  return map;
}

export function average(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export interface StreakResult {
  current: number;
  longest: number;
}

/**
 * السلسلة = أيام التزام متتالية. الأيام اللي مفيهاش مهام بتتخطى (مش بتكسر السلسلة ولا بتزودها).
 * اليوم الحالي لو لسه مش مكتمل مش بيكسر السلسلة (لسه جاري).
 */
export function streaks(byDate: Map<DateKey, Execution[]>, today: DateKey): StreakResult {
  const days = [...byDate.keys()].filter((d) => d <= today).sort();
  let longest = 0;
  let run = 0;
  const seq: boolean[] = [];
  for (const d of days) {
    const s = dayStats(byDate.get(d)!);
    if (s.total === 0) continue;
    const committed = isCommitted(s);
    if (d === today && !committed) continue; // اليوم جاري
    seq.push(committed);
  }
  for (const c of seq) {
    run = c ? run + 1 : 0;
    if (run > longest) longest = run;
  }
  let current = 0;
  for (let i = seq.length - 1; i >= 0 && seq[i]; i--) current++;
  return { current, longest };
}

export interface DashboardStats {
  totalDone: number;
  committedDays: number;
  avg7: number | null;
  avg30: number | null;
  currentStreak: number;
  longestStreak: number;
  topCategory: { name: string; done: number } | null;
  trend: { date: DateKey; percent: number | null }[];
}

export function dashboardStats(executions: readonly Execution[], today: DateKey): DashboardStats {
  const byDate = groupByDate(executions.filter((e) => e.date <= today));
  let totalDone = 0;
  let committedDays = 0;
  const catDone = new Map<string, number>();
  for (const [, list] of byDate) {
    const s = dayStats(list);
    if (isCommitted(s)) committedDays++;
    for (const e of list) {
      if (e.status === 'done') {
        totalDone++;
        catDone.set(e.categoryName, (catDone.get(e.categoryName) ?? 0) + 1);
      }
    }
  }

  const avgOver = (n: number): number | null => {
    const from = addDays(today, -(n - 1));
    const vals: number[] = [];
    for (const [d, list] of byDate) {
      if (d < from || d > today) continue;
      const s = dayStats(list);
      if (s.exact !== null) vals.push(s.exact);
    }
    return average(vals);
  };

  let topCategory: DashboardStats['topCategory'] = null;
  for (const [name, done] of catDone) {
    if (!topCategory || done > topCategory.done) topCategory = { name, done };
  }

  const st = streaks(byDate, today);
  const trend: DashboardStats['trend'] = [];
  for (let i = 29; i >= 0; i--) {
    const d = addDays(today, -i);
    const list = byDate.get(d);
    trend.push({ date: d, percent: list ? dayStats(list).percent : null });
  }

  return {
    totalDone,
    committedDays,
    avg7: avgOver(7),
    avg30: avgOver(30),
    currentStreak: st.current,
    longestStreak: st.longest,
    topCategory,
    trend,
  };
}

export { diffDays };
