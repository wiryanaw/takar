import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { TrendPoint, Unit } from '../lib/store';
import { toUnit } from '../lib/format';
import { fmtShort } from '../lib/date';
import { useTweenedArray } from '../lib/motion';

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Smooth path through points (monotone-ish cardinal spline, tension 0.5). */
function smoothPath(xs: number[], ys: number[]) {
  if (!xs.length) return '';
  let d = `M${xs[0].toFixed(2)},${ys[0].toFixed(2)}`;
  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i - 1] ?? xs[i], y0 = ys[i - 1] ?? ys[i];
    const x1 = xs[i], y1 = ys[i], x2 = xs[i + 1], y2 = ys[i + 1];
    const x3 = xs[i + 2] ?? x2, y3 = ys[i + 2] ?? y2;
    const t = 0.18;
    d += ` C${(x1 + (x2 - x0) * t).toFixed(2)},${(y1 + (y2 - y0) * t).toFixed(2)} ${(x2 - (x3 - x1) * t).toFixed(2)},${(y2 - (y3 - y1) * t).toFixed(2)} ${x2.toFixed(2)},${y2.toFixed(2)}`;
  }
  return d;
}

const SAMPLES = 64;

/** Resample a series to a fixed number of points so lines can morph between ranges. */
function resample(values: number[], n = SAMPLES) {
  if (values.length === 1) return Array(n).fill(values[0]);
  return Array.from({ length: n }, (_, i) => {
    const p = (i / (n - 1)) * (values.length - 1);
    const a = Math.floor(p), b = Math.min(values.length - 1, a + 1);
    return values[a] + (values[b] - values[a]) * (p - a);
  });
}

/* =======================================================================
   Trend chart: blue trend line over light blue daily dots, soft area fade,
   last point a solid blue dot. Touch or hover to read any day.
   ======================================================================= */

interface TrendChartProps {
  points: TrendPoint[];
  unit: Unit;
  height?: number;
  goalKg?: number;
  /** true: labels in a right gutter (desktop cards). inline: full bleed, labels sit inside the plot at the right edge. */
  axis?: boolean | 'inline';
  xLabels?: { date: string; label: string }[];
  drawIn?: boolean;
  label: string;
}

