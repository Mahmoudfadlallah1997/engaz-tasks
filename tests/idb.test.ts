import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { AppService } from '../src/services/appService.ts';
import { IdbStorage } from '../src/storage/idb.ts';
import { TestClock, input } from './helpers.ts';

let n = 0;
const fresh = () => new IdbStorage('engaz-test-' + ++n);

describe('تخزين IndexedDB (تكامل)', () => {
  it('البيانات تفضل بعد "إغلاق" التطبيق وفتحه من جديد', async () => {
    const name = 'engaz-persist-test';
    const clock = new TestClock();
    const s1 = new IdbStorage(name);
    const a = new AppService(s1, clock.now);
    await a.init();
    const t = await a.createTask(input({ title: 'قراءة', description: 'وصف' }));
    await a.toggleDone(`${t.id}|2026-12-18`);
    await a.flush();
    s1.close();

    const b = new AppService(new IdbStorage(name), clock.now);
    await b.init();
    expect(b.listTasks()).toHaveLength(1);
    expect(b.listTasks()[0].description).toBe('وصف');
    expect(b.executionsOn('2026-12-18')).toHaveLength(1);
    expect(b.executionsOn('2026-12-18')[0].status).toBe('done');
    await b.rollover();
    expect(b.allExecutions()).toHaveLength(1); // مفيش تكرار بعد إعادة التشغيل
  });

  it('الحذف والتأجيل والتصفير بتتحفظ صح', async () => {
    const clock = new TestClock();
    const st = fresh();
    const a = new AppService(st, clock.now);
    await a.init();
    const t = await a.createTask(input({ kind: 'once' }));
    await a.postpone(`${t.id}|2026-12-18`, '2026-12-19');
    await a.flush();
    const data = await st.load();
    expect(data?.executions.map((e) => e.key).sort()).toEqual([`${t.id}|2026-12-18`, `${t.id}|2026-12-19`]);
    await a.deleteTask(t.id);
    await a.flush();
    expect((await st.load())?.executions.map((e) => e.date)).toEqual(['2026-12-18']);
    await a.reset();
    await a.flush();
    expect((await st.load())?.tasks).toHaveLength(0);
  });
});
