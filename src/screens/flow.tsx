import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useToastAnchor } from '../components/overlays';
import { IconMinus, IconPlus } from '@tabler/icons-react';
import { bmi, PACE_KG, PACE_LABEL, type Pace, type Unit } from '../lib/store';
import { TODAY, addDays, fmtLong, fmtMonthYearShort, fmtShort } from '../lib/date';
import { fmtW, fromUnit, splitW, toUnit } from '../lib/format';
import { Chip, IconButton, Notice, OptionCard, StepProgress, WeightValue } from '../components/ui';
import { ValueEntry, type EntryMode } from '../components/entry';
import { ProjectionChart } from '../components/charts';

/* =======================================================================
   Shared layout for step flows (onboarding, goal setup).
   The progress bar and footer stay put; only the content moves.
   ======================================================================= */

export function FlowScreen({ step, total, onBack, title, subtitle, children, footer, dir = 'forward' }: {
  step: number; total: number; onBack: () => void; title: string; subtitle?: ReactNode; children?: ReactNode; footer: ReactNode; dir?: 'forward' | 'back';
}) {
  // Toasts float just above the footer buttons instead of covering them.
  const foot = useRef<HTMLDivElement>(null);
  const [footH, setFootH] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = foot.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFootH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useToastAnchor(footH);
  return (
    <main className="screen flow">
      <StepProgress total={total} current={step} onBack={onBack} />
      <div className={`flow__content flow__content--${dir}`} key={step}>
        <header className="flow__head">
          <h1 className="t-title">{title}</h1>
          {subtitle && <p className="t-body c-secondary">{subtitle}</p>}
        </header>
        {children}
      </div>
      <div className="footer-actions" ref={foot}>{footer}</div>
    </main>
  );
}

/* =======================================================================
   Goal weight: hero, ruler or keyboard, presets, BMI context.
   ======================================================================= */

export function goalPresets(currentKg: number, type: 'lose' | 'maintain' | 'gain') {
  const r = (v: number) => Math.round(v);
  if (type === 'maintain') return [r(currentKg) + 1, r(currentKg), r(currentKg) - 1];
  const f = type === 'lose' ? [0.96, 0.92, 0.9] : [1.04, 1.08, 1.1];
  return [...new Set(f.map((k) => r(currentKg * k)))];
}

export function GoalWeightInput({ valueKg, onChange, unit, heightCm, presets, stepper = false }: {
  valueKg: number; onChange: (kg: number) => void; unit: Unit; heightCm: number; presets: number[]; stepper?: boolean;
}) {
  const [mode, setMode] = useState<EntryMode>('slide');
  const [whole, rest] = splitW(valueKg, unit);
  const shown = Number(toUnit(valueKg, unit).toFixed(1));
  const step = unit === 'kg' ? 0.1 : 0.2;
  const [min, max] = unit === 'kg' ? [30, 250] : [66, 551];
  const b = bmi(valueKg, heightCm);
  const band = b < 18.5 ? 'Below the healthy range' : b < 25 ? 'Inside the healthy range' : 'Above the healthy range';
  const nudge = (d: number) => onChange(Math.max(fromUnit(min, unit), Math.min(fromUnit(max, unit), valueKg + fromUnit(d, unit))));
  const hero = <WeightValue whole={whole} rest={rest} />;
  return (
    <div className="stack gap-20 goal-input">
      <ValueEntry
        mode={mode} onModeChange={setMode} value={shown} onChange={(v) => onChange(fromUnit(v, unit))}
        min={min} max={max} step={step} major={5} unit={unit} rulerLabel="Goal weight" inputLabel="Goal weight"
        hero={stepper ? (
          <div className="stepper">
            <IconButton label={`Decrease by 0.5 ${unit}`} className="icon-btn--lg" onClick={() => nudge(-0.5)}><IconMinus size={22} stroke={1.75} /></IconButton>
            {hero}
            <IconButton label={`Increase by 0.5 ${unit}`} className="icon-btn--lg" onClick={() => nudge(0.5)}><IconPlus size={22} stroke={1.75} /></IconButton>
          </div>
        ) : hero}
      />
      <div className="chips" role="group" aria-label="Suggested goals">
        {presets.map((p) => (
          <Chip key={p} selected={Math.abs(valueKg - p) < 0.05} onClick={() => { onChange(p); setMode('slide'); }}>{fmtW(p, unit)}</Chip>
        ))}
        <Chip selected={mode === 'type'} onClick={() => setMode('type')}>Custom</Chip>
      </div>
      <Notice title={band}>At {fmtW(valueKg, unit)} your BMI would be {b.toFixed(1)}. Healthy is 18.5 to 24.9.</Notice>
    </div>
  );
}

/* =======================================================================
   Pace: three options with a projected date, and a projection chart.
   ======================================================================= */

export function etaFor(currentKg: number, targetKg: number, pace: Pace) {
  return addDays(TODAY, Math.round((Math.abs(currentKg - targetKg) / PACE_KG[pace]) * 7));
}

export function PacePicker({ currentKg, targetKg, pace, onChange, unit, history, startDate, startKg }: {
  currentKg: number; targetKg: number; pace: Pace; onChange: (p: Pace) => void; unit: Unit;
  history?: number[]; startDate?: string; startKg?: number;
}) {
  const eta = etaFor(currentKg, targetKg, pace);
  const perWeek = (p: Pace) => `${toUnit(PACE_KG[p], unit).toFixed(p === 'gentle' && unit === 'kg' ? 2 : 1)} ${unit} a week`;
  const v = (kg: number) => toUnit(kg, unit).toFixed(1);
  return (
    <div className="stack gap-12">
      <div className="stack gap-12" role="radiogroup" aria-label="Pace">
        {(['gentle', 'steady', 'faster'] as Pace[]).map((p) => (
          <OptionCard
            key={p} title={PACE_LABEL[p]} subtitle={perWeek(p)} badge={p === 'steady' ? 'Recommended' : undefined}
            meta={fmtMonthYearShort(etaFor(currentKg, targetKg, p))} selected={p === pace} onClick={() => onChange(p)}
          />
        ))}
      </div>
      <section className="card proj-card">
        <p className="t-label c-secondary">You’ll reach {fmtW(targetKg, unit)} around</p>
        <p className="t-title proj-card__date" key={eta}>{fmtLong(eta)}</p>
        <ProjectionChart
          history={history ?? []} todayKg={currentKg} goalKg={targetKg}
          futureDays={Math.max(7, Math.round((Math.abs(currentKg - targetKg) / PACE_KG[pace]) * 7))}
          startLabel={history && history.length > 1 && startDate && startKg != null ? `${fmtShort(startDate)} · ${v(startKg)}` : undefined}
          todayLabel={`Today · ${v(currentKg)}`} goalLabel={`Goal · ${v(targetKg)}`}
        />
      </section>
    </div>
  );
}
