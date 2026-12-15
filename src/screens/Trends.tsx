import { useMemo, useState } from 'react';
import { IconBulb, IconFileExport, IconShare } from '@tabler/icons-react';
import { useStore, trendSeries, trendAt, bmi, sortEntries, type TrendPoint } from '../lib/store';
import { useRouter } from '../lib/router';
import { TODAY, addDays, fmtShort, isoWeek } from '../lib/date';
import { fmtW, toUnit } from '../lib/format';
import { Button, Chip, IconButton, LargeTitleBar, SectionHeader, StickyTop, WeightValue } from '../components/ui';
import { ChangeRow, RecapCard, TrendArrow } from '../components/cards';
import { TrendChart } from '../components/charts';
import { RANGES, chartXLabels, sliceRange, totalChange, type Range } from './Today';
import { shareOrCopy } from './Recap';
import { ExportSheet } from './History';
import { PageHeader } from '../components/desktop';
import { useDesktop } from '../lib/desktop';
import { daysBetween } from '../lib/date';

type Metric = 'weight' | 'bodyFat' | 'waist' | 'bmi';
const METRICS: { value: Metric; label: string }[] = [
  { value: 'weight', label: 'Weight' }, { value: 'bodyFat', label: 'Body fat' }, { value: 'waist', label: 'Waist' }, { value: 'bmi', label: 'BMI' },
];