export function TrendChart({ points, unit, height = 150, goalKg, axis = false, xLabels, drawIn, label }: TrendChartProps) {
  const [wrap, width] = useWidth<HTMLDivElement>();
  const inline = axis === 'inline';
  const gutter = axis && !inline ? 34 : 0;
  const padTop = axis && !inline ? 10 : 14, padBottom = axis && !inline ? 6 : 10;
  const plotW = Math.max(1, width - gutter);

  const { lo, hi } = useMemo(() => {
    const vals = points.flatMap((p) => (p.kg != null ? [p.kg, p.trend] : [p.trend])).map((v) => toUnit(v, unit));
    if (goalKg != null) vals.push(toUnit(goalKg, unit));
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (hi - lo < 1) { const m = (hi + lo) / 2; lo = m - 0.5; hi = m + 0.5; }
    const pad = (hi - lo) * 0.08;
    return { lo: lo - pad, hi: hi + pad };
  }, [points, unit, goalKg]);

  const y = (v: number) => padTop + (1 - (toUnit(v, unit) - lo) / (hi - lo)) * (height - padTop - padBottom);
  const x = (i: number) => (points.length <= 1 ? plotW / 2 : (i / (points.length - 1)) * (plotW - (axis && !inline ? 6 : 8)));

  // Line morphs between ranges: tween resampled y values (in pixels).
  const targetYs = useMemo(() => resample(points.map((p) => y(p.trend))), [points, lo, hi, height, unit]); // eslint-disable-line react-hooks/exhaustive-deps
  const ys = useTweenedArray(targetYs, 340);
  const xs = useMemo(() => ys.map((_, i) => (i / (SAMPLES - 1)) * (plotW - 8)), [ys, plotW]);
  const line = smoothPath(xs, ys);
  const area = line ? `${line} L${xs.at(-1)!.toFixed(2)},${height} L0,${height} Z` : '';
  const lastX = xs.at(-1) ?? 0, lastY = ys.at(-1) ?? 0;

  // One-time draw on first view of the session.
  const pathRef = useRef<SVGPathElement>(null);
  useEffect(() => {
    if (!drawIn || !pathRef.current || width === 0) return;
    pathRef.current.animate(
      [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }],
      { duration: 1100, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' },
    );
  }, [drawIn, width > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // Scrub
  const [scrub, setScrub] = useState<number | null>(null);
  const onMove = (e: React.PointerEvent) => {
    const r = (e.currentTarget as SVGElement).getBoundingClientRect();
    const px = e.clientX - r.left;
    const i = Math.round((px / (plotW - 8)) * (points.length - 1));
    setScrub(Math.max(0, Math.min(points.length - 1, i)));
  };
  const sp = scrub != null ? points[scrub] : null;

  const ticks = useMemo(() => {
    if (!axis) return [];
    const span = hi - lo;
    const stepRaw = span / 3;
    const step = [0.5, 1, 2, 3, 5, 10, 20].find((s) => s >= stepRaw) ?? 20;
    const out: number[] = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(v);
    return out;
  }, [axis, lo, hi]);
  const yU = (vu: number) => padTop + (1 - (vu - lo) / (hi - lo)) * (height - padTop - padBottom);
  // Inline labels go on whichever edge keeps them clear of the line and dots.
  const labelLeft = useMemo(() => {
    if (!inline || points.length < 2) return false;
    const n = Math.max(1, Math.ceil(points.length * 0.2));
    const clearance = (pts: TrendPoint[]) => Math.min(...ticks.map((v) => Math.min(...pts.flatMap((p) => [p.trend, ...(p.kg != null ? [p.kg] : [])]).map((k) => Math.abs(yU(v) - 6 - y(k))))));
    return clearance(points.slice(0, n)) > clearance(points.slice(-n));
  }, [inline, points, ticks, lo, hi, height]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`chart ${axis && !inline ? 'chart--axis' : ''}`} ref={wrap}>
      {width > 0 && points.length > 0 && (
        <svg
          width={width} height={height} role="img" aria-label={label} className="chart__svg"
          onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setScrub(null)} onPointerUp={(e) => e.pointerType !== 'mouse' && setScrub(null)}
        >
          <defs>
            <linearGradient id="area-fade" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--accent-default)" stopOpacity="0.14" />
              <stop offset="1" stopColor="var(--accent-default)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={0} x2={plotW} y1={yU(v)} y2={yU(v)} className="chart__grid" />
              {inline
                ? <text x={labelLeft ? 16 : plotW - 16} y={yU(v) - 6} textAnchor={labelLeft ? 'start' : 'end'} className="chart__axis chart__axis--halo">{Math.round(v)}</text>
                : <text x={plotW + 6} y={yU(v) + 4} className="chart__axis">{Math.round(v)}</text>}
            </g>
          ))}
          {goalKg != null && axis && (
            <g>
              <line x1={0} x2={plotW} y1={y(goalKg)} y2={y(goalKg)} className="chart__goal" />
              {inline
                ? <text x={labelLeft ? plotW - 16 : 16} y={y(goalKg) - 6} textAnchor={labelLeft ? 'end' : 'start'} className="chart__axis chart__axis--ink chart__axis--halo">Goal {Math.round(toUnit(goalKg, unit))}</text>
                : <text x={plotW + 4} y={y(goalKg) + 4} className="chart__axis chart__axis--ink">Goal {Math.round(toUnit(goalKg, unit))}</text>}
            </g>
          )}
          <path d={area} fill="url(#area-fade)" />
          <g className="chart__dots" key={`${points[0].date}-${points.length}`}>
            {points.map((p, i) => p.kg != null && <circle key={p.date} cx={x(i)} cy={y(p.kg)} r={2.2} />)}
          </g>
          <path ref={pathRef} d={line} pathLength={1} className="chart__line" strokeDasharray={drawIn ? 1 : undefined} />
          <circle cx={lastX} cy={lastY} r={5} className="chart__last" />
          {sp && (
            <g className="chart__scrub">
              <line x1={x(scrub!)} x2={x(scrub!)} y1={0} y2={height} />
              <circle cx={x(scrub!)} cy={y(sp.trend)} r={4} />
            </g>
          )}
        </svg>
      )}
      {sp && (
        <div className="chart__bubble t-caption" style={{ left: Math.min(Math.max(x(scrub!), 70), width - 70) }}>
          <span className="chart__bubble-date">{fmtShort(sp.date)}</span>
          {sp.kg != null ? `${toUnit(sp.kg, unit).toFixed(1)} ${unit}` : 'None'} · trend {toUnit(sp.trend, unit).toFixed(1)}
        </div>
      )}
      {xLabels && (
        <div className="chart__x" style={{ marginLeft: 0, marginRight: gutter }}>
          {xLabels.map((l) => {
            // Edge labels hug the screen padding; middle labels centre on their point.
            const i = points.findIndex((p) => p.date === l.date);
            const raw = i < 0 ? 0 : x(i);
            const edge = axis && !inline ? 0 : 16;
            const end = raw > plotW - 40, start = raw < 40;
            const left = end ? plotW - edge : start ? Math.max(raw, edge) : raw;
            return <span key={l.date} className="t-caption c-tertiary" style={{ left, transform: end ? 'translateX(-100%)' : start ? undefined : 'translateX(-50%)' }}>{l.label}</span>;
          })}
        </div>
      )}
    </div>
  );
}

/* =======================================================================
   Projection chart: solid ink line up to today, dashed blue to the goal.
   ======================================================================= */

