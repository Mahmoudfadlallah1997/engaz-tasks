import { addDays, eachDay, isValidKey, maxKey } from '../domain/dates.ts';
import { todayKey } from '../domain/dates.ts';
import { DEFAULT_CATEGORIES, defaultSettings } from '../domain/defaults.ts';
import { execKey, missingForDate, newExecution, shouldTrack } from '../domain/engine.ts';
import { isDueOn } from '../domain/recurrence.ts';
import { buildWidgetSnapshot } from '../domain/widgetSnapshot.ts';
import type { WidgetAction, WidgetSnapshot } from '../domain/widgetSnapshot.ts';
import type { AppData, Category, DateKey, Execution, Priority, Settings, TaskDef, TaskKind } from '../domain/types.ts';
import type { Changes, Storage } from '../storage/types.ts';

export interface TaskInput {
  title: string;
  description?: string;
  notes?: string;
  kind: TaskKind;
  startDate: DateKey;
  endDate?: DateKey | null;
  weekdays?: number[];
  priority: Priority;
  categoryId: string;
}

function newId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return 't_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function sortTasks(a: TaskDef, b: TaskDef): number {
  return a.order - b.order || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
}
function sortExecs(a: Execution, b: Execution): number {
  return a.order - b.order || a.key.localeCompare(b.key);
}

/**
 * خدمة التطبيق: الحالة في الذاكرة + كتابة تدريجية على التخزين.
 * كل التغييرات بتعدي من هنا، وبتحافظ على قواعد البيانات (لا تكرار، لا تعديل للتاريخ).
 */
export class AppService {
  private tasks = new Map<string, TaskDef>();
  private execs = new Map<string, Execution>();
  private categories: Category[] = [];
  private settings: Settings = defaultSettings();
  private listeners = new Set<() => void>();
  private version = 0;
  private cache: { version: number; list: Execution[] } | null = null;
  private chain: Promise<void> = Promise.resolve();

  constructor(
    private storage: Storage,
    private clock: () => Date = () => new Date(),
  ) {}

  // ---------- دورة الحياة ----------

