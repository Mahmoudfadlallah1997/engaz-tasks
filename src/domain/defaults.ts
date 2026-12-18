import type { Category, Settings } from './types.ts';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'personal', name: 'شخصي', builtin: true, archived: false },
  { id: 'work', name: 'العمل', builtin: true, archived: false },
  { id: 'study', name: 'الدراسة', builtin: true, archived: false },
  { id: 'health', name: 'الصحة', builtin: true, archived: false },
  { id: 'worship', name: 'العبادة', builtin: true, archived: false },
  { id: 'growth', name: 'تطوير الذات', builtin: true, archived: false },
  { id: 'other', name: 'أخرى', builtin: true, archived: false },
];

export function defaultSettings(): Settings {
  return {
    theme: 'system',
    weekStart: 6,
    reminderEnabled: false,
    reminderTime: '20:00',
    hideCompleted: false,
    lastBackupAt: null,
    lastMaterialized: null,
    backupReminderDays: 7,
  };
}
