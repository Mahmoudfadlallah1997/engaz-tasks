import { PRIORITY_LABEL } from './types.ts';
import type { Execution } from './types.ts';
import type { DayPoint } from './reports.ts';

function cell(v: string | number | null): string {
  if (v === null) return '';
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(rows: (string | number | null)[][]): string {
  // BOM عشان Excel يقرا العربي صح
  return '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

const STATUS_AR: Record<Execution['status'], string> = { done: 'مكتملة', pending: 'غير مكتملة', postponed: 'مؤجلة' };

export function executionsToCsv(executions: readonly Execution[]): string {
  const sorted = [...executions].sort((a, b) => (a.date === b.date ? a.order - b.order : a.date < b.date ? -1 : 1));
  return toCsv([
    ['التاريخ', 'المهمة', 'التصنيف', 'الأولوية', 'الحالة', 'تاريخ الإنجاز', 'مؤجلة إلى', 'مرحّلة من'],
    ...sorted.map((e) => [
      e.date,
      e.title,
      e.categoryName,
      PRIORITY_LABEL[e.priority],
      STATUS_AR[e.status],
      e.completedAt,
      e.postponedTo,
      e.carriedFrom,
    ]),
  ]);
}

export function daysToCsv(days: readonly DayPoint[]): string {
  return toCsv([
    ['التاريخ', 'إجمالي المهام', 'المكتملة', 'نسبة الإنجاز %'],
    ...days.map((d) => [d.date, d.total, d.done, d.percent]),
  ]);
}
