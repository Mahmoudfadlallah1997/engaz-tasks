import { n, formatShort } from '../../domain/dates.ts';
import { dashboardStats } from '../../domain/stats.ts';
import { LineChart } from '../charts.tsx';
import { useData, useToday } from '../hooks.tsx';

const pct = (v: number | null) => (v === null ? '—' : `${n(Math.round(v))}٪`);

export function StatsPage() {
  const svc = useData();
  const today = useToday();
  const d = dashboardStats(svc.allExecutions(), today);
  return (
    <>
      <h1 className="page-title">الإحصائيات</h1>
      <div className="stat-grid">
        <div className="stat"><b>{n(d.totalDone)}</b><span>مهام مكتملة منذ البداية</span></div>
        <div className="stat"><b>{n(d.committedDays)}</b><span>أيام الالتزام</span></div>
        <div className="stat"><b>{pct(d.avg7)}</b><span>متوسط آخر ٧ أيام</span></div>
        <div className="stat"><b>{pct(d.avg30)}</b><span>متوسط آخر ٣٠ يومًا</span></div>
        <div className="stat"><b>{n(d.currentStreak)}</b><span>السلسلة الحالية (يوم)</span></div>
        <div className="stat"><b>{n(d.longestStreak)}</b><span>أطول سلسلة (يوم)</span></div>
      </div>
      <div className="card" style={{ marginTop: 12 }}>
        <span className="muted small">أكثر تصنيف أنجزت فيه مهامًا</span>
        <div style={{ fontWeight: 700, fontSize: '1.15rem' }}>{d.topCategory ? `${d.topCategory.name} (${n(d.topCategory.done)} مهمة)` : '—'}</div>
      </div>
      <h2 className="section-title">تطور مستوى الإنجاز (آخر ٣٠ يومًا)</h2>
      <div className="card">
        <LineChart items={d.trend.map((t) => ({ label: formatShort(t.date), value: t.percent, title: `${formatShort(t.date)}: ${t.percent === null ? 'لا مهام' : t.percent + '٪'}` }))} />
      </div>
      <p className="muted small" style={{ marginTop: 14 }}>
        يوم الالتزام هو اليوم الذي اكتملت فيه كل المهام المستحقة. الأيام الخالية من المهام لا تُحتسب، ولا تكسر السلسلة.
      </p>
    </>
  );
}
