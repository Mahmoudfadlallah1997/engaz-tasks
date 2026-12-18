import { useState } from 'react';
import { addMonths, formatLong, monthNameAr, n, parseKey } from '../../domain/dates.ts';
import { monthGrid } from '../../domain/calendar.ts';
import type { CalendarCell } from '../../domain/calendar.ts';
import { dayReport } from '../../domain/reports.ts';
import { WEEKDAY_LABEL } from '../../domain/types.ts';
import { Modal } from '../feedback.tsx';
import { useData, useToday } from '../hooks.tsx';
import { ChevronLeft, ChevronRight } from '../icons.tsx';
import { DayDetail } from './DayDetail.tsx';

export function CalendarPage() {
  const svc = useData();
  const today = useToday();
  const { y: ty, m: tm } = parseKey(today);
  const [ym, setYm] = useState({ y: ty, m: tm });
  const [sel, setSel] = useState<CalendarCell | null>(null);
  const weekStart = svc.getSettings().weekStart;
  const weeks = monthGrid(svc.allExecutions(), ym.y, ym.m, weekStart, today);
  const dows = Array.from({ length: 7 }, (_, i) => WEEKDAY_LABEL[(weekStart + i) % 7]);
  const go = (d: number) => setYm(addMonths(ym.y, ym.m, d));

  return (
    <>
      <h1 className="page-title">تقويم الإنجازات</h1>
      <div className="cal-head">
        {/* في RTL السهم لليمين = الشهر السابق */}
        <button className="icon-btn" onClick={() => go(-1)} aria-label="الشهر السابق"><ChevronRight /></button>
        <b>{monthNameAr(ym.m)} {n(ym.y).replace(/٬/g, '')}</b>
        <button className="icon-btn" onClick={() => go(1)} aria-label="الشهر القادم"><ChevronLeft /></button>
      </div>
      <div className="cal-grid" role="grid">
        {dows.map((d) => <div key={d} className="cal-dow">{d.slice(0, 3)}</div>)}
        {weeks.flat().map((c) => (
          <button
            key={c.date}
            className={`cell l${c.level}${c.inMonth ? '' : ' out'}${c.isFuture ? ' future' : ''}${c.isToday ? ' today' : ''}`}
            onClick={() => setSel(c)}
            aria-label={`${formatLong(c.date)}${c.percent !== null ? ` — ${c.percent}٪` : ''}`}
          >
            {n(parseKey(c.date).d)}
          </button>
        ))}
      </div>
      <div className="legend">
        <span>بدون بيانات</span><i style={{ background: 'var(--l0)' }} />
        <span style={{ marginInlineStart: 8 }}>أقل</span>
        {[1, 2, 3, 4].map((l) => <i key={l} style={{ background: `var(--l${l})` }} />)}
        <span>أكثر</span>
      </div>
      {sel && (
        <Modal title={formatLong(sel.date)} onClose={() => setSel(null)}>
          <DayDetail report={dayReport(svc.allExecutions(), sel.date)} future={sel.isFuture} />
        </Modal>
      )}
    </>
  );
}
