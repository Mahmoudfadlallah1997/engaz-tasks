import { formatShort, n } from '../../domain/dates.ts';
import type { DayReport } from '../../domain/reports.ts';

const STATUS: Record<string, string> = { done: 'مكتملة', pending: 'غير مكتملة', postponed: 'مؤجلة' };

/** تفاصيل يوم: المهام المستحقة والمكتملة وغير المكتملة والمؤجلة والنسبة */
export function DayDetail({ report: r, future }: { report: DayReport; future?: boolean }) {
  if (r.total === 0) return <div className="empty">{future ? 'يوم لم يأتِ بعد' : 'لا توجد بيانات لهذا اليوم'}</div>;
  return (
    <>
      <div className="stat-grid" style={{ marginBottom: 12 }}>
        <div className="stat"><b>{r.percent === null ? '—' : `${n(r.percent)}٪`}</b><span>نسبة الإنجاز</span></div>
        <div className="stat"><b>{n(r.total)}</b><span>المستحقة</span></div>
        <div className="stat"><b>{n(r.done)}</b><span>المكتملة</span></div>
        <div className="stat"><b>{n(r.pending)}</b><span>غير المكتملة</span></div>
      </div>
      {r.postponed > 0 && <p className="muted small">منها {n(r.postponed)} مؤجلة.</p>}
      <div>
        {r.executions.map((e) => (
          <div className="list-item" key={e.key}>
            <span className={`dot-s ${e.status}`} />
            <div className="grow">
              <div style={{ fontWeight: 600 }}>{e.title}</div>
              <div className="muted small">
                {STATUS[e.status]} · {e.categoryName}
                {e.carriedFrom ? ` · مرحّلة من ${formatShort(e.carriedFrom)}` : ''}
                {e.status === 'postponed' && e.postponedTo ? ` · كانت مستحقة ولم تُنجز، وتم تأجيلها إلى ${formatShort(e.postponedTo)}` : ''}
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
