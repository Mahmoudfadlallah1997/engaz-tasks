export interface Pt {
  label: string;
  value: number | null;
  title?: string;
}

/** أعمدة SVG بسيطة (0–100%) — الأعمدة الفاضية (null) بتظهر باهتة */
export function BarChart({ items, height = 150 }: { items: Pt[]; height?: number }) {
  const W = 320;
  const pad = 18;
  const n = Math.max(items.length, 1);
  const gap = n > 20 ? 2 : 6;
  const bw = (W - gap * (n + 1)) / n;
  const H = height;
  const plot = H - pad - 6;
  const every = n > 16 ? Math.ceil(n / 8) : 1;
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="رسم بياني للإنجاز">
      {[0, 50, 100].map((g) => (
        <line key={g} className="grid" x1="0" x2={W} y1={6 + plot - (plot * g) / 100} y2={6 + plot - (plot * g) / 100} />
      ))}
      {items.map((it, i) => {
        const x = gap + i * (bw + gap);
        const v = it.value ?? 0;
        const h = Math.max((plot * v) / 100, it.value === null ? 3 : 2);
        return (
          <g key={i}>
            <rect className={`bar${it.value === null ? ' dim' : ''}`} x={x} y={6 + plot - h} width={bw} height={h} rx={Math.min(4, bw / 2)}>
              <title>{it.title ?? `${it.label}: ${it.value ?? '—'}`}</title>
            </rect>
            {i % every === 0 && (
              <text x={x + bw / 2} y={H - 4} textAnchor="middle">
                {it.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** خط اتجاه: القيم الفاضية بتقطع الخط */
export function LineChart({ items, height = 140 }: { items: Pt[]; height?: number }) {
  const W = 320;
  const H = height;
  const padX = 8;
  const plot = H - 28;
  const n = Math.max(items.length - 1, 1);
  const xy = (i: number, v: number): [number, number] => [padX + ((W - padX * 2) * i) / n, 6 + plot - (plot * v) / 100];
  const segs: string[] = [];
  let cur: string[] = [];
  items.forEach((it, i) => {
    if (it.value === null) {
      if (cur.length) segs.push(cur.join(' '));
      cur = [];
    } else {
      const [x, y] = xy(i, it.value);
      cur.push(`${cur.length ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`);
    }
  });
  if (cur.length) segs.push(cur.join(' '));
  const every = Math.ceil(items.length / 6);
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="تطور مستوى الإنجاز">
      {[0, 50, 100].map((g) => (
        <line key={g} className="grid" x1="0" x2={W} y1={6 + plot - (plot * g) / 100} y2={6 + plot - (plot * g) / 100} />
      ))}
      {segs.map((d, i) => (
        <path key={i} className="line" d={d} />
      ))}
      {items.map((it, i) => {
        if (it.value === null) return null;
        const [x, y] = xy(i, it.value);
        return <circle key={i} className="dot" cx={x} cy={y} r="2.6"><title>{it.title ?? `${it.label}: ${it.value}%`}</title></circle>;
      })}
      {items.map((it, i) =>
        i % every === 0 ? (
          <text key={'t' + i} x={xy(i, 0)[0]} y={H - 4} textAnchor="middle">
            {it.label}
          </text>
        ) : null,
      )}
    </svg>
  );
}
