// ===== أنواع البيانات الأساسية لتطبيق إنجاز =====
// تعريف المهمة (TaskDef) منفصل تمامًا عن سجل تنفيذها اليومي (Execution).

export type DateKey = string; // YYYY-MM-DD (تاريخ تقويمي بتوقيت القاهرة، بدون وقت)

export type Priority = 'high' | 'medium' | 'low';

export type TaskKind = 'once' | 'daily' | 'weekly' | 'monthly' | 'weekdays';

export interface Category {
  id: string;
  name: string;
  builtin: boolean;
  archived: boolean;
}

export interface TaskDef {
  id: string;
  title: string;
  description: string;
  notes: string;
  kind: TaskKind;
  /** تاريخ البداية: يحدد أيضًا يوم الأسبوع/اليوم من الشهر للمهام الأسبوعية والشهرية */
  startDate: DateKey;
  endDate: DateKey | null;
  /** أيام الأسبوع (0=الأحد ... 6=السبت) وتُستخدم مع kind === 'weekdays' */
  weekdays: number[];
  priority: Priority;
  categoryId: string;
  /** إيقاف التكرار مؤقتًا */
  paused: boolean;
  /** حذف ناعم: التعريف يختفي من القوائم لكن سجلاته التاريخية تبقى */
  deleted: boolean;
  deletedAt: string | null;
  /** أول يوم يُنشأ له سجل تنفيذ (لا ننشئ سجلات بأثر رجعي للأيام الماضية) */
  trackFrom: DateKey;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export type ExecStatus = 'pending' | 'done' | 'postponed';

/** سجل تنفيذ مهمة في يوم معين. يحتفظ بنسخة من بيانات المهمة وقت إنشائه فلا يتأثر بالتعديل اللاحق. */
export interface Execution {
  key: string; // `${taskId}|${date}` — فريد
  taskId: string;
  date: DateKey;
  status: ExecStatus;
  title: string;
  priority: Priority;
  categoryId: string;
  categoryName: string;
  order: number;
  completedAt: string | null;
  postponedTo: DateKey | null;
  postponedAt: string | null;
  /** لو السجل ده نتج عن ترحيل مهمة من يوم سابق */
  carriedFrom: DateKey | null;
}

export interface Settings {
  theme: 'light' | 'dark' | 'system';
  /** 0=الأحد ... 6=السبت (الافتراضي السبت) */
  weekStart: number;
  reminderEnabled: boolean;
  reminderTime: string; // HH:MM
  hideCompleted: boolean;
  lastBackupAt: string | null;
  /** آخر يوم تم إنشاء سجلات تنفيذه */
  lastMaterialized: DateKey | null;
  backupReminderDays: number;
}

export interface AppData {
  tasks: TaskDef[];
  executions: Execution[];
  categories: Category[];
  settings: Settings;
}

export const SCHEMA_VERSION = 1;
export const APP_ID = 'engaz';

export const PRIORITY_LABEL: Record<Priority, string> = {
  high: 'مرتفعة',
  medium: 'متوسطة',
  low: 'منخفضة',
};

export const KIND_LABEL: Record<TaskKind, string> = {
  once: 'مرة واحدة',
  daily: 'يومية',
  weekly: 'أسبوعية',
  monthly: 'شهرية',
  weekdays: 'أيام محددة',
};

export const WEEKDAY_LABEL = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