export function Trends() {
  const { state } = useStore();
  const { go } = useRouter();
  const [metric, setMetric] = useState<Metric>('weight');
  const [range, setRange] = useState<Range>('All');
  const desktop = useDesktop();
  const [exportOpen, setExportOpen] = useState(false);
  const unit = state.settings.unit;
  const series = useMemo(() => trendSeries(state.entries), [state.entries]);

  // Non weight metrics reuse the chart with their own series (trend = value).
  const metricSeries: TrendPoint[] = useMemo(() => {
    if (metric === 'weight') return series;
    if (metric === 'bmi') return series.map((p) => ({ date: p.date, kg: p.kg ? bmi(p.kg, state.profile.heightCm) : undefined, trend: bmi(p.trend, state.profile.heightCm) }));
    const ms = state.measurements.filter((m) => m[metric] != null).map((m) => ({ date: m.date, kg: m[metric]!, trend: m[metric]! }));
    return ms;
  }, [metric, series, state.measurements, state.profile.heightCm]);

  if (series.length < 3) {
    return (
      <main className="screen screen--tab">
        {desktop ? <PageHeader title="Trends" /> : <StickyTop><LargeTitleBar title="Trends" /></StickyTop>}
        <div className="pad stack gap-16 center empty-state">
          <img src="/icons3d/weekly.svg" width={80} height={80} alt="" />
          <p className="t-heading">Your trend appears after 3 entries</p>
          <p className="t-body c-secondary">Weigh in each morning. Takar smooths the daily ups and downs into one line.</p>
        </div>
      </main>
    );
  }

  const now = series.at(-1)!.trend;
  const start = series[0];
  const at = (days: number) => trendAt(series, addDays(TODAY, -days)) ?? start.trend;
  const rows = [
    { label: '7 days', from: at(7) },
    { label: '14 days', from: at(14) },
    { label: '30 days', from: at(30) },
    { label: `Since ${fmtShort(start.date)}`, from: start.kg ?? start.trend },
  ];

  const shown = metric === 'weight' ? sliceRange(series, range) : metricSeries;
  const isWeight = metric === 'weight';
  // Headline change is the real weight change (same as Today), not the smoothed one.
  const real = totalChange(sortEntries(state.entries), state.goal?.type, unit);
  const weekDelta = now - at(7);
  const latestKg = sortEntries(state.entries).at(-1)!.kg;

  const heroValue = (() => {
    if (isWeight) return { label: 'Trend weight', parts: [toUnit(now, unit).toFixed(1).split('.')[0], `.${toUnit(now, unit).toFixed(1).split('.')[1]} ${unit}`], sub: <span className={`row gap-6${real.tone ? ` trend-pill--${real.tone}` : ''}`}><TrendArrow delta={real.total} />{real.text}</span>, note: `${Math.abs(weekDelta) < 0.05 ? 'Holding steady this week' : `${weekDelta < 0 ? 'Down' : 'Up'} ${fmtW(Math.abs(weekDelta), unit)} this week`} · latest ${fmtW(latestKg, unit)}` };
    const last = metricSeries.at(-1), first = metricSeries[0];
    if (!last) return { label: METRICS.find((m) => m.value === metric)!.label, parts: ['', 'No data yet'], sub: <span className="c-secondary">Add measurements from Today</span> };
    const suffix = metric === 'bodyFat' ? '%' : metric === 'waist' ? ' cm' : '';
    const [w, d] = last.trend.toFixed(1).split('.');
    const dd = last.trend - first.trend;
    return { label: METRICS.find((m) => m.value === metric)!.label, parts: [w, `.${d}${suffix}`], sub: <><TrendArrow delta={dd} />{Math.abs(dd).toFixed(1)}{suffix} since {fmtShort(first.date)}</> };
  })();

  const xLabels = shown.length > 1 ? (() => {
    const out: { date: string; label: string }[] = [];
    const firstOfMonths = shown.filter((p) => p.date.endsWith('-01'));
    const pick = firstOfMonths.length >= 2 ? firstOfMonths : [shown[0], shown.at(-1)!];
    pick.slice(0, 4).forEach((p) => out.push({ date: p.date, label: fmtShort(p.date) }));
    if (!out.some((o) => o.date === shown[0].date) && firstOfMonths.length < 2) out.unshift({ date: shown[0].date, label: fmtShort(shown[0].date) });
    return out;
  })() : [];

  const metricChips = (
    <div className="chips chips--scroll" role="group" aria-label="Metric">
      {METRICS.map((m) => <Chip key={m.value} selected={m.value === metric} onClick={() => setMetric(m.value)}>{m.label}</Chip>)}
    </div>
  );
  const rangeChips = isWeight && (
    <div className="chips range-chips" role="group" aria-label="Range">
      {(Object.keys(RANGES) as Range[]).map((r) => <Chip key={r} selected={r === range} onClick={() => setRange(r)}>{r}</Chip>)}
    </div>
  );
  const changeList = (
    <section className="stack">
      <SectionHeader title="Change in trend" />
      <div className="list" style={{ marginTop: 8 }}>
        {rows.map((r) => (
          <ChangeRow key={r.label} label={r.label} detail={`${toUnit(r.from, unit).toFixed(1)} → ${toUnit(now, unit).toFixed(1)}`} delta={now - r.from} value={fmtW(Math.abs(now - r.from), unit)} />
        ))}
      </div>
    </section>
  );
  const why = (
    <section className="card why">
      <IconBulb size={22} stroke={1.75} aria-hidden />
      <div className="stack gap-6">
        <p className="t-body-strong">Why a trend line?</p>
        <p className="t-label c-secondary">Daily weight can swing 1 to 2 kg from water, salt and sleep. The trend smooths those swings so you see real change.</p>
      </div>
    </section>
  );
  const recaps = <RecapCard title="Weekly recaps" subtitle={`Week ${isoWeek(addDays(TODAY, -6))} is ready · see every past week`} onClick={() => go('/recap')} />;

  if (desktop) {
    return (
      <main className="screen screen--tab">
        <PageHeader title="Trends" subtitle={`Since ${fmtShort(start.date)} · ${daysBetween(start.date, TODAY) + 1} days`}>
          <Button leading={<IconFileExport size={20} stroke={1.75} />} onClick={() => setExportOpen(true)}>Export</Button>
        </PageHeader>
        <div className="dk-cols">
          <div className="dk-col dk-trends">
            {metricChips}
            <section className="chart-card" aria-label={heroValue.label}>
              <div className="chart-card__top">
                <div className="dk-summary" key={metric}>
                  <p className="t-label c-secondary">{heroValue.label}</p>
                  <WeightValue whole={heroValue.parts[0]} rest={heroValue.parts[1]} />
                  <p className="trend-pill t-label">{heroValue.sub}</p>
                  {'note' in heroValue && <p className="t-label c-secondary hero-trend">{heroValue.note}</p>}
                </div>
                {rangeChips}
              </div>
              {shown.length > 1 && (
                <TrendChart
                  points={shown} unit={isWeight ? unit : 'kg'} height={240} axis
                  goalKg={isWeight && state.goal && state.goal.type !== 'track' ? state.goal.targetKg : undefined}
                  xLabels={chartXLabels(shown)} label={`${heroValue.label} chart`}
                />
              )}
            </section>
          </div>
          <aside className="dk-col dk-col--side dk-trends__side">
            {changeList}
            {why}
            {recaps}
          </aside>
        </div>
        <ExportSheet open={exportOpen} onClose={() => setExportOpen(false)} />
      </main>
    );
  }

  return (
    <main className="screen screen--tab">
      <StickyTop className="sticky-top--chips">
      <LargeTitleBar
        title="Trends"
        action={<IconButton label="Share" onClick={() => shareOrCopy(`${real.text} with Takar. My trend is ${fmtW(now, unit)}.`)}><IconShare size={20} stroke={1.75} /></IconButton>}
      />
      <div className="pad">
        <div className="chips chips--scroll" role="group" aria-label="Metric">
          {METRICS.map((m) => <Chip key={m.value} selected={m.value === metric} onClick={() => setMetric(m.value)}>{m.label}</Chip>)}
        </div>
      </div>
      </StickyTop>
      <section className="pad trends-hero" key={metric}>
        <p className="t-label c-secondary">{heroValue.label}</p>
        <WeightValue whole={heroValue.parts[0]} rest={heroValue.parts[1]} />
        <p className="t-body-strong row gap-6 trends-hero__sub">{heroValue.sub}</p>
        {'note' in heroValue && <p className="t-label c-secondary">{heroValue.note}</p>}
      </section>
      {shown.length > 1 && (
        <TrendChart
          points={shown} unit={isWeight ? unit : 'kg'} height={190} axis="inline"
          goalKg={isWeight && state.goal && state.goal.type !== 'track' ? state.goal.targetKg : undefined}
          xLabels={xLabels} label={`${heroValue.label} chart`}
        />
      )}
      {isWeight && (
        <div className="chips range-chips" role="group" aria-label="Range">
          {(Object.keys(RANGES) as Range[]).map((r) => <Chip key={r} selected={r === range} onClick={() => setRange(r)}>{r}</Chip>)}
        </div>
      )}

      <div className="pad stack gap-24" style={{ paddingTop: 28 }}>
        <section className="stack">
          <SectionHeader title="Change in trend" />
          <div className="list" style={{ marginTop: 8 }}>
            {rows.map((r) => (
              <ChangeRow key={r.label} label={r.label} detail={`${toUnit(r.from, unit).toFixed(1)} → ${toUnit(now, unit).toFixed(1)}`} delta={now - r.from} value={fmtW(Math.abs(now - r.from), unit)} />
            ))}
          </div>
        </section>
        <section className="card why">
          <IconBulb size={22} stroke={1.75} aria-hidden />
          <div className="stack gap-6">
            <p className="t-body-strong">Why a trend line?</p>
            <p className="t-label c-secondary">Daily weight can swing 1 to 2 kg from water, salt and sleep. The trend smooths those swings so you see real change.</p>
          </div>
        </section>
        <RecapCard title="Weekly recaps" subtitle={`Week ${isoWeek(addDays(TODAY, -6))} is ready · see every past week`} onClick={() => go('/recap')} />
      </div>
    </main>
  );
}
