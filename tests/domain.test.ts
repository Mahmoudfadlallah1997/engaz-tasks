import { describe, expect, it } from 'vitest';
import { addDays, addMonths, cairoTime, daysInMonth, diffDays, eachDay, isValidKey, startOfWeek, todayKey, weekday } from '../src/domain/dates.ts';
import { isDueOn } from '../src/domain/recurrence.ts';
import { calcPercent, dashboardStats, dayStats, streaks, groupByDate } from '../src/domain/stats.ts';
import { dayReport, monthlyReport, rangeReport, weeklyReport, yearlyReport } from '../src/domain/reports.ts';
import { levelFor, monthGrid } from '../src/domain/calendar.ts';
import { daysToCsv, executionsToCsv } from '../src/domain/csv.ts';
import { exec, task } from './helpers.ts';

describe('التواريخ', () => {
  it('تاريخ اليوم بتوقيت القاهرة (يراعي فرق اليوم عن UTC)', () => {
    // 22:30 UTC يوم 17 = 00:30 القاهرة يوم 18 (شتاءً)
    expect(todayKey(new Date('2026-12-17T22:30:00Z'))).toBe('2026-12-18');
    expect(todayKey(new Date('2026-12-17T21:30:00Z'))).toBe('2026-12-17');
    // صيفًا UTC+3
    expect(todayKey(new Date('2026-07-01T21:30:00Z'))).toBe('2026-07-02');
    expect(cairoTime(new Date('2026-12-18T08:05:00Z'))).toBe('10:05');
  });

  it('العمليات الحسابية عبر الشهور والسنوات والكبيس', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(diffDays('2026-12-18', '2027-01-01')).toBe(14);
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(addMonths(2026, 1, -1)).toEqual({ y: 2025, m: 12 });
    expect(addMonths(2026, 12, 1)).toEqual({ y: 2027, m: 1 });
    expect(eachDay('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(isValidKey('2026-02-30')).toBe(false);
    expect(isValidKey('2024-02-29')).toBe(true);
  });

  it('أيام الأسبوع وبداية الأسبوع', () => {
    expect(weekday('2026-12-18')).toBe(5); // الجمعة
    expect(startOfWeek('2026-12-18', 6)).toBe('2026-12-12'); // السبت
    expect(startOfWeek('2026-12-12', 6)).toBe('2026-12-12');
    expect(startOfWeek('2026-12-18', 0)).toBe('2026-12-13'); // الأحد
  });
});

describe('قواعد التكرار', () => {
  it('مرة واحدة: تظهر في تاريخها فقط', () => {
    const t = task({ id: 'a', kind: 'once', startDate: '2026-12-20' });
    expect(isDueOn(t, '2026-12-19')).toBe(false);
    expect(isDueOn(t, '2026-12-20')).toBe(true);
    expect(isDueOn(t, '2026-12-21')).toBe(false);
  });

  it('يومية: كل يوم من البداية، وتتوقف بعد النهاية', () => {
    const t = task({ id: 'a', kind: 'daily', startDate: '2026-12-10', endDate: '2026-12-15' });
    expect(isDueOn(t, '2026-12-09')).toBe(false);
    expect(isDueOn(t, '2026-12-10')).toBe(true);
    expect(isDueOn(t, '2026-12-15')).toBe(true);
    expect(isDueOn(t, '2026-12-16')).toBe(false);
  });

  it('أسبوعية: نفس يوم الأسبوع لتاريخ البداية', () => {
    const t = task({ id: 'a', kind: 'weekly', startDate: '2026-12-18' }); // جمعة
    expect(isDueOn(t, '2026-12-25')).toBe(true);
    expect(isDueOn(t, '2026-12-24')).toBe(false);
  });

  it('شهرية: نفس اليوم من الشهر، وآخر يوم لو الشهر أقصر', () => {
    const t = task({ id: 'a', kind: 'monthly', startDate: '2026-01-31' });
    expect(isDueOn(t, '2026-02-28')).toBe(true);
    expect(isDueOn(t, '2026-02-27')).toBe(false);
    expect(isDueOn(t, '2026-04-30')).toBe(true);
    expect(isDueOn(t, '2026-03-31')).toBe(true);
    expect(isDueOn(t, '2024-03-31')).toBe(false); // قبل البداية
  });

  it('أيام محددة: من السبت إلى الخميس (بدون الجمعة)', () => {
    const t = task({ id: 'a', kind: 'weekdays', weekdays: [6, 0, 1, 2, 3, 4], startDate: '2026-12-01' });
    expect(isDueOn(t, '2026-12-18')).toBe(false); // جمعة
    expect(isDueOn(t, '2026-12-19')).toBe(true); // سبت
    expect(isDueOn(t, '2026-12-17')).toBe(true); // خميس
  });

  it('المحذوفة والموقوفة لا تظهر', () => {
    expect(isDueOn(task({ id: 'a', deleted: true }), '2026-12-18')).toBe(false);
    expect(isDueOn(task({ id: 'a', paused: true }), '2026-12-18')).toBe(false);
  });
});

describe('نسبة الإنجاز', () => {
  it('الحساب: 7 من 10 = 70% والمثال في المواصفات', () => {
    expect(calcPercent(7, 10)).toBe(70);
    expect(calcPercent(0, 5)).toBe(0);
    expect(calcPercent(5, 5)).toBe(100);
  });

  it('يوم بلا مهام = null وليس 100%', () => {
    expect(calcPercent(0, 0)).toBeNull();
    expect(dayStats([]).percent).toBeNull();
  });

  it('المؤجلة لا تُحسب مكتملة', () => {
    const s = dayStats([exec('a', '2026-12-18', 'done'), exec('b', '2026-12-18', 'postponed'), exec('c', '2026-12-18', 'pending')]);
    expect(s).toMatchObject({ total: 3, done: 1, pending: 1, postponed: 1, percent: 33 });
  });
});

describe('الإحصائيات', () => {
  const today = '2026-12-18';
  // 12-14 كامل، 12-15 كامل، 12-16 ناقص، 12-17 كامل، 12-18 جاري (ناقص)
  const list = [
    exec('a', '2026-12-14', 'done'),
    exec('a', '2026-12-15', 'done'),
    exec('a', '2026-12-16', 'pending'),
    exec('a', '2026-12-17', 'done'),
    exec('a', '2026-12-18', 'pending'),
  ];

  it('السلسلة الحالية والأطول، واليوم الجاري لا يكسر السلسلة', () => {
    const s = streaks(groupByDate(list), today);
    expect(s.longest).toBe(2);
    expect(s.current).toBe(1);
  });

  it('اليوم الجاري لو اكتمل يزوّد السلسلة', () => {
    const l2 = [...list.slice(0, 4), exec('a', '2026-12-18', 'done')];
    expect(streaks(groupByDate(l2), today).current).toBe(2);
  });

  it('الأيام الخالية من المهام تُتخطى ولا تُحسب التزامًا', () => {
    const l = [exec('a', '2026-12-10', 'done'), exec('a', '2026-12-13', 'done')]; // فجوة بدون مهام
    const s = streaks(groupByDate(l), today);
    expect(s.longest).toBe(2);
    expect(s.current).toBe(2);
  });

  it('لوحة الإحصائيات', () => {
    const l = [...list, exec('b', '2026-12-17', 'done', { categoryName: 'العبادة' }), exec('c', '2026-12-17', 'done', { categoryName: 'العبادة' })];
    const d = dashboardStats(l, today);
    expect(d.totalDone).toBe(5);
    expect(d.committedDays).toBe(3);
    expect(d.topCategory).toEqual({ name: 'شخصي', done: 3 });
    expect(d.avg7).not.toBeNull();
    expect(d.trend).toHaveLength(30);
  });

  it('المتوسط لا يحتسب الأيام الخالية', () => {
    const d = dashboardStats([exec('a', '2026-12-17', 'done')], today);
    expect(d.avg7).toBe(100);
  });
});

describe('التقارير', () => {
  const today = '2026-12-18';
  const list = [
    exec('a', '2026-12-12', 'done'),
    exec('b', '2026-12-12', 'done'),
    exec('a', '2026-12-13', 'done'),
    exec('b', '2026-12-13', 'pending'),
    exec('a', '2026-12-14', 'pending'),
    exec('a', '2026-12-15', 'postponed', { postponedTo: '2026-12-16' }),
    exec('a', '2026-12-16', 'done', { carriedFrom: '2026-12-15' }),
    // مرحّلة ليوم لم يأتِ بعد: لا تدخل في التقارير
    exec('z', '2026-12-20', 'pending', { carriedFrom: '2026-12-18' }),
  ];

  it('التقرير اليومي', () => {
    const r = dayReport(list, '2026-12-13');
    expect(r).toMatchObject({ total: 2, done: 1, pending: 1, postponed: 0, percent: 50 });
  });

  it('التقرير الأسبوعي: الإجماليات وأفضل/أقل يوم والأيام السبعة', () => {
    const r = weeklyReport(list, '2026-12-15', 6, today); // أسبوع يبدأ السبت 12-12
    expect(r.from).toBe('2026-12-12');
    expect(r.to).toBe('2026-12-18');
    expect(r.days).toHaveLength(7);
    expect(r.total).toBe(7);
    expect(r.done).toBe(4);
    expect(r.postponed).toBe(1);
    expect(r.best?.date).toBe('2026-12-12');
    expect(r.worst?.percent).toBe(0);
    expect(r.daysWithTasks).toBe(5);
    expect(r.committedDays).toBe(2);
  });

  it('الأيام المستقبلية لا تدخل في التقرير', () => {
    const r = rangeReport(list, '2026-12-19', '2026-12-25', today);
    expect(r.total).toBe(0);
    expect(r.avgPercent).toBeNull();
  });

  it('التقرير الشهري مع المقارنة بالشهر السابق', () => {
    const nov = [exec('a', '2026-11-10', 'done'), exec('b', '2026-11-10', 'pending')]; // 50%
    const r = monthlyReport([...nov, exec('a', '2026-12-01', 'done')], 2026, 12, today);
    expect(r.avgPercent).toBe(100);
    expect(r.previous.avgPercent).toBe(50);
    expect(r.deltaAvg).toBe(50);
    expect(r.committedDays).toBe(1);
  });

  it('التقرير السنوي: أفضل الشهور والمتوسطات', () => {
    const l = [exec('a', '2026-01-05', 'done'), exec('a', '2026-02-05', 'pending'), exec('a', '2026-02-06', 'done')];
    const r = yearlyReport(l, 2026, today);
    expect(r.totalDone).toBe(2);
    expect(r.totalTasks).toBe(3);
    expect(r.bestMonth).toEqual({ month: 1, avgPercent: 100 });
    expect(r.worstMonth).toEqual({ month: 2, avgPercent: 50 });
    expect(r.months).toHaveLength(12);
  });

  it('فترة مخصصة', () => {
    const r = rangeReport(list, '2026-12-13', '2026-12-14', today);
    expect(r.total).toBe(3);
    expect(r.done).toBe(1);
    expect(r.avgPercent).toBe(25);
  });
});

describe('تقويم الإنجازات', () => {
  it('مستويات الألوان', () => {
    expect(levelFor(null)).toBe(0);
    expect(levelFor(10)).toBe(1);
    expect(levelFor(50)).toBe(2);
    expect(levelFor(80)).toBe(3);
    expect(levelFor(100)).toBe(4);
  });

  it('شبكة شهر ديسمبر 2026 بأسبوع يبدأ السبت', () => {
    const list = [exec('a', '2026-12-17', 'done'), exec('b', '2026-12-17', 'pending')];
    const weeks = monthGrid(list, 2026, 12, 6, '2026-12-18');
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    const flat = weeks.flat();
    const d17 = flat.find((c) => c.date === '2026-12-17')!;
    expect(d17).toMatchObject({ total: 2, done: 1, percent: 50, level: 2, inMonth: true });
    expect(flat.find((c) => c.date === '2026-12-18')!.isToday).toBe(true);
    expect(flat.find((c) => c.date === '2026-12-19')!.isFuture).toBe(true);
    expect(flat.find((c) => c.date === '2026-12-05')!.level).toBe(0); // لا بيانات: رمادي
    expect(flat.filter((c) => c.inMonth)).toHaveLength(31);
  });
});

describe('تصدير CSV', () => {
  it('يهرّب العلامات ويضيف BOM', () => {
    const csv = executionsToCsv([exec('a', '2026-12-18', 'done', { title: 'قراءة, "قرآن"' })]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"قراءة, ""قرآن"""');
    expect(csv).toContain('مكتملة');
    expect(daysToCsv([{ date: '2026-12-18', total: 2, done: 1, percent: 50, exact: 50 }])).toContain('2026-12-18,2,1,50');
  });
});

import { cairoInstant } from '../src/domain/dates.ts';
describe('تحويل ساعة القاهرة للحظة فعلية', () => {
  it('شتاءً UTC+2 وصيفًا UTC+3', () => {
    expect(cairoInstant('2026-12-18', '20:00').toISOString()).toBe('2026-12-18T18:00:00.000Z');
    expect(cairoInstant('2026-07-01', '20:00').toISOString()).toBe('2026-07-01T17:00:00.000Z');
    expect(cairoInstant('2026-12-18', '00:30').toISOString()).toBe('2026-12-17T22:30:00.000Z');
  });
});
