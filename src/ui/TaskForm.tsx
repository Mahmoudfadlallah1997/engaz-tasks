import { useState } from 'react';
import { WEEKDAY_LABEL, KIND_LABEL, PRIORITY_LABEL } from '../domain/types.ts';
import type { Priority, TaskDef, TaskKind } from '../domain/types.ts';
import { isValidKey } from '../domain/dates.ts';
import { useService } from './hooks.tsx';
import { Modal, useToast } from './feedback.tsx';

const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5];
const KINDS: TaskKind[] = ['once', 'daily', 'weekly', 'monthly', 'weekdays'];

export function TaskForm({ task, onClose }: { task?: TaskDef; onClose: () => void }) {
  const svc = useService();
  const toast = useToast();
  const today = svc.today();
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [notes, setNotes] = useState(task?.notes ?? '');
  const [kind, setKind] = useState<TaskKind>(task?.kind ?? 'once');
  const [startDate, setStartDate] = useState(task?.startDate ?? today);
  const [endDate, setEndDate] = useState(task?.endDate ?? '');
  const [weekdays, setWeekdays] = useState<number[]>(task?.weekdays ?? []);
  const [priority, setPriority] = useState<Priority>(task?.priority ?? 'medium');
  const [categoryId, setCategoryId] = useState(task?.categoryId ?? 'personal');
  const [paused, setPaused] = useState(task?.paused ?? false);
  const [busy, setBusy] = useState(false);

  const cats = svc.getCategories().filter((c) => !c.archived || c.id === categoryId);

  async function save() {
    if (busy) return;
    if (!title.trim()) return toast('اكتب اسم المهمة');
    if (!isValidKey(startDate)) return toast('تاريخ البداية غير صالح');
    setBusy(true);
    try {
      const input = {
        title,
        description,
        notes,
        kind,
        startDate,
        endDate: endDate || null,
        weekdays,
        priority,
        categoryId,
      };
      if (task) {
        await svc.updateTask(task.id, input);
        if (paused !== task.paused) await svc.setPaused(task.id, paused);
        toast('تم حفظ التعديلات');
      } else {
        await svc.createTask(input);
        toast('تمت إضافة المهمة');
      }
      onClose();
    } catch (e) {
      toast((e as Error).message || 'حصل خطأ');
      setBusy(false);
    }
  }

  const toggleDay = (d: number) => setWeekdays((w) => (w.includes(d) ? w.filter((x) => x !== d) : [...w, d]));

  return (
    <Modal
      title={task ? 'تعديل المهمة' : 'مهمة جديدة'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>إلغاء</button>
          <button className="btn primary" onClick={save} disabled={busy}>حفظ</button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="f-title">اسم المهمة</label>
        <input id="f-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus placeholder="مثال: قراءة القرآن" />
      </div>
      <div className="field">
        <label htmlFor="f-desc">وصف (اختياري)</label>
        <input id="f-desc" type="text" value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>

      <div className="field">
        <span className="label">نوع المهمة</span>
        <div className="chips">
          {KINDS.map((k) => (
            <button key={k} className={`chip${kind === k ? ' on' : ''}`} onClick={() => setKind(k)}>
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>
      </div>

      {kind === 'weekdays' && (
        <div className="field">
          <span className="label">الأيام</span>
          <div className="chips">
            {WEEK_ORDER.map((d) => (
              <button key={d} className={`chip${weekdays.includes(d) ? ' on' : ''}`} onClick={() => toggleDay(d)}>
                {WEEKDAY_LABEL[d]}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="field grow">
          <label htmlFor="f-start">{kind === 'once' ? 'التاريخ' : 'تاريخ البداية'}</label>
          <input id="f-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </div>
        {kind !== 'once' && (
          <div className="field grow">
            <label htmlFor="f-end">تاريخ النهاية (اختياري)</label>
            <input id="f-end" type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
        )}
      </div>
      {kind === 'weekly' && <p className="muted small" style={{ marginTop: -6 }}>تتكرر كل أسبوع في نفس يوم تاريخ البداية.</p>}
      {kind === 'monthly' && <p className="muted small" style={{ marginTop: -6 }}>تتكرر كل شهر في نفس اليوم من الشهر (وآخر يوم لو الشهر أقصر).</p>}

      <div className="field">
        <span className="label">الأولوية</span>
        <div className="seg">
          {(['high', 'medium', 'low'] as Priority[]).map((p) => (
            <button key={p} className={priority === p ? 'on' : ''} onClick={() => setPriority(p)}>
              {PRIORITY_LABEL[p]}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <label htmlFor="f-cat">التصنيف</label>
        <select id="f-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          {cats.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="f-notes">ملاحظات إضافية</label>
        <textarea id="f-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>

      {task && task.kind !== 'once' && (
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <span>إيقاف التكرار مؤقتًا</span>
          <input type="checkbox" className="switch" checked={paused} onChange={(e) => setPaused(e.target.checked)} aria-label="إيقاف التكرار مؤقتًا" />
        </div>
      )}
      {task && <p className="muted small">التعديل بيسري من اليوم، وسجلات الأيام السابقة بتفضل زي ما هي.</p>}
    </Modal>
  );
}

export function PostponeDialog({ fromDate, onPick, onClose }: { fromDate: string; onPick: (d: string) => void; onClose: () => void }) {
  const next = (() => {
    const [y, m, d] = fromDate.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + 1));
    return dt.toISOString().slice(0, 10);
  })();
  const [date, setDate] = useState(next);
  return (
    <Modal
      title="تأجيل المهمة"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>إلغاء</button>
          <button className="btn primary" onClick={() => onPick(date)} disabled={!isValidKey(date) || date <= fromDate}>تأجيل لهذا اليوم</button>
        </>
      }
    >
      <button className="btn primary" style={{ width: '100%', marginBottom: 14 }} onClick={() => onPick(next)}>
        تأجيل إلى غدًا
      </button>
      <div className="field">
        <label htmlFor="pp-date">أو اختر تاريخًا آخر</label>
        <input id="pp-date" type="date" value={date} min={next} onChange={(e) => setDate(e.target.value)} />
      </div>
      <p className="muted small">المهمة المؤجلة لا تُحسب مكتملة، وبتفضل ظاهرة في سجل اليوم كـ «مستحقة ولم تُنجز ثم أُجّلت».</p>
    </Modal>
  );
}
