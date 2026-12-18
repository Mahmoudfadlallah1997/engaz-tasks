import type { AppData } from '../domain/types.ts';
import type { Changes, Storage } from './types.ts';

/** تخزين في الذاكرة — للاختبارات */
export class MemoryStorage implements Storage {
  protected data: AppData | null = null;

  async load(): Promise<AppData | null> {
    return this.data ? structuredClone(this.data) : null;
  }

  async apply(c: Changes): Promise<void> {
    if (!this.data) throw new Error('replaceAll must be called first');
    const d = this.data;
    if (c.tasks) {
      const m = new Map(d.tasks.map((t) => [t.id, t]));
      for (const t of c.tasks) m.set(t.id, structuredClone(t));
      d.tasks = [...m.values()];
    }
    if (c.executions || c.deleteExecutions) {
      const m = new Map(d.executions.map((e) => [e.key, e]));
      for (const k of c.deleteExecutions ?? []) m.delete(k);
      for (const e of c.executions ?? []) m.set(e.key, structuredClone(e));
      d.executions = [...m.values()];
    }
    if (c.categories) {
      const m = new Map(d.categories.map((x) => [x.id, x]));
      for (const x of c.categories) m.set(x.id, structuredClone(x));
      d.categories = [...m.values()];
    }
    if (c.settings) d.settings = structuredClone(c.settings);
  }

  async replaceAll(data: AppData): Promise<void> {
    this.data = structuredClone(data);
  }

  async clear(): Promise<void> {
    this.data = null;
  }
}
