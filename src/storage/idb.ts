import type { AppData, Category, Execution, Settings, TaskDef } from '../domain/types.ts';
import type { Changes, Storage } from './types.ts';

const DB_NAME = 'engaz';
const DB_VERSION = 1;
const STORES = ['tasks', 'executions', 'categories', 'meta'] as const;

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('transaction aborted'));
  });
}

/** تخزين نسخة الويب (PWA) على IndexedDB. كل مجموعة تغييرات بتتكتب في عملية واحدة. */
export class IdbStorage implements Storage {
  private dbp: Promise<IDBDatabase> | null = null;

  constructor(private name: string = DB_NAME) {}

  private db(): Promise<IDBDatabase> {
    if (!this.dbp) {
      this.dbp = new Promise((resolve, reject) => {
        const open = indexedDB.open(this.name, DB_VERSION);
        open.onupgradeneeded = () => {
          const db = open.result;
          db.createObjectStore('tasks', { keyPath: 'id' });
          const ex = db.createObjectStore('executions', { keyPath: 'key' });
          ex.createIndex('date', 'date');
          db.createObjectStore('categories', { keyPath: 'id' });
          db.createObjectStore('meta', { keyPath: 'k' });
        };
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
    }
    return this.dbp;
  }

  async load(): Promise<AppData | null> {
    const db = await this.db();
    const tx = db.transaction([...STORES], 'readonly');
    const [tasks, executions, categories, meta] = await Promise.all([
      req(tx.objectStore('tasks').getAll() as IDBRequest<TaskDef[]>),
      req(tx.objectStore('executions').getAll() as IDBRequest<Execution[]>),
      req(tx.objectStore('categories').getAll() as IDBRequest<Category[]>),
      req(tx.objectStore('meta').get('settings') as IDBRequest<{ k: string; v: Settings } | undefined>),
    ]);
    if (!meta) return null;
    return { tasks, executions, categories, settings: meta.v };
  }

  async apply(c: Changes): Promise<void> {
    const db = await this.db();
    const tx = db.transaction([...STORES], 'readwrite');
    const finished = done(tx);
    for (const t of c.tasks ?? []) tx.objectStore('tasks').put(t);
    const ex = tx.objectStore('executions');
    for (const k of c.deleteExecutions ?? []) ex.delete(k);
    for (const e of c.executions ?? []) ex.put(e);
    for (const x of c.categories ?? []) tx.objectStore('categories').put(x);
    if (c.settings) tx.objectStore('meta').put({ k: 'settings', v: c.settings });
    await finished;
  }

  async replaceAll(data: AppData): Promise<void> {
    const db = await this.db();
    const tx = db.transaction([...STORES], 'readwrite');
    const finished = done(tx);
    for (const s of STORES) tx.objectStore(s).clear();
    for (const t of data.tasks) tx.objectStore('tasks').put(t);
    for (const e of data.executions) tx.objectStore('executions').put(e);
    for (const x of data.categories) tx.objectStore('categories').put(x);
    tx.objectStore('meta').put({ k: 'settings', v: data.settings });
    await finished;
  }

  async clear(): Promise<void> {
    const db = await this.db();
    const tx = db.transaction([...STORES], 'readwrite');
    const finished = done(tx);
    for (const s of STORES) tx.objectStore(s).clear();
    await finished;
  }

  close(): void {
    this.dbp?.then((d) => d.close());
    this.dbp = null;
  }
}
