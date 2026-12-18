import { describe, expect, it } from 'vitest';
import { buildBackup, parseBackupText, validateBackup } from '../src/domain/backup.ts';
import { dayStats } from '../src/domain/stats.ts';
import { MemoryStorage } from '../src/storage/memory.ts';
import { AppService } from '../src/services/appService.ts';
import { TestClock, input, makeService } from './helpers.ts';

const D18 = '2026-12-18';

describe('إضافة وتعديل وحذف المهام', () => {
  it('إضافة مهمة يومية تظهر اليوم بسجل واحد', async () => {
    const { svc } = await makeService();
    await svc.createTask(input({ title: 'قراءة القرآن' }));
    const list = svc.executionsOn(D18);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ title: 'قراءة القرآن', status: 'pending', categoryName: 'شخصي' });
  });

  it('رفض مهمة بدون اسم أو بتاريخ نهاية قبل البداية', async () => {
    const { svc } = await makeService();
    await expect(svc.createTask(input({ title: '  ' }))).rejects.toThrow();
    await expect(svc.createTask(input({ endDate: '2026-12-01' }))).rejects.toThrow();
    await expect(svc.createTask(input({ kind: 'weekdays', weekdays: [] }))).rejects.toThrow();
  });

  it('مهمة بتاريخ بداية قديم لا تنشئ سجلات بأثر رجعي', async () => {
    const { svc } = await makeService();
    await svc.createTask(input({ startDate: '2026-12-01' }));
    expect(svc.allExecutions()).toHaveLength(1);
    expect(svc.allExecutions()[0].date).toBe(D18);
  });

  it('تعديل الاسم يغيّر اليوم الحالي ولا يغيّر سجلات الأيام السابقة', async () => {
    const { svc, clock } = await makeService();
    const t = await svc.createTask(input({ title: 'اسم قديم' }));
    await svc.toggleDone(`${t.id}|${D18}`);
    clock.set('2026-12-19T09:00:00+02:00');
    await svc.updateTask(t.id, input({ title: 'اسم جديد', priority: 'high' }));
    expect(svc.executionsOn('2026-12-18')[0]).toMatchObject({ title: 'اسم قديم', status: 'done', priority: 'medium' });
    expect(svc.executionsOn('2026-12-19')[0]).toMatchObject({ title: 'اسم جديد', priority: 'high' });
  });

  it('الحذف يبقي سجلات الماضي ويشيل الجاي غير المنجز', async () => {
    const { svc, clock } = await makeService();
    const t = await svc.createTask(input());
    await svc.toggleDone(`${t.id}|${D18}`);
    clock.set('2026-12-19T09:00:00+02:00');
    await svc.rollover();
    expect(svc.executionsOn('2026-12-19')).toHaveLength(1);
    await svc.deleteTask(t.id);
    expect(svc.listTasks()).toHaveLength(0);
    expect(svc.executionsOn('2026-12-18')).toHaveLength(1); // التاريخ محفوظ
    expect(svc.executionsOn('2026-12-18')[0].status).toBe('done');
    expect(svc.executionsOn('2026-12-19')).toHaveLength(0); // مستحقة اليوم ولم تنجز: اتشالت
    clock.set('2026-12-20T09:00:00+02:00');
    await svc.rollover();
    expect(svc.executionsOn('2026-12-20')).toHaveLength(0);
  });

  it('تغيير نوع التكرار يشيل سجل اليوم لو لم يعد مستحقًا', async () => {
    const { svc } = await makeService();
    const t = await svc.createTask(input({ kind: 'daily' }));
    await svc.updateTask(t.id, input({ kind: 'once', startDate: '2026-12-25' }));
    expect(svc.executionsOn(D18)).toHaveLength(0);
  });

  it('إيقاف التكرار مؤقتًا ثم استئنافه', async () => {
    const { svc, clock } = await makeService();
    const t = await svc.createTask(input());
    await svc.setPaused(t.id, true);
    expect(svc.executionsOn(D18)).toHaveLength(0);
    clock.set('2026-12-19T09:00:00+02:00');
    await svc.rollover();
    expect(svc.executionsOn('2026-12-19')).toHaveLength(0);
    await svc.setPaused(t.id, false);
    expect(svc.executionsOn('2026-12-19')).toHaveLength(1);
  });
});

