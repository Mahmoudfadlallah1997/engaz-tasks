import { useState, type ReactNode } from 'react';
import { addDays, addMonths, formatLong, formatShort, monthNameAr, n, parseKey, weekday } from '../../domain/dates.ts';
import { daysToCsv } from '../../domain/csv.ts';
import { dayReport, monthlyReport, rangeReport, weeklyReport, yearlyReport } from '../../domain/reports.ts';
import type { RangeReport } from '../../domain/reports.ts';
import { WEEKDAY_LABEL } from '../../domain/types.ts';
import { saveTextFile } from '../../services/backupIO.ts';
import { BarChart, LineChart } from '../charts.tsx';
import { useToast } from '../feedback.tsx';
import { useData, useToday } from '../hooks.tsx';
import { ChevronLeft, ChevronRight } from '../icons.tsx';
import { DayDetail } from './DayDetail.tsx';

type Tab = 'day' | 'week' | 'month' | 'year' | 'custom';
const TABS: [Tab, string][] = [['day', 'يومي'], ['week', 'أسبوعي'], ['month', 'شهري'], ['year', 'سنوي'], ['custom', 'فترة مخصصة']];

const pct = (v: number | null) => (v === null ? '—' : `${n(v)}٪`);

function Nav({ label, onPrev, onNext }: { label: string; onPrev: () => void; onNext: () => void }) {
  return (
    <div className="cal-head">
      <button className="icon-btn" onClick={onPrev} aria-label="السابق"><ChevronRight /></button>
      <b>{label}</b>
      <button className="icon-btn" onClick={onNext} aria-label="التالي"><ChevronLeft /></button>
    </div>
  );
}

function Summary({ r }: { r: RangeReport }) {
  return (
    <div className="stat-grid">
      <div className="stat"><b>{n(r.total)}</b><span>إجمالي المهام</span></div>
      <div className="stat"><b>{n(r.done)}</b><span>المكتملة</span></div>
      <div className="stat"><b>{n(r.pending)}</b><span>غير المكتملة</span></div>
      <div className="stat"><b>{n(r.postponed)}</b><span>المؤجلة</span></div>
      <div className="stat"><b>{pct(r.avgPercent)}</b><span>متوسط نسبة الإنجاز</span></div>
      <div className="stat"><b>{n(r.committedDays)}</b><span>أيام الالتزام</span></div>
      <div className="stat"><b>{r.best ? `${formatShort(r.best.date)} (${pct(r.best.percent)})` : '—'}</b><span>أفضل يوم</span></div>
      <div className="stat"><b>{r.worst ? `${formatShort(r.worst.date)} (${pct(r.worst.percent)})` : '—'}</b><span>أقل يوم</span></div>
    </div>
  );
}

