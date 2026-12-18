import { AppService } from '../src/services/appService.ts';
import type { TaskInput } from '../src/services/appService.ts';
import { MemoryStorage } from '../src/storage/memory.ts';
import type { Storage } from '../src/storage/types.ts';
import type { Execution, TaskDef } from '../src/domain/types.ts';

export function task(p: Partial<TaskDef> & { id: string }): TaskDef {
  return {
    title: 'مهمة',
    description: '',
    notes: '',
    kind: 'daily',
    startDate: '2026-01-01',
    endDate: null,
    weekdays: [],
    priority: 'medium',
    categoryId: 'personal',
    paused: false,
    deleted: false,
    deletedAt: null,
    trackFrom: '2026-01-01',
    order: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...p,
  };
}

export function exec(taskId: string, date: string, status: Execution['status'] = 'pending', p: Partial<Execution> = {}): Execution {
  return {
    key: `${taskId}|${date}`,
    taskId,
    date,
    status,
    title: 'مهمة ' + taskId,
    priority: 'medium',
    categoryId: 'personal',
    categoryName: 'شخصي',
    order: 0,
    completedAt: status === 'done' ? date + 'T10:00:00.000Z' : null,
    postponedTo: null,
    postponedAt: null,
    carriedFrom: null,
    ...p,
  };
}

/** ساعة قابلة للتحكم: توقيت القاهرة (شتاءً UTC+2) */
export class TestClock {
  private t: Date;
  constructor(iso = '2026-12-18T10:00:00+02:00') {
    this.t = new Date(iso);
  }
  now = (): Date => this.t;
  set(iso: string): void {
    this.t = new Date(iso);
  }
}

export async function makeService(storage: Storage = new MemoryStorage(), clock = new TestClock()) {
  const svc = new AppService(storage, clock.now);
  await svc.init();
  return { svc, storage, clock };
}

export function input(p: Partial<TaskInput> = {}): TaskInput {
  return {
    title: 'مهمة',
    kind: 'daily',
    startDate: '2026-12-18',
    priority: 'medium',
    categoryId: 'personal',
    ...p,
  };
}