describe('المهام المتكررة عبر الأيام', () => {
  it('الإنجاز بيخص اليوم فقط، وبكرة سجل جديد مستقل', async () => {
    const { svc, clock } = await makeService();
    const t = await svc.createTask(input());
    await svc.toggleDone(`${t.id}|${D18}`);
    clock.set('2026-12-19T08:00:00+02:00');
    await svc.rollover();
    expect(svc.executionsOn('2026-12-18')[0].status).toBe('done');
    expect(svc.executionsOn('2026-12-19')[0].status).toBe('pending');
  });

  it('التطبيق مقفول عدة أيام: كل يوم يتعمل له سجل واحد غير منجز', async () => {
    const { svc, clock } = await makeService();
    await svc.createTask(input());
    clock.set('2026-12-22T08:00:00+02:00');
    await svc.rollover();
    const all = svc.allExecutions().map((e) => e.date).sort();
    expect(all).toEqual(['2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22']);
    expect(svc.allExecutions().filter((e) => e.date < '2026-12-22').every((e) => e.status === 'pending')).toBe(true);
  });

  it('أيام محددة (السبت–الخميس) لا تظهر الجمعة', async () => {
    const { svc, clock } = await makeService();
    await svc.createTask(input({ title: 'مراجعة الحسابات', kind: 'weekdays', weekdays: [6, 0, 1, 2, 3, 4], startDate: '2026-12-12' }));
    expect(svc.executionsOn(D18)).toHaveLength(0); // جمعة
    clock.set('2026-12-19T08:00:00+02:00');
    await svc.rollover();
    expect(svc.executionsOn('2026-12-19')).toHaveLength(1); // سبت
  });

  it('المهمة المنتهية تتوقف عن الظهور وتبقى سجلاتها', async () => {
    const { svc, clock } = await makeService();
    await svc.createTask(input({ endDate: '2026-12-19' }));
    clock.set('2026-12-22T08:00:00+02:00');
    await svc.rollover();
    expect(svc.allExecutions().map((e) => e.date).sort()).toEqual(['2026-12-18', '2026-12-19']);
  });

  it('مهمة لمرة واحدة بتاريخ مستقبلي تظهر في يومها فقط', async () => {
    const { svc, clock } = await makeService();
    await svc.createTask(input({ title: 'دفع فاتورة', kind: 'once', startDate: '2026-12-20' }));
    expect(svc.allExecutions()).toHaveLength(0);
    clock.set('2026-12-20T08:00:00+02:00');
    await svc.rollover();
    expect(svc.executionsOn('2026-12-20')).toHaveLength(1);
    clock.set('2026-12-21T08:00:00+02:00');
    await svc.rollover();
    expect(svc.executionsOn('2026-12-21')).toHaveLength(0);
  });
});

describe('إعادة تشغيل التطبيق لا تكرر السجلات', () => {
  it('init مرتين على نفس التخزين + rollover متكرر', async () => {
    const storage = new MemoryStorage();
    const clock = new TestClock();
    const a = await makeService(storage, clock);
    const t = await a.svc.createTask(input());
    await a.svc.toggleDone(`${t.id}|${D18}`);
    await a.svc.flush();

    const b = new AppService(storage, clock.now);
    await b.init();
    await b.rollover();
    await b.rollover();
    expect(b.allExecutions()).toHaveLength(1);
    expect(b.allExecutions()[0].status).toBe('done'); // البيانات اتحفظت

    // حتى لو lastMaterialized رجع لورا: مفيش تكرار
    await b.updateSettings({ lastMaterialized: '2026-12-10' });
    await b.rollover();
    expect(b.allExecutions().filter((e) => e.taskId === t.id && e.date === D18)).toHaveLength(1);
  });
});

