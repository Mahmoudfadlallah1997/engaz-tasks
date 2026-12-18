import { useState, type CSSProperties, type HTMLAttributes, type Ref } from 'react';
import { formatShort } from '../domain/dates.ts';
import { PRIORITY_LABEL } from '../domain/types.ts';
import type { Execution, TaskDef } from '../domain/types.ts';
import { CheckIcon, ClockIcon, EditIcon, GripIcon, NoteIcon, TrashIcon, UndoIcon } from './icons.tsx';

export interface TaskCardProps {
  exec: Execution;
  task?: TaskDef;
  onToggle: () => void;
  onEdit: () => void;
  onPostpone: () => void;
  onDelete: () => void;
  onUnpostpone: () => void;
  innerRef?: Ref<HTMLDivElement>;
  style?: CSSProperties;
  dragging?: boolean;
  handleProps?: HTMLAttributes<HTMLButtonElement> | null;
}

export function TaskCard(p: TaskCardProps) {
  const { exec: e, task } = p;
  const [open, setOpen] = useState(false);
  const hasNotes = Boolean(task && (task.notes || task.description));
  const done = e.status === 'done';
  const postponed = e.status === 'postponed';
  return (
    <div
      ref={p.innerRef}
      className={`task${done ? ' done' : ''}${postponed ? ' postponed' : ''}${p.dragging ? ' dragging' : ''}`}
      style={{ ...p.style, ['--pc' as string]: `var(--p-${e.priority})` }}
    >
      {p.handleProps && (
        <button className="handle icon-btn" aria-label="اسحب لإعادة الترتيب" {...p.handleProps}>
          <GripIcon />
        </button>
      )}
      <div className="grow">
        <div className="t-title">{e.title}</div>
        <div className="t-meta">
          <span className={`badge p-${e.priority}`}>{PRIORITY_LABEL[e.priority]}</span>
          <span className="badge">{e.categoryName}</span>
          {task && task.kind !== 'once' && <span className="badge">متكررة</span>}
          {e.carriedFrom && <span className="badge">مرحّلة من {formatShort(e.carriedFrom)}</span>}
          {postponed && e.postponedTo && <span className="badge">مؤجلة إلى {formatShort(e.postponedTo)}</span>}
        </div>
        {open && hasNotes && (
          <div className="t-notes">
            {task!.description && <div>{task!.description}</div>}
            {task!.notes && <div className="muted" style={{ marginTop: task!.description ? 6 : 0 }}>{task!.notes}</div>}
          </div>
        )}
        <div className="t-actions">
          {hasNotes && (
            <button className="icon-btn" onClick={() => setOpen(!open)} aria-label="عرض الملاحظات">
              <NoteIcon />
            </button>
          )}
          {!postponed && (
            <button className="icon-btn" onClick={p.onEdit} aria-label="تعديل">
              <EditIcon />
            </button>
          )}
          {!done && !postponed && (
            <button className="icon-btn" onClick={p.onPostpone} aria-label="تأجيل">
              <ClockIcon />
            </button>
          )}
          {postponed && (
            <button className="icon-btn" onClick={p.onUnpostpone} aria-label="إلغاء التأجيل">
              <UndoIcon />
            </button>
          )}
          <button className="icon-btn" onClick={p.onDelete} aria-label="حذف">
            <TrashIcon />
          </button>
        </div>
      </div>
      {/* مربع الاختيار في نهاية المهمة */}
      <button className={`check${done ? ' on' : ''}`} onClick={p.onToggle} disabled={postponed} aria-label={done ? 'إلغاء الإنجاز' : 'تحديد كمنجزة'} aria-pressed={done}>
        <CheckIcon />
      </button>
    </div>
  );
}
