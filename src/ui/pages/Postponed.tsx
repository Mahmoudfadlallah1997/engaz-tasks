import { useState } from 'react';
import { formatShort } from '../../domain/dates.ts';
import { useToast } from '../feedback.tsx';
import { useData } from '../hooks.tsx';
import { UndoIcon, ClockIcon } from '../icons.tsx';
import { PostponeDialog } from '../TaskForm.tsx';

/** قائمة مستقلة بالمهام المؤجلة */
export function PostponedList() {
  const svc = useData();
  const toast = useToast();
  const [edit, setEdit] = useState<string | null>(null);
  const list = svc.postponedList();
  const editing = edit ? svc.allExecutions().find((e) => e.key === edit) : undefined;

  if (list.length === 0) return <div className="empty">مفيش مهام مؤجلة</div>;
  return (
    <>
      <div className="stack">
        {list.map(({ exec: e, target }) => (
          <div className="card" key={e.key}>
            <div className="row">
              <div className="grow">
                <div className="t-title">{e.title}</div>
                <div className="muted small">
                  التاريخ الأصلي: {formatShort(e.date)} ← مؤجلة إلى: {e.postponedTo ? formatShort(e.postponedTo) : '—'}
                </div>
                <div className="t-meta">
                  <span className="badge">{e.categoryName}</span>
                  {target?.status === 'done' && <span className="badge p-low">اتنجزت في الموعد الجديد</span>}
                  {target?.status === 'pending' && <span className="badge p-medium">لسه مستنية</span>}
                  {!target && <span className="badge">—</span>}
                </div>
              </div>
              <button className="icon-btn" aria-label="تغيير التاريخ" onClick={() => setEdit(e.key)}><ClockIcon /></button>
              <button className="icon-btn" aria-label="إلغاء التأجيل" onClick={() => void svc.unpostpone(e.key).then(() => toast('اتلغى التأجيل'))}><UndoIcon /></button>
            </div>
          </div>
        ))}
      </div>
      {editing && (
        <PostponeDialog
          fromDate={editing.date}
          onClose={() => setEdit(null)}
          onPick={async (d) => {
            try {
              await svc.postpone(editing.key, d);
              toast('تم تغيير التاريخ');
            } catch (e) {
              toast((e as Error).message);
            }
            setEdit(null);
          }}
        />
      )}
    </>
  );
}
