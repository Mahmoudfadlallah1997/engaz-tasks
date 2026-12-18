import { isValidKey } from './dates.ts';
import { defaultSettings } from './defaults.ts';
import { execKey } from './engine.ts';
import { APP_ID, SCHEMA_VERSION } from './types.ts';
import type { AppData, Category, Execution, Settings, TaskDef } from './types.ts';

export interface BackupFile {
  app: typeof APP_ID;
  schemaVersion: number;
  exportedAt: string;
  data: AppData;
}

export function buildBackup(data: AppData, now: Date = new Date()): BackupFile {
  return { app: APP_ID, schemaVersion: SCHEMA_VERSION, exportedAt: now.toISOString(), data };
}

export type ValidationResult = { ok: true; data: AppData } | { ok: false; errors: string[] };

const PRIORITIES = ['high', 'medium', 'low'];
const KINDS = ['once', 'daily', 'weekly', 'monthly', 'weekdays'];
const STATUSES = ['pending', 'done', 'postponed'];

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';

/** التحقق الكامل من ملف النسخة الاحتياطية قبل الاستيراد. لا يعدّل أي بيانات. */
export function validateBackup(raw: unknown): ValidationResult {
  const errors: string[] = [];
  const err = (m: string) => {
    if (errors.length < 12) errors.push(m);
  };

  if (!isObj(raw)) return { ok: false, errors: ['الملف ليس بصيغة صحيحة'] };
  if (raw.app !== APP_ID) return { ok: false, errors: ['هذا الملف ليس نسخة احتياطية من تطبيق إنجاز'] };
  if (!isNum(raw.schemaVersion)) return { ok: false, errors: ['رقم إصدار النسخة غير موجود'] };
  if (raw.schemaVersion > SCHEMA_VERSION) return { ok: false, errors: ['النسخة أحدث من إصدار التطبيق الحالي، حدّث التطبيق أولًا'] };
  if (!isObj(raw.data)) return { ok: false, errors: ['بيانات النسخة مفقودة'] };

  const d = raw.data;
  if (!Array.isArray(d.tasks) || !Array.isArray(d.executions) || !Array.isArray(d.categories)) {
    return { ok: false, errors: ['قوائم المهام أو السجلات أو التصنيفات مفقودة'] };
  }

  const categories: Category[] = [];
  const catIds = new Set<string>();
  d.categories.forEach((c, i) => {
    if (!isObj(c) || !isStr(c.id) || !isStr(c.name) || !c.id || !c.name) return err(`تصنيف رقم ${i + 1} غير صالح`);
    if (catIds.has(c.id)) return err(`تصنيف مكرر: ${c.id}`);
    catIds.add(c.id);
    categories.push({ id: c.id, name: c.name, builtin: isBool(c.builtin) ? c.builtin : false, archived: isBool(c.archived) ? c.archived : false });
  });

  const tasks: TaskDef[] = [];
  const taskIds = new Set<string>();
  d.tasks.forEach((t, i) => {
    const label = `مهمة رقم ${i + 1}`;
    if (!isObj(t)) return err(`${label} غير صالحة`);
    if (!isStr(t.id) || !t.id) return err(`${label}: المعرّف مفقود`);
    if (taskIds.has(t.id)) return err(`${label}: معرّف مكرر`);
    if (!isStr(t.title)) return err(`${label}: الاسم مفقود`);
    if (!isStr(t.kind) || !KINDS.includes(t.kind)) return err(`${label}: نوع غير معروف`);
    if (!isValidKey(t.startDate)) return err(`${label}: تاريخ البداية غير صالح`);
    if (t.endDate !== null && t.endDate !== undefined && !isValidKey(t.endDate)) return err(`${label}: تاريخ النهاية غير صالح`);
    if (!isStr(t.priority) || !PRIORITIES.includes(t.priority)) return err(`${label}: أولوية غير صالحة`);
    if (!isStr(t.categoryId)) return err(`${label}: التصنيف مفقود`);
    const weekdays = Array.isArray(t.weekdays) ? t.weekdays.filter((x): x is number => isNum(x) && x >= 0 && x <= 6) : [];
    taskIds.add(t.id);
    tasks.push({
      id: t.id,
      title: t.title,
      description: isStr(t.description) ? t.description : '',
      notes: isStr(t.notes) ? t.notes : '',
      kind: t.kind as TaskDef['kind'],
      startDate: t.startDate,
      endDate: isValidKey(t.endDate) ? t.endDate : null,
      weekdays,
      priority: t.priority as TaskDef['priority'],
      categoryId: t.categoryId,
      paused: isBool(t.paused) ? t.paused : false,
      deleted: isBool(t.deleted) ? t.deleted : false,
      deletedAt: isStr(t.deletedAt) ? t.deletedAt : null,
      trackFrom: isValidKey(t.trackFrom) ? t.trackFrom : t.startDate,
      order: isNum(t.order) ? t.order : i,
      createdAt: isStr(t.createdAt) ? t.createdAt : new Date(0).toISOString(),
      updatedAt: isStr(t.updatedAt) ? t.updatedAt : new Date(0).toISOString(),
    });
  });

  const executions: Execution[] = [];
  const keys = new Set<string>();
  d.executions.forEach((e, i) => {
    const label = `سجل رقم ${i + 1}`;
    if (!isObj(e)) return err(`${label} غير صالح`);
    if (!isStr(e.taskId) || !isValidKey(e.date)) return err(`${label}: معرّف المهمة أو التاريخ غير صالح`);
    const key = execKey(e.taskId, e.date);
    if (e.key !== key) return err(`${label}: المفتاح لا يطابق المهمة والتاريخ`);
    if (keys.has(key)) return err(`${label}: سجل مكرر لنفس المهمة في نفس اليوم`);
    if (!isStr(e.status) || !STATUSES.includes(e.status)) return err(`${label}: حالة غير صالحة`);
    if (!isStr(e.title)) return err(`${label}: الاسم مفقود`);
    if (!isStr(e.priority) || !PRIORITIES.includes(e.priority)) return err(`${label}: أولوية غير صالحة`);
    if (e.postponedTo !== null && e.postponedTo !== undefined && !isValidKey(e.postponedTo)) return err(`${label}: تاريخ التأجيل غير صالح`);
    if (e.status === 'postponed' && !isValidKey(e.postponedTo)) return err(`${label}: مؤجل بدون تاريخ`);
    keys.add(key);
    executions.push({
      key,
      taskId: e.taskId,
      date: e.date,
      status: e.status as Execution['status'],
      title: e.title,
      priority: e.priority as Execution['priority'],
      categoryId: isStr(e.categoryId) ? e.categoryId : 'other',
      categoryName: isStr(e.categoryName) ? e.categoryName : 'أخرى',
      order: isNum(e.order) ? e.order : 0,
      completedAt: isStr(e.completedAt) ? e.completedAt : null,
      postponedTo: isValidKey(e.postponedTo) ? e.postponedTo : null,
      postponedAt: isStr(e.postponedAt) ? e.postponedAt : null,
      carriedFrom: isValidKey(e.carriedFrom) ? e.carriedFrom : null,
    });
  });

  if (errors.length) return { ok: false, errors };

  const base = defaultSettings();
  const s = isObj(d.settings) ? d.settings : {};
  const settings: Settings = {
    theme: s.theme === 'light' || s.theme === 'dark' || s.theme === 'system' ? s.theme : base.theme,
    weekStart: isNum(s.weekStart) && s.weekStart >= 0 && s.weekStart <= 6 ? s.weekStart : base.weekStart,
    reminderEnabled: isBool(s.reminderEnabled) ? s.reminderEnabled : base.reminderEnabled,
    reminderTime: isStr(s.reminderTime) && /^\d{2}:\d{2}$/.test(s.reminderTime) ? s.reminderTime : base.reminderTime,
    hideCompleted: isBool(s.hideCompleted) ? s.hideCompleted : base.hideCompleted,
    lastBackupAt: isStr(s.lastBackupAt) ? s.lastBackupAt : null,
    lastMaterialized: isValidKey(s.lastMaterialized) ? s.lastMaterialized : null,
    backupReminderDays: isNum(s.backupReminderDays) && s.backupReminderDays > 0 ? s.backupReminderDays : base.backupReminderDays,
  };

  return { ok: true, data: { tasks, executions, categories, settings } };
}

export function parseBackupText(text: string): ValidationResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['الملف تالف أو ليس بصيغة JSON'] };
  }
  return validateBackup(raw);
}
