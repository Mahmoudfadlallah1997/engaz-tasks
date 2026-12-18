import { daysInMonth, parseKey, weekday } from './dates.ts';
import type { DateKey, TaskDef } from './types.ts';

/** هل المهمة مستحقة في هذا اليوم حسب قاعدة التكرار؟ (قاعدة واحدة موحدة لكل التطبيق) */
export function isDueOn(task: TaskDef, date: DateKey): boolean {
  if (task.deleted || task.paused) return false;
  if (date < task.startDate) return false;
  if (task.endDate && date > task.endDate) return false;

  switch (task.kind) {
    case 'once':
      return date === task.startDate;
    case 'daily':
      return true;
    case 'weekly':
      return weekday(date) === weekday(task.startDate);
    case 'monthly': {
      const wanted = parseKey(task.startDate).d;
      const { y, m, d } = parseKey(date);
      // لو الشهر أقصر (مثلًا 31 في فبراير) تظهر في آخر يوم من الشهر
      return d === Math.min(wanted, daysInMonth(y, m));
    }
    case 'weekdays':
      return task.weekdays.includes(weekday(date));
    default:
      return false;
  }
}
