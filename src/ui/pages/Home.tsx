import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useEffect, useMemo, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { cairoTime, formatLong, greeting, n } from '../../domain/dates.ts';
import { dayStats } from '../../domain/stats.ts';
import type { Execution, TaskDef } from '../../domain/types.ts';
import { useConfirm, useToast } from '../feedback.tsx';
import { useData, useToday } from '../hooks.tsx';
import { PlusIcon } from '../icons.tsx';
import { PostponeDialog, TaskForm } from '../TaskForm.tsx';
import { TaskCard } from '../TaskCard.tsx';
import { PostponedList } from './Postponed.tsx';

type Filter = 'all' | 'pending' | 'done' | 'postponed';
const FILTERS: [Filter, string][] = [
  ['all', 'الكل'],
  ['pending', 'غير مكتملة'],
  ['done', 'مكتملة'],
  ['postponed', 'مؤجلة'],
];

export function Home() {
  const svc = useData();
  const today = useToday();
  const toast = useToast();
  const confirm = useConfirm();
  const [view, setView] = useState<'today' | 'postponed'>('today');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [form, setForm] = useState<{ task?: TaskDef } | null>(null);
  const [postponing, setPostponing] = useState<Execution | null>(null);

  const all = svc.executionsOn(today);
  const s = dayStats(all);
  const settings = svc.getSettings();
  const filtering = q.trim() !== '' || filter !== 'all' || settings.hideCompleted;

  const visible = useMemo(() => {
    const needle = q.trim();
    return all.filter((e) => {
      if (needle && !e.title.includes(needle)) return false;
      if (settings.hideCompleted && e.status === 'done') return false;
      if (filter !== 'all' && e.status !== filter) return false;
      return true;
    });
  }, [all, q, filter, settings.hideCompleted]);

  // فتح مهمة من الـ Widget
  useEffect(() => {
    const h = (ev: Event) => {
      const key = (ev as CustomEvent<string>).detail;
      const task = svc.getTask(key.split('|')[0]);
      if (task && !task.deleted) setForm({ task });
    };
    window.addEventListener('engaz-open-task', h);
    return () => window.removeEventListener('engaz-open-task', h);
  }, [svc]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = (ev: DragEndEvent) => {
    if (!ev.over || ev.active.id === ev.over.id) return;
    const keys = all.map((e) => e.key);
    const from = keys.indexOf(String(ev.active.id));
    const to = keys.indexOf(String(ev.over.id));
    if (from < 0 || to < 0) return;
    void svc.reorder(today, arrayMove(keys, from, to));
  };

  const del = async (e: Execution) => {
    const ok = await confirm({
      title: 'حذف المهمة؟',
      message: 'هتتشال من قائمتك، لكن سجلها التاريخي وإنجازاتها السابقة هتفضل محفوظة.',
      confirmLabel: 'حذف',
      danger: true,
    });
    if (ok) {
      await svc.deleteTask(e.taskId);
      toast('تم الحذف');
    }
  };

  const renderCard = (e: Execution, drag?: { setNodeRef: (el: HTMLElement | null) => void; style: CSSProperties; handle: HTMLAttributes<HTMLButtonElement>; dragging: boolean }) => (
    <TaskCard
      key={e.key}
      exec={e}
      task={svc.getTask(e.taskId)}
      innerRef={drag?.setNodeRef as never}
      style={drag?.style}
      dragging={drag?.dragging}
      handleProps={drag?.handle ?? null}
      onToggle={() => void svc.toggleDone(e.key)}
      onEdit={() => {
        const t = svc.getTask(e.taskId);
        if (t) setForm({ task: t });
      }}
      onPostpone={() => setPostponing(e)}
      onDelete={() => void del(e)}
      onUnpostpone={() => void svc.unpostpone(e.key)}
    />
  );

  return (
    <>
      <div className="hello">
        <h1>{greeting(cairoTime())} 👋</h1>
        <div className="muted">{formatLong(today)}</div>
      </div>

      <div className="seg" style={{ marginBottom: 12 }}>
        <button className={view === 'today' ? 'on' : ''} onClick={() => setView('today')}>مهام اليوم</button>
        <button className={view === 'postponed' ? 'on' : ''} onClick={() => setView('postponed')}>المؤجلة</button>
      </div>

      {view === 'postponed' ? (
        <PostponedList />
      ) : (
        <>
          <div className="card">
            <div className="summary">
              <div><b>{n(s.total)}</b><span className="muted small">المطلوبة</span></div>
              <div><b>{n(s.done)}</b><span className="muted small">المكتملة</span></div>
              <div><b>{n(s.pending)}</b><span className="muted small">المتبقية</span></div>
            </div>
            <div className="row" style={{ marginTop: 12 }}>
              <div className="progress grow" role="progressbar" aria-valuenow={s.percent ?? 0} aria-valuemin={0} aria-valuemax={100}>
                <div style={{ width: `${s.percent ?? 0}%` }} />
              </div>
              <b>{s.percent === null ? '—' : `${n(s.percent)}٪`}</b>
            </div>
          </div>

          <div className="toolbar">
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث عن مهمة…" aria-label="بحث" />
          </div>
          <div className="chips" style={{ marginBottom: 6 }}>
            {FILTERS.map(([f, label]) => (
              <button key={f} className={`chip${filter === f ? ' on' : ''}`} onClick={() => setFilter(f)}>{label}</button>
            ))}
            <button className={`chip${settings.hideCompleted ? ' on' : ''}`} onClick={() => void svc.updateSettings({ hideCompleted: !settings.hideCompleted })}>
              {settings.hideCompleted ? 'إظهار المكتملة' : 'إخفاء المكتملة'}
            </button>
          </div>

          {all.length === 0 ? (
            <div className="empty">لا توجد مهام لهذا اليوم<br /><span className="small">اضغط + لإضافة مهمة</span></div>
          ) : visible.length === 0 ? (
            <div className="empty">مفيش مهام مطابقة</div>
          ) : filtering ? (
            <div className="tasks">{visible.map((e) => renderCard(e))}</div>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={visible.map((e) => e.key)} strategy={verticalListSortingStrategy}>
                <div className="tasks">
                  {visible.map((e) => (
                    <SortableRow key={e.key} id={e.key} render={(d) => renderCard(e, d)} />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}

          {s.total > 0 && s.done === s.total && <div className="celebrate">🎉 ما شاء الله! خلّصت كل مهام النهارده. استمر.</div>}

          {s.total > 0 && (
            <div className="card" style={{ marginTop: 14 }}>
              <h3 style={{ fontSize: '1rem', marginBottom: 8 }}>نسبة إنجاز اليوم</h3>
              <div className="stat-grid">
                <div className="stat"><b>{n(s.percent ?? 0)}٪</b><span>نسبة الإنجاز</span></div>
                <div className="stat"><b>{n(s.total)}</b><span>إجمالي المهام</span></div>
                <div className="stat"><b>{n(s.done)}</b><span>المكتملة</span></div>
                <div className="stat"><b>{n(s.pending)}</b><span>المتبقية</span></div>
              </div>
              {s.postponed > 0 && <p className="muted small" style={{ marginBottom: 0 }}>منها {n(s.postponed)} مؤجلة (محسوبة غير مكتملة).</p>}
            </div>
          )}
        </>
      )}

      <button className="fab" onClick={() => setForm({})} aria-label="إضافة مهمة جديدة">
        <PlusIcon />
      </button>

      {form && <TaskForm task={form.task} onClose={() => setForm(null)} />}
      {postponing && (
        <PostponeDialog
          fromDate={postponing.date}
          onClose={() => setPostponing(null)}
          onPick={async (d) => {
            try {
              await svc.postpone(postponing.key, d);
              toast('تم التأجيل');
            } catch (e) {
              toast((e as Error).message);
            }
            setPostponing(null);
          }}
        />
      )}
    </>
  );
}

function SortableRow({ id, render }: { id: string; render: (d: { setNodeRef: (el: HTMLElement | null) => void; style: CSSProperties; handle: HTMLAttributes<HTMLButtonElement>; dragging: boolean }) => ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <>
      {render({
        setNodeRef,
        style: { transform: CSS.Transform.toString(transform), transition },
        handle: { ...attributes, ...listeners } as HTMLAttributes<HTMLButtonElement>,
        dragging: isDragging,
      })}
    </>
  );
}