describe('التأجيل والترحيل', () => {
  it('تأجيل لبكرة: الأصلي مؤجل (مش مكتمل) وسجل واحد جديد مرحّل', async () => {
    const { svc } = await makeService();
    const t = await svc.createTask(input({ kind: 'once', startDate: D18, title: 'مكالمة' }));
    await svc.postpone(`${t.id}|${D18}`, '2026-12-19');
    const orig = svc.executionsOn(D18)[0];
    expect(orig).toMatchObject({ status: 'postponed', postponedTo: '2026-12-19' });
    const moved = svc.executionsOn('2026-12-19');
    expect(moved).toHaveLength(1);
    expect(moved[0]).toMatchObject({ status: 'pending', carriedFrom: D18, title: 'مكالمة' });
    expect(dayStats(svc.executionsOn(D18))).toMatchObject({ total: 1, done: 0, postponed: 1, percent: 0 });
  });

  it('تأجيل مهمة يومية لبكرة لا ينتج نسختين في بكرة', async () => {
    const { svc, clock } = await makeService();
    const t = await svc.createTask(input());
    await svc.postpone(`${t.id}|${D18}`, '2026-12-19');
    clock.set('2026-12-19T08:00:00+02:00');
    await svc.rollover();
    const d19 = svc.executionsOn('2026-12-19');
    expect(d19).toHaveLength(1);
    expect(d19[0].carriedFrom).toBe(D18);
  });

  it('لا يمكن إكمال المؤجلة، ولا تأجيل المكتملة', async () => {
    const { svc } = await makeService();
    const t = await svc.createTask(input({ kind: 'once' }));
    const key = `${t.id}|${D18}`;
    await svc.postpone(key, '2026-12-20');
    await svc.toggleDone(key);
    expect(svc.executionsOn(D18)[0].status).toBe('postponed');
    const t2 = await svc.createTask(input({ title: 'ثانية', kind: 'once' }));
    await svc.toggleDone(`${t2.id}|${D18}`);
    await svc.postpone(`${t2.id}|${D18}`, '2026-12-20');
    expect(svc.executionsOn(D18).find((e) => e.taskId === t2.id)!.status).toBe('done');
  });

  it('رفض التأجيل لتاريخ غير بعد اليوم', async () => {
    const { svc } = await makeService();
    const t = await svc.createTask(input({ kind: 'once' }));
    await expect(svc.postpone(`${t.id}|${D18}`, D18)).rejects.toThrow();
  });

  it('إعادة التأجيل لتاريخ آخر تنقل السجل المرحّل بدون تكرار', async () => {
    const { svc } = await makeService();
    const t = await svc.createTask(input({ kind: 'once' }));
    const key = `${t.id}|${D18}`;
    await svc.postpone(key, '2026-12-19');
    await svc.postpone(key, '2026-12-22');
    expect(svc.executionsOn('2026-12-19')).toHaveLength(0);
    expect(svc.executionsOn('2026-12-22')).toHaveLength(1);
    expect(svc.postponedList()).toHaveLength(1);
  });

  it('إلغاء التأجيل يرجّع المهمة ويشيل النسخة المرحّلة', async () => {
    const { svc } = await makeService();
    const t = await svc.createTask(input({ kind: 'once' }));
    const key = `${t.id}|${D18}`;
    await svc.postpone(key, '2026-12-19');
    await svc.unpostpone(key);
    expect(svc.executionsOn(D18)[0].status).toBe('pending');
    expect(svc.executionsOn('2026-12-19')).toHaveLength(0);
  });
});

describe('نسبة الإنجاز في اليوم', () => {
  it('3 مهام: إنجاز واحدة = 33%، وكلهم = 100%', async () => {
    const { svc } = await makeService();
    const a = await svc.createTask(input({ title: 'أ' }));
    const b = await svc.createTask(input({ title: 'ب' }));
    const c = await svc.createTask(input({ title: 'ج' }));
    await svc.toggleDone(`${a.id}|${D18}`);
    expect(dayStats(svc.executionsOn(D18)).percent).toBe(33);
    await svc.toggleDone(`${b.id}|${D18}`);
    await svc.toggleDone(`${c.id}|${D18}`);
    expect(dayStats(svc.executionsOn(D18)).percent).toBe(100);
    await svc.toggleDone(`${c.id}|${D18}`); // إلغاء الإنجاز
    expect(dayStats(svc.executionsOn(D18)).percent).toBe(67);
  });

  it('إعادة ترتيب المهام تُحفظ', async () => {
    const { svc } = await makeService();
    const a = await svc.createTask(input({ title: 'أ' }));
    const b = await svc.createTask(input({ title: 'ب' }));
    await svc.reorder(D18, [`${b.id}|${D18}`, `${a.id}|${D18}`]);
    expect(svc.executionsOn(D18).map((e) => e.title)).toEqual(['ب', 'أ']);
  });
});

describe('التصنيفات', () => {
  it('إعادة تسمية تصنيف لا تغيّر اسمه في سجلات الأيام السابقة', async () => {
    const { svc, clock } = await makeService();
    const t = await svc.createTask(input({ categoryId: 'health' }));
    expect(svc.executionsOn(D18)[0].categoryName).toBe('الصحة');
    clock.set('2026-12-19T08:00:00+02:00');
    await svc.rollover();
    await svc.renameCategory('health', 'الصحة والرياضة');
    expect(svc.executionsOn(D18)[0].categoryName).toBe('الصحة');
    expect(svc.executionsOn('2026-12-19')[0].categoryName).toBe('الصحة والرياضة');
    expect(t.categoryId).toBe('health');
  });
});