export function HistoryPage() {
  const svc = useData();
  const today = useToday();
  const toast = useToast();
  const weekStart = svc.getSettings().weekStart;
  const [tab, setTab] = useState<Tab>('day');
  const [day, setDay] = useState(today);
  const [weekAnchor, setWeekAnchor] = useState(today);
  const t = parseKey(today);
  const [ym, setYm] = useState({ y: t.y, m: t.m });
  const [year, setYear] = useState(t.y);
  const [from, setFrom] = useState(addDays(today, -29));
  const [to, setTo] = useState(today);
  const all = svc.allExecutions();

  const exportDays = async (r: RangeReport, name: string) => {
    toast(await saveTextFile(`engaz-${name}.csv`, daysToCsv(r.days), 'text/csv'));
  };

  let body: ReactNode = null;
  if (tab === 'day') {
    body = (
      <>
        <Nav label={formatLong(day)} onPrev={() => setDay(addDays(day, -1))} onNext={() => setDay(addDays(day, 1))} />
        <input type="date" value={day} max={today} onChange={(e) => e.target.value && setDay(e.target.value)} style={{ marginBottom: 12 }} />
        <DayDetail report={dayReport(all, day)} future={day > today} />
      </>
    );
  } else if (tab === 'week') {
    const r = weeklyReport(all, weekAnchor, weekStart, today);
    body = (
      <>
        <Nav label={`${formatShort(r.from)} – ${formatShort(r.to)}`} onPrev={() => setWeekAnchor(addDays(weekAnchor, -7))} onNext={() => setWeekAnchor(addDays(weekAnchor, 7))} />
        <div className="card" style={{ marginBottom: 12 }}>
          <BarChart items={r.days.map((d) => ({ label: WEEKDAY_LABEL[weekday(d.date)].slice(0, 3), value: d.percent, title: `${formatShort(d.date)}: ${pct(d.percent)}` }))} />
        </div>
        <Summary r={r} />
        <button className="btn sm" style={{ marginTop: 12 }} onClick={() => void exportDays(r, `week-${r.from}`)}>تصدير CSV</button>
      </>
    );
  } else if (tab === 'month') {
    const r = monthlyReport(all, ym.y, ym.m, today);
    const d = r.deltaAvg;
    body = (
      <>
        <Nav label={`${monthNameAr(ym.m)} ${n(ym.y).replace(/٬/g, '')}`} onPrev={() => setYm(addMonths(ym.y, ym.m, -1))} onNext={() => setYm(addMonths(ym.y, ym.m, 1))} />
        <div className="card" style={{ marginBottom: 12 }}>
          <LineChart items={r.days.map((x) => ({ label: n(parseKey(x.date).d), value: x.percent, title: `${formatShort(x.date)}: ${pct(x.percent)}` }))} />
        </div>
        <Summary r={r} />
        <div className="card" style={{ marginTop: 12 }}>
          <b>مقارنة بالشهر السابق</b>
          <p className="muted" style={{ margin: '6px 0 0' }}>
            {d === null ? 'لا توجد بيانات كافية للمقارنة.' : d === 0 ? 'نفس مستوى الشهر السابق.' : d > 0 ? `أعلى بـ ${n(d)} نقطة مئوية من الشهر السابق (${pct(r.previous.avgPercent)}).` : `أقل بـ ${n(-d)} نقطة مئوية من الشهر السابق (${pct(r.previous.avgPercent)}).`}
          </p>
        </div>
        <button className="btn sm" style={{ marginTop: 12 }} onClick={() => void exportDays(r, `${ym.y}-${String(ym.m).padStart(2, '0')}`)}>تصدير CSV</button>
      </>
    );
  } else if (tab === 'year') {
    const r = yearlyReport(all, year, today);
    body = (
      <>
        <Nav label={n(year).replace(/٬/g, '')} onPrev={() => setYear(year - 1)} onNext={() => setYear(year + 1)} />
        <div className="card" style={{ marginBottom: 12 }}>
          <BarChart items={r.months.map((m) => ({ label: monthNameAr(m.month).slice(0, 4), value: m.avgPercent, title: `${monthNameAr(m.month)}: ${pct(m.avgPercent)}` }))} />
        </div>
        <div className="stat-grid">
          <div className="stat"><b>{n(r.totalDone)}</b><span>إجمالي المهام المنجزة</span></div>
          <div className="stat"><b>{pct(r.avgPercent)}</b><span>متوسط الإنجاز</span></div>
          <div className="stat"><b>{r.bestMonth ? `${monthNameAr(r.bestMonth.month)} (${pct(r.bestMonth.avgPercent)})` : '—'}</b><span>أكثر الشهور إنتاجية</span></div>
          <div className="stat"><b>{r.worstMonth ? `${monthNameAr(r.worstMonth.month)} (${pct(r.worstMonth.avgPercent)})` : '—'}</b><span>أقلها</span></div>
        </div>
        <div className="card" style={{ marginTop: 12 }}>
          <b>مقارنة الشهور</b>
          {r.months.map((m) => (
            <div className="list-item" key={m.month}>
              <span style={{ width: 70 }}>{monthNameAr(m.month)}</span>
              <div className="progress grow"><div style={{ width: `${m.avgPercent ?? 0}%` }} /></div>
              <span style={{ width: 50, textAlign: 'end' }}>{pct(m.avgPercent)}</span>
            </div>
          ))}
        </div>
      </>
    );
  } else {
    const valid = from <= to;
    const r = valid ? rangeReport(all, from, to, today) : null;
    body = (
      <>
        <div className="row">
          <div className="field grow"><label htmlFor="h-from">من</label><input id="h-from" type="date" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} /></div>
          <div className="field grow"><label htmlFor="h-to">إلى</label><input id="h-to" type="date" value={to} onChange={(e) => e.target.value && setTo(e.target.value)} /></div>
        </div>
        {!r ? (
          <div className="empty">تاريخ البداية بعد النهاية</div>
        ) : (
          <>
            <div className="card" style={{ marginBottom: 12 }}>
              {r.days.length <= 31 ? (
                <BarChart items={r.days.map((d) => ({ label: n(parseKey(d.date).d), value: d.percent, title: `${formatShort(d.date)}: ${pct(d.percent)}` }))} />
              ) : (
                <LineChart items={r.days.map((d) => ({ label: formatShort(d.date), value: d.percent }))} />
              )}
            </div>
            <Summary r={r} />
            <button className="btn sm" style={{ marginTop: 12 }} onClick={() => void exportDays(r, `${from}_${to}`)}>تصدير CSV</button>
          </>
        )}
      </>
    );
  }

  return (
    <>
      <h1 className="page-title">السجل</h1>
      <div className="tabs">
        {TABS.map(([k, label]) => <button key={k} className={`chip${tab === k ? ' on' : ''}`} onClick={() => setTab(k)}>{label}</button>)}
      </div>
      {body}
    </>
  );
}