  async init(): Promise<void> {
    let data = await this.storage.load();
    if (!data) {
      data = { tasks: [], executions: [], categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })), settings: defaultSettings() };
      await this.storage.replaceAll(data);
    }
    this.load(data);
    await this.rollover();
  }

  private load(d: AppData): void {
    this.tasks = new Map(d.tasks.map((t) => [t.id, t]));
    this.execs = new Map(d.executions.map((e) => [e.key, e]));
    this.categories = d.categories.length ? d.categories : DEFAULT_CATEGORIES.map((c) => ({ ...c }));
    this.settings = { ...defaultSettings(), ...d.settings };
    this.version++;
    this.cache = null;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  getVersion(): number {
    return this.version;
  }

  /** ينتظر انتهاء كل الكتابات المعلقة */
  flush(): Promise<void> {
    return this.chain;
  }

  today(): DateKey {
    return todayKey(this.clock());
  }

  private nowIso(): string {
    return this.clock().toISOString();
  }

  private commit(c: Changes): Promise<void> {
    this.version++;
    this.cache = null;
    const p = this.chain
      .then(() => this.storage.apply(c))
      .catch((err) => {
        console.error('storage error', err);
      });
    this.chain = p;
    this.listeners.forEach((l) => l());
    return p;
  }

  /**
   * إنشاء سجلات الأيام الجديدة (وتعويض الأيام اللي التطبيق ماتفتحش فيها).
   * آمن للتكرار: مفيش سجل بيتعمل مرتين لنفس المهمة في نفس اليوم.
   */
  async rollover(): Promise<boolean> {
    const today = this.today();
    if (this.settings.lastMaterialized === today) return false;
    let from = this.settings.lastMaterialized ? addDays(this.settings.lastMaterialized, 1) : today;
    const floor = addDays(today, -3700);
    if (from < floor) from = floor;
    const created: Execution[] = [];
    for (const d of eachDay(from, today)) {
      for (const e of missingForDate(this.tasks.values(), d, this.execs, (id) => this.catName(id))) {
        this.execs.set(e.key, e);
        created.push(e);
      }
    }
    this.settings = { ...this.settings, lastMaterialized: today };
    await this.commit({ executions: created, settings: this.settings });
    return true;
  }

  private async sync(): Promise<void> {
    await this.rollover();
  }

  // ---------- قراءة ----------

  getSettings(): Settings {
    return this.settings;
  }

  getCategories(): Category[] {
    return this.categories;
  }

  catName(id: string): string {
    return this.categories.find((c) => c.id === id)?.name ?? 'أخرى';
  }

  listTasks(): TaskDef[] {
    return [...this.tasks.values()].filter((t) => !t.deleted).sort(sortTasks);
  }

  getTask(id: string): TaskDef | undefined {
    return this.tasks.get(id);
  }

  allExecutions(): Execution[] {
    if (!this.cache || this.cache.version !== this.version) {
      this.cache = { version: this.version, list: [...this.execs.values()] };
    }
    return this.cache.list;
  }

  executionsOn(date: DateKey): Execution[] {
    return this.allExecutions().filter((e) => e.date === date).sort(sortExecs);
  }

  /** المهام المؤجلة (كل اللي حالتها مؤجلة) من الأحدث للأقدم، مع حالة الهدف */
  postponedList(): { exec: Execution; target: Execution | undefined }[] {
    return this.allExecutions()
      .filter((e) => e.status === 'postponed')
      .sort((a, b) => (b.postponedAt ?? '').localeCompare(a.postponedAt ?? ''))
      .map((e) => ({ exec: e, target: e.postponedTo ? this.execs.get(execKey(e.taskId, e.postponedTo)) : undefined }));
  }

  snapshot(): AppData {
    return {
      tasks: [...this.tasks.values()],
      executions: [...this.execs.values()],
      categories: this.categories,
      settings: this.settings,
    };
  }

  widgetSnapshot(): WidgetSnapshot {
    return buildWidgetSnapshot(this.listTasks(), this.allExecutions(), this.today(), this.nowIso());
  }

  // ---------- المهام ----------

  private normalize(input: TaskInput): Pick<TaskDef, 'title' | 'description' | 'notes' | 'kind' | 'startDate' | 'endDate' | 'weekdays' | 'priority' | 'categoryId'> {
    const title = input.title.trim();
    if (!title) throw new Error('اسم المهمة مطلوب');
    if (!isValidKey(input.startDate)) throw new Error('تاريخ البداية غير صالح');
    const endDate = input.endDate ? input.endDate : null;
    if (endDate !== null) {
      if (!isValidKey(endDate)) throw new Error('تاريخ النهاية غير صالح');
      if (endDate < input.startDate) throw new Error('تاريخ النهاية قبل تاريخ البداية');
    }
    const weekdays = [...new Set(input.weekdays ?? [])].filter((d) => d >= 0 && d <= 6).sort();
    if (input.kind === 'weekdays' && weekdays.length === 0) throw new Error('اختر يومًا واحدًا على الأقل');
    return {
      title,
      description: (input.description ?? '').trim(),
      notes: (input.notes ?? '').trim(),
      kind: input.kind,
      startDate: input.startDate,
      endDate,
      weekdays: input.kind === 'weekdays' ? weekdays : [],
      priority: input.priority,
      categoryId: input.categoryId,
    };
  }

  /** يضبط سجلات اليوم والمستقبل بعد أي تعديل على التعريف. التاريخ السابق ما بيتلمسش أبدًا. */
  private reconcile(task: TaskDef, today: DateKey): Changes {
    const upsert: Execution[] = [];
    const del: string[] = [];
    const catName = this.catName(task.categoryId);
    for (const e of [...this.execs.values()]) {
      if (e.taskId !== task.id || e.date < today) continue;
      const due = !task.deleted && e.date >= task.trackFrom && isDueOn(task, e.date);
      const keepCarried = e.carriedFrom !== null && !task.deleted;
      if (e.status === 'pending' && !due && !keepCarried) {
        this.execs.delete(e.key);
        del.push(e.key);
        continue;
      }
      if (
        e.title !== task.title ||
        e.priority !== task.priority ||
        e.categoryId !== task.categoryId ||
        e.categoryName !== catName ||
        e.order !== task.order
      ) {
        const u: Execution = { ...e, title: task.title, priority: task.priority, categoryId: task.categoryId, categoryName: catName, order: task.order };
        this.execs.set(u.key, u);
        upsert.push(u);
      }
    }
    if (shouldTrack(task, today) && !this.execs.has(execKey(task.id, today))) {
      const e = newExecution(task, today, catName);
      this.execs.set(e.key, e);
      upsert.push(e);
    }
    return { executions: upsert, deleteExecutions: del };
  }

  async createTask(input: TaskInput): Promise<TaskDef> {
    await this.sync();
    const today = this.today();
    const now = this.nowIso();
    const n = this.normalize(input);
    const maxOrder = Math.max(-1, ...[...this.tasks.values()].map((t) => t.order));
    const task: TaskDef = {
      id: newId(),
      ...n,
      paused: false,
      deleted: false,
      deletedAt: null,
      trackFrom: maxKey(n.startDate, today),
      order: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
    };
    this.tasks.set(task.id, task);
    const ch = this.reconcile(task, today);
    await this.commit({ ...ch, tasks: [task] });
    return task;
  }

  async updateTask(id: string, input: TaskInput): Promise<TaskDef> {
    await this.sync();
    const old = this.tasks.get(id);
    if (!old || old.deleted) throw new Error('المهمة غير موجودة');
    const today = this.today();
    const n = this.normalize(input);
    const task: TaskDef = { ...old, ...n, trackFrom: maxKey(n.startDate, today), updatedAt: this.nowIso() };
    this.tasks.set(id, task);
    const ch = this.reconcile(task, today);
    await this.commit({ ...ch, tasks: [task] });
    return task;
  }

  async setPaused(id: string, paused: boolean): Promise<void> {
    await this.sync();
    const old = this.tasks.get(id);
    if (!old || old.deleted) return;
    const task: TaskDef = { ...old, paused, updatedAt: this.nowIso() };
    this.tasks.set(id, task);
    const ch = this.reconcile(task, this.today());
    await this.commit({ ...ch, tasks: [task] });
  }

  /** حذف ناعم: التعريف يتشال من القوائم، وسجلاته القديمة والمكتملة تفضل كما هي */
  async deleteTask(id: string): Promise<void> {
    await this.sync();
    const old = this.tasks.get(id);
    if (!old || old.deleted) return;
    const task: TaskDef = { ...old, deleted: true, deletedAt: this.nowIso(), updatedAt: this.nowIso() };
    this.tasks.set(id, task);
    const ch = this.reconcile(task, this.today());
    await this.commit({ ...ch, tasks: [task] });
  }

  // ---------- التنفيذ اليومي ----------

  async toggleDone(key: string): Promise<void> {
    await this.sync();
    const e = this.execs.get(key);
    if (!e || e.status === 'postponed') return;
    const u: Execution =
      e.status === 'done'
        ? { ...e, status: 'pending', completedAt: null }
        : { ...e, status: 'done', completedAt: this.nowIso() };
    this.execs.set(key, u);
    await this.commit({ executions: [u] });
  }

  private releaseTarget(e: Execution, ch: Required<Pick<Changes, 'executions' | 'deleteExecutions'>>): void {
    if (!e.postponedTo) return;
    const tKey = execKey(e.taskId, e.postponedTo);
    const t = this.execs.get(tKey);
    if (!t || t.carriedFrom !== e.date || t.status !== 'pending') return;
    const task = this.tasks.get(e.taskId);
    if (task && shouldTrack(task, t.date)) {
      const u: Execution = { ...t, carriedFrom: null };
      this.execs.set(tKey, u);
      ch.executions.push(u);
    } else {
      this.execs.delete(tKey);
      ch.deleteExecutions.push(tKey);
    }
  }

  /** تأجيل مهمة لتاريخ آخر. السجل الأصلي يفضل (مؤجل) وبيتعمل سجل واحد فقط في اليوم الجديد. */
  async postpone(key: string, toDate: DateKey): Promise<void> {
    await this.sync();
    const e = this.execs.get(key);
    if (!e || e.status === 'done') return;
    if (!isValidKey(toDate) || toDate <= e.date) throw new Error('تاريخ التأجيل لازم يكون بعد تاريخ المهمة');
    const ch = { executions: [] as Execution[], deleteExecutions: [] as string[] };
    if (e.status === 'postponed') this.releaseTarget(e, ch);

    const updated: Execution = { ...e, status: 'postponed', completedAt: null, postponedTo: toDate, postponedAt: this.nowIso() };
    this.execs.set(key, updated);
    ch.executions.push(updated);

    const tKey = execKey(e.taskId, toDate);
    const existing = this.execs.get(tKey);
    if (existing) {
      if (!existing.carriedFrom) {
        const u: Execution = { ...existing, carriedFrom: e.date };
        this.execs.set(tKey, u);
        ch.executions.push(u);
      }
    } else {
      const c: Execution = {
        ...e,
        key: tKey,
        date: toDate,
        status: 'pending',
        completedAt: null,
        postponedTo: null,
        postponedAt: null,
        carriedFrom: e.date,
      };
      this.execs.set(tKey, c);
      ch.executions.push(c);
    }
    await this.commit(ch);
  }

  async unpostpone(key: string): Promise<void> {
    await this.sync();
    const e = this.execs.get(key);
    if (!e || e.status !== 'postponed') return;
    const ch = { executions: [] as Execution[], deleteExecutions: [] as string[] };
    this.releaseTarget(e, ch);
    const u: Execution = { ...e, status: 'pending', postponedTo: null, postponedAt: null };
    this.execs.set(key, u);
    ch.executions.push(u);
    await this.commit(ch);
  }

  /** إعادة ترتيب مهام يوم. الترتيب بيتحفظ كمان في تعريف المهمة عشان يكمل في الأيام الجاية. */
  async reorder(date: DateKey, orderedKeys: string[]): Promise<void> {
    await this.sync();
    const execs: Execution[] = [];
    const tasks: TaskDef[] = [];
    orderedKeys.forEach((k, i) => {
      const e = this.execs.get(k);
      if (!e || e.date !== date) return;
      if (e.order !== i) {
        const u = { ...e, order: i };
        this.execs.set(k, u);
        execs.push(u);
      }
      const t = this.tasks.get(e.taskId);
      if (t && t.order !== i) {
        const u = { ...t, order: i };
        this.tasks.set(t.id, u);
        tasks.push(u);
      }
    });
    if (execs.length || tasks.length) await this.commit({ executions: execs, tasks });
  }

  // ---------- التصنيفات والإعدادات ----------

  async addCategory(name: string): Promise<Category> {
    const n = name.trim();
    if (!n) throw new Error('اسم التصنيف مطلوب');
    if (this.categories.some((c) => c.name === n && !c.archived)) throw new Error('التصنيف موجود بالفعل');
    const c: Category = { id: 'c_' + newId().slice(0, 8), name: n, builtin: false, archived: false };
    this.categories = [...this.categories, c];
    await this.commit({ categories: [c] });
    return c;
  }

  async renameCategory(id: string, name: string): Promise<void> {
    await this.sync();
    const n = name.trim();
    const cur = this.categories.find((c) => c.id === id);
    if (!cur || !n) return;
    const u = { ...cur, name: n };
    this.categories = this.categories.map((c) => (c.id === id ? u : c));
    const ch: Changes = { categories: [u], executions: [], deleteExecutions: [] };
    for (const t of this.tasks.values()) {
      if (t.categoryId !== id) continue;
      const r = this.reconcile(t, this.today());
      ch.executions!.push(...(r.executions ?? []));
      ch.deleteExecutions!.push(...(r.deleteExecutions ?? []));
    }
    await this.commit(ch);
  }

  async setCategoryArchived(id: string, archived: boolean): Promise<void> {
    const cur = this.categories.find((c) => c.id === id);
    if (!cur) return;
    const u = { ...cur, archived };
    this.categories = this.categories.map((c) => (c.id === id ? u : c));
    await this.commit({ categories: [u] });
  }

  async updateSettings(patch: Partial<Settings>): Promise<void> {
    this.settings = { ...this.settings, ...patch };
    await this.commit({ settings: this.settings });
  }

  // ---------- النسخ الاحتياطي والـ Widget والتصفير ----------

  exportData(): AppData {
    return structuredClone(this.snapshot());
  }

  async markBackupDone(): Promise<void> {
    await this.updateSettings({ lastBackupAt: this.nowIso() });
  }

  async replaceAll(data: AppData): Promise<void> {
    await this.flush();
    this.load(data);
    await this.storage.replaceAll(this.snapshot());
    this.listeners.forEach((l) => l());
    await this.rollover();
  }

  async reset(): Promise<void> {
    await this.flush();
    await this.storage.clear();
    const seed: AppData = { tasks: [], executions: [], categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })), settings: defaultSettings() };
    await this.storage.replaceAll(seed);
    this.load(seed);
    this.listeners.forEach((l) => l());
    await this.rollover();
  }

  /** تطبيق إنجازات تمت من الـ Widget. بترجع عدد المطبّق والمتجاهل. */
  async applyWidgetActions(actions: WidgetAction[]): Promise<{ applied: number; skipped: number }> {
    await this.sync();
    let applied = 0;
    let skipped = 0;
    const changed: Execution[] = [];
    for (const a of actions) {
      const e = this.execs.get(a.key);
      if (!e || e.status === 'postponed') {
        skipped++;
        continue;
      }
      const want = a.done ? 'done' : 'pending';
      if (e.status !== want) {
        const u: Execution = { ...e, status: want, completedAt: a.done ? a.at : null };
        this.execs.set(e.key, u);
        changed.push(u);
      }
      applied++;
    }
    if (changed.length) await this.commit({ executions: changed });
    return { applied, skipped };
  }
}