describe('النسخ الاحتياطي', () => {
  it('تصدير ثم استيراد يعيد نفس البيانات تمامًا بعد تصفير', async () => {
    const { svc, clock } = await makeService();
    const t = await svc.createTask(input({ title: 'تمرين' }));
    await svc.toggleDone(`${t.id}|${D18}`);
    clock.set('2026-12-19T08:00:00+02:00');
    await svc.rollover();
    const before = svc.exportData();
    const text = JSON.stringify(buildBackup(before, clock.now()));

    await svc.reset();
    expect(svc.allExecutions().length).toBe(0);

    const v = parseBackupText(text);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    await svc.replaceAll(v.data);
    expect(svc.listTasks().map((x) => x.title)).toEqual(['تمرين']);
    expect(svc.executionsOn(D18)[0].status).toBe('done');
    expect(svc.executionsOn('2026-12-19')).toHaveLength(1);
  });

  it('رفض ملفات تالفة أو مزورة', () => {
    expect(parseBackupText('not json').ok).toBe(false);
    expect(validateBackup({ app: 'other' }).ok).toBe(false);
    expect(validateBackup({ app: 'engaz', schemaVersion: 99, data: {} }).ok).toBe(false);
    expect(validateBackup({ app: 'engaz', schemaVersion: 1, data: { tasks: [], executions: [{}], categories: [] } }).ok).toBe(false);
  });

  it('رفض سجلين لنفس المهمة في نفس اليوم ومفتاح غير مطابق', async () => {
    const { svc } = await makeService();
    const t = await svc.createTask(input());
    const data = svc.exportData();
    const e = data.executions[0];
    const dup = validateBackup({ app: 'engaz', schemaVersion: 1, data: { ...data, executions: [e, { ...e }] } });
    expect(dup.ok).toBe(false);
    const bad = validateBackup({ app: 'engaz', schemaVersion: 1, data: { ...data, executions: [{ ...e, key: 'x|y' }] } });
    expect(bad.ok).toBe(false);
    expect(t.id).toBeTruthy();
  });
});

describe('تكامل الـ Widget', () => {
  it('اللقطة: النسب محسوبة مسبقًا ومهام الأيام الجاية من نفس قاعدة التكرار', async () => {
    const { svc } = await makeService();
    const a = await svc.createTask(input({ title: 'يومية' }));
    await svc.createTask(input({ title: 'أسبوعية', kind: 'weekly', startDate: '2026-12-25' }));
    const snap = svc.widgetSnapshot();
    const today = snap.days[D18];
    expect(today.total).toBe(1);
    expect(today.tasks[0]).toMatchObject({ key: `${a.id}|${D18}`, title: 'يومية', done: false });
    expect(today.percentByDone).toEqual([0, 100]);
    expect(snap.days['2026-12-19'].tasks.map((x) => x.title)).toEqual(['يومية']);
    expect(snap.days['2026-12-25'].tasks.map((x) => x.title).sort()).toEqual(['أسبوعية', 'يومية']);
    expect(Object.keys(snap.days)).toHaveLength(15);
  });

  it('تطبيق إنجازات الـ Widget عند فتح التطبيق، وتجاهل المفاتيح غير الموجودة', async () => {
    const { svc } = await makeService();
    const a = await svc.createTask(input());
    const r = await svc.applyWidgetActions([
      { key: `${a.id}|${D18}`, done: true, at: '2026-12-18T07:00:00.000Z' },
      { key: 'ghost|2026-12-18', done: true, at: '2026-12-18T07:00:00.000Z' },
    ]);
    expect(r).toEqual({ applied: 1, skipped: 1 });
    expect(svc.executionsOn(D18)[0]).toMatchObject({ status: 'done', completedAt: '2026-12-18T07:00:00.000Z' });
    // إنجاز لسه ما اتعملش له سجل (يوم بكرة) بيتطبق بعد rollover
    await svc.applyWidgetActions([{ key: `${a.id}|${D18}`, done: false, at: '2026-12-18T08:00:00.000Z' }]);
    expect(svc.executionsOn(D18)[0].status).toBe('pending');
  });

  it('مهمة اتحذفت من الأيام الجاية تختفي من لقطة الـ Widget', async () => {
    const { svc } = await makeService();
    const a = await svc.createTask(input());
    await svc.deleteTask(a.id);
    expect(svc.widgetSnapshot().days['2026-12-19'].tasks).toHaveLength(0);
  });
});