export function ProjectionChart({ history, todayKg, goalKg, startLabel, todayLabel, goalLabel, futureDays }: {
  history: number[]; todayKg: number; goalKg: number; startLabel?: string; todayLabel: string; goalLabel: string; futureDays: number;
}) {
  const [wrap, width] = useWidth<HTMLDivElement>();
  const h = 96, pad = 8;
  const pastDays = Math.max(0, history.length - 1);
  const total = pastDays + futureDays;
  const vals = [...history, todayKg, goalKg];
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const yv = (v: number) => pad + (1 - (v - lo) / Math.max(0.1, hi - lo)) * (h - pad * 2 - 6);
  const todayX = total === 0 ? 0 : (pastDays / total) * (width - 16) + 6;

  // Future curve eases out toward the goal (slower near the end).
  const future = useMemo(() => {
    const n = 16;
    return Array.from({ length: n }, (_, i) => {
      const t = i / (n - 1);
      const eased = 1 - Math.pow(1 - t, 1.6);
      return [t, todayKg + (goalKg - todayKg) * eased] as const;
    });
  }, [todayKg, goalKg]);

  const target = useMemo(() => {
    const fx = future.map(([t]) => todayX + t * (width - 10 - todayX));
    const fy = future.map(([, v]) => yv(v));
    return [todayX, ...fx, ...fy];
  }, [future, todayX, width]); // eslint-disable-line react-hooks/exhaustive-deps
  const tw = useTweenedArray(target, 360);
  const tx = tw[0];
  const fx = tw.slice(1, 1 + future.length), fy = tw.slice(1 + future.length);

  const pastPts = history.length > 1 ? resample(history, 24) : [];
  const px = pastPts.map((_, i) => 6 + (i / (pastPts.length - 1)) * (tx - 6));
  const py = pastPts.map(yv);

  return (
    <div className="proj" ref={wrap}>
      {width > 0 && (
        <svg width={width} height={h} aria-hidden>
          <line x1={0} x2={width} y1={h - 14} y2={h - 14} className="proj__base" />
          {pastPts.length > 0 && <path d={smoothPath(px, py)} className="proj__past" />}
          <path d={smoothPath(fx, fy)} className="proj__future" />
          {pastPts.length > 0 && <circle cx={6} cy={py[0]} r={0} />}
          <circle cx={tx} cy={yv(todayKg)} r={4} className="proj__today" />
          <circle cx={fx.at(-1)} cy={fy.at(-1)} r={4.5} className="proj__goal" />
        </svg>
      )}
      <div className="proj__labels t-caption">
        {startLabel && <span className="c-tertiary">{startLabel}</span>}
        <span className={startLabel ? '' : 'c-secondary'} style={startLabel ? { position: 'absolute', left: Math.max(70, tx - 30) } : undefined}>{todayLabel}</span>
        <span className="c-accent proj__goal-label">{goalLabel}</span>
      </div>
    </div>
  );
}

/* =======================================================================
   Week chart (weekly recap): columns, markers, dashed average.
   ======================================================================= */

export function WeekChart({ days, avg }: { days: { label: string; kg?: number; today?: boolean }[]; avg: number }) {
  const vals = days.flatMap((d) => (d.kg != null ? [d.kg] : []));
  const lo = Math.min(...vals, avg) - 0.6, hi = Math.max(...vals, avg) + 0.2;
  const H = 110;
  const top = (v: number) => (1 - (v - lo) / (hi - lo)) * H;
  return (
    <div className="weekchart" role="img" aria-label="Daily weights this week">
      <div className="weekchart__plot" style={{ height: H }}>
        <span className="weekchart__avg" style={{ top: top(avg) }} />
        {days.map((d, i) => (
          <div key={i} className="weekchart__col" style={{ '--i': i } as React.CSSProperties}>
            {d.kg != null ? (
              <>
                <span className="weekchart__bar" style={{ top: top(d.kg) }} />
                <span className={`weekchart__dot ${d.today ? 'is-today' : ''}`} style={{ top: top(d.kg) }} />
              </>
            ) : <span className="weekchart__bar weekchart__bar--missed" />}
          </div>
        ))}
      </div>
      <div className="weekchart__labels">
        {days.map((d, i) => <span key={i} className={`t-label ${d.kg == null ? 'c-tertiary' : 'c-secondary'}`}>{d.label}</span>)}
      </div>
    </div>
  );
}

/* Small ink line with open markers (body stats). */
export function MiniLineChart({ values }: { values: number[] }) {
  const [wrap, width] = useWidth<HTMLDivElement>();
  const h = 64;
  const lo = Math.min(...values), hi = Math.max(...values);
  const xs = values.map((_, i) => 6 + (i / Math.max(1, values.length - 1)) * (width - 12));
  const ys = values.map((v) => 8 + (1 - (v - lo) / Math.max(0.1, hi - lo)) * (h - 16));
  return (
    <div ref={wrap} className="mini">
      {width > 0 && (
        <svg width={width} height={h} aria-hidden>
          <polyline points={xs.map((x, i) => `${x},${ys[i]}`).join(' ')} className="mini__line" />
          {xs.map((x, i) => <circle key={i} cx={x} cy={ys[i]} r={4} className="mini__dot" />)}
        </svg>
      )}
    </div>
  );
}
