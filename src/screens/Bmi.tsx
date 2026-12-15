import { IconBulb, IconChevronRight, IconTargetArrow } from '@tabler/icons-react';
import { useStore, sortEntries, bmi, type State } from '../lib/store';
import { useRouter } from '../lib/router';
import { useDesktop } from '../lib/desktop';
import { TODAY } from '../lib/date';
import { fmtHeight, toUnit } from '../lib/format';
import { BackButton, Chip, NavBar, StickyTop } from '../components/ui';
import { PageHeader } from '../components/desktop';

/* =======================================================================
   BMI maths: WHO and Asia Pacific cutoffs, weight ranges for a height.
   ======================================================================= */

export type BmiScaleId = 'who' | 'asia';
export type BmiLevel = 'Underweight' | 'Healthy' | 'Overweight' | 'Obese';

/** Lower bound of Healthy, Overweight and Obese, and the top of each shown range. */
const SCALES: Record<BmiScaleId, { label: string; starts: [number, number, number]; tops: [number, number, number] }> = {
  who: { label: 'WHO', starts: [18.5, 25, 30], tops: [24.9, 29.9, Infinity] },
  asia: { label: 'Asia Pacific', starts: [18.5, 23, 25], tops: [22.9, 24.9, Infinity] },
};
const LEVELS: BmiLevel[] = ['Underweight', 'Healthy', 'Overweight', 'Obese'];
const IDEAL_BMI = 22;
/** The bar runs from BMI 15 to 35. */
const pos = (v: number) => Math.max(0, Math.min(1, (v - 15) / 20));

export function bmiInfo(state: State) {
  const scale: BmiScaleId = state.settings.bmiScale ?? 'who';
  const cut = SCALES[scale];
  const unit = state.settings.unit;
  const kg = sortEntries(state.entries).at(-1)?.kg ?? state.profile.startKg;
  const h2 = (state.profile.heightCm / 100) ** 2;
  const value = bmi(kg, state.profile.heightCm);
  const r = Math.round(value * 10) / 10;
  const levelIdx = r < cut.starts[0] ? 0 : r < cut.starts[1] ? 1 : r < cut.starts[2] ? 2 : 3;
  const lo = cut.starts[0] * h2, hi = cut.tops[0] * h2;
  const where: 'below' | 'inside' | 'above' = levelIdx === 0 ? 'below' : levelIdx === 1 ? 'inside' : 'above';
  const n = (k: number) => toUnit(k, unit).toFixed(1);
  const w = (k: number) => `${n(k)} ${unit}`;
  return {
    scale, cut, unit, kg, value, level: LEVELS[levelIdx], levelIdx, lo, hi, where,
    ideal: IDEAL_BMI * h2,
    gap: where === 'inside' ? hi - kg : where === 'above' ? kg - hi : lo - kg,
    n, w,
    rangeText: `${n(lo)} to ${w(hi)}`,
    levels: LEVELS.map((level, i) => {
      const from = i === 0 ? 0 : cut.starts[i - 1];
      const to = i === 0 ? cut.starts[0] : cut.tops[i - 1];
      return {
        level,
        bmiRange: i === 0 ? `BMI under ${cut.starts[0]}` : to === Infinity ? `BMI ${from} and above` : `BMI ${from} to ${to}`,
        weightRange: i === 0 ? `Under ${w(cut.starts[0] * h2)}` : to === Infinity ? `${w(from * h2)} and above` : `${n(from * h2)} to ${w(to * h2)}`,
      };
    }),
  };
}

function ageOn(birth: string, date: string) {
  if (!birth) return null;
  const [by, bm, bd] = birth.split('-').map(Number), [y, m, d] = date.split('-').map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

/* =======================================================================
   Pieces
   ======================================================================= */

export function LevelPill({ level }: { level: BmiLevel }) {
  return <span className={`${level === 'Healthy' ? 'pill-accent' : 'pill-neutral'} t-caption`}>{level}</span>;
}

/** Four greys and accent from BMI 15 to 35, ticks on the cutoffs, a marker for you. Never red or green. */
export function BmiScale({ value, scale }: { value: number; scale: BmiScaleId }) {
  const [a, b, c] = SCALES[scale].starts;
  const bounds = [15, a, b, c, 35];
  return (
    <div className="bmi-scale" aria-hidden>
      <div className="bmi-scale__track">
        {LEVELS.map((l, i) => (
          <span
            key={l} className={`bmi-scale__seg bmi-scale__seg--${l.toLowerCase()}`}
            style={{ left: i === 0 ? 0 : `calc(${pos(bounds[i]) * 100}% + 1.5px)`, right: i === 3 ? 0 : `calc(${100 - pos(bounds[i + 1]) * 100}% + 1.5px)` }}
          />
        ))}
        <i className="bmi-scale__marker" style={{ left: `clamp(9px, ${pos(value) * 100}%, calc(100% - 9px))` }} />
      </div>
      <div className="bmi-scale__ticks t-caption c-tertiary">
        {[a, b, c].map((t) => <span key={t} style={{ left: `${pos(t) * 100}%` }}>{t}</span>)}
      </div>
    </div>
  );
}

/** History › Body stats: BMI with the healthy range; opens BMI & healthy weight. */
export function BmiCard() {
  const { state } = useStore();
  const { go } = useRouter();
  const b = bmiInfo(state);
  return (
    <section className="card bmi-card" onClick={() => go('/history/bmi')}>
      <div className="row bmi-card__top">
        <div className="stack gap-2">
          <p className="t-label c-secondary">Body mass index</p>
          <p className="t-display-l">{b.value.toFixed(1)}</p>
        </div>
        <LevelPill level={b.level} />
      </div>
      <BmiScale value={b.value} scale={b.scale} />
      <p className="t-label c-secondary">Based on {b.w(b.kg)} and {fmtHeight(state.profile.heightCm, state.settings.heightUnit)}.</p>
      <hr className="bmi-divider" />
      <button type="button" className="bmi-card__link">
        <span className="stack gap-2">
          <span className="t-caption c-secondary">Healthy weight for you</span>
          <span className="t-body-strong">{b.rangeText} · ideal {b.w(b.ideal)}</span>
        </span>
        <IconChevronRight size={20} stroke={1.75} aria-hidden />
      </button>
    </section>
  );
}

/* =======================================================================
   BMI & healthy weight screen
   ======================================================================= */

export function Bmi() {
  const { state, set } = useStore();
  const { go, back } = useRouter();
  const desktop = useDesktop();
  const b = bmiInfo(state);
  const height = fmtHeight(state.profile.heightCm, state.settings.heightUnit);
  const age = ageOn(state.profile.birth, TODAY);
  const asia = b.scale === 'asia';
  const setScale = (s: BmiScaleId) => set((st) => ({ ...st, settings: { ...st.settings, bmiScale: s } }));

  const gapText = b.w(b.gap);
  const lead = asia ? 'On the Asia Pacific scale, you’re' : 'You’re';
  const sentence = b.where === 'inside'
    ? (b.gap < 0.05 ? `${lead} at the top of the healthy range.` : `${lead} in the healthy range, ${gapText} below its top.`)
    : `${lead} ${gapText} ${b.where === 'above' ? 'above' : 'below'} the healthy range.`;

  const goal = state.goal && state.goal.type !== 'track' ? state.goal.targetKg : null;
  const goalOff = goal == null ? 0 : goal > b.hi + 0.05 ? goal - b.hi : goal < b.lo - 0.05 ? goal - b.lo : 0;
  const goalText = goal == null ? 'Set a goal to see where it sits.'
    : goalOff === 0 ? `Your goal, ${b.w(goal)}, is inside this range.`
    : `Your goal, ${b.w(goal)}, is ${b.w(Math.abs(goalOff))} ${goalOff > 0 ? 'above' : 'below'} this range.`;

  const footnote = asia
    ? 'Asia Pacific cutoffs are lower because health risks start at a lower BMI for many Asian adults.'
    : age == null ? 'These are adult ranges, used from age 20.'
    : age >= 20 ? `These are adult ranges, used from age 20. You’re ${age}, so they fit you.`
    : `These are adult ranges, used from age 20. You’re ${age}, so read them as a rough guide.`;

  const chips = (
    <div className="chips" role="group" aria-label="BMI scale">
      {(['who', 'asia'] as const).map((s) => <Chip key={s} selected={b.scale === s} onClick={() => setScale(s)}>{SCALES[s].label}</Chip>)}
    </div>
  );
  const summary = (
    <section className="card bmi-summary">
      <div className="row bmi-card__top">
        <div className="stack gap-2">
          <p className="t-label c-secondary">Your BMI</p>
          <p className="t-display-xl">{b.value.toFixed(1)}</p>
        </div>
        <LevelPill level={b.level} />
      </div>
      <BmiScale value={b.value} scale={b.scale} />
      <p className="t-body c-secondary">{sentence}</p>
    </section>
  );
  const stat = (v: string, l: string) => (
    <div className="stack gap-2"><p className="t-body-strong">{v}</p><p className="t-caption c-secondary">{l}</p></div>
  );
  const healthy = (
    <section className="card bmi-healthy">
      <div className="stack gap-4">
        <p className="t-label c-secondary">Healthy weight for {height}</p>
        <p className="t-title">{b.rangeText}</p>
      </div>
      <div className="bmi-stats">
        {stat(b.w(b.ideal), `Ideal · BMI ${IDEAL_BMI}`)}
        {stat(b.w(b.kg), 'You now')}
        {stat(gapText, b.where === 'inside' ? 'Below the top' : b.where === 'above' ? 'Above the range' : 'Below the range')}
      </div>
      <hr className="bmi-divider" />
      <div className="row bmi-goal">
        <IconTargetArrow size={20} stroke={1.75} aria-hidden />
        <p className="t-label">{goalText}</p>
        {(goal == null || goalOff !== 0) && <button type="button" className="link t-label" onClick={() => go('/goal')}>{goal == null ? 'Set goal' : 'Adjust'}</button>}
      </div>
    </section>
  );
  const levels = (
    <section className="card bmi-levels">
      <div className="row bmi-levels__head">
        <h2 className="t-heading">BMI levels</h2>
        <p className="t-caption c-secondary">For {height}</p>
      </div>
      <div className="bmi-levels__list">
        {b.levels.map((l, i) => (
          <div key={l.level} className="bmi-level">
            <i className={`bmi-level__swatch bmi-scale__seg--${l.level.toLowerCase()}`} aria-hidden />
            <div className="bmi-level__text">
              <p className="row gap-8 t-body-strong">{l.level}{i === b.levelIdx && <span className="pill-you t-caption">You</span>}</p>
              <p className="t-caption c-secondary">{l.bmiRange}</p>
            </div>
            <p className="t-body-strong bmi-level__kg">{l.weightRange}</p>
          </div>
        ))}
      </div>
      <p className="t-caption c-secondary">{footnote}</p>
    </section>
  );
  const info = (
    <section className="card why">
      <IconBulb size={22} stroke={1.75} aria-hidden />
      <div className="stack gap-4">
        <p className="t-body-strong">BMI is a starting point</p>
        <p className="t-label c-secondary">It can’t tell muscle from fat. Your waist and body fat add context, and a doctor can read the full picture.</p>
      </div>
    </section>
  );

  if (desktop) {
    return (
      <main className="screen bmi-screen">
        <div className="row bmi-dk-head">
          <BackButton onClick={() => back('/history/body')} />
          <PageHeader title="BMI & healthy weight" subtitle={`Based on ${b.w(b.kg)}, ${height}${age != null ? ` and age ${age}` : ''}`} />
        </div>
        {chips}
        <div className="dk-cols">
          <div className="dk-col bmi-col">{summary}{healthy}</div>
          <aside className="dk-col bmi-col">{levels}{info}</aside>
        </div>
      </main>
    );
  }
  return (
    <main className="screen bmi-screen">
      <StickyTop className="sticky-top--chips">
        <NavBar title="BMI & healthy weight" onBack={() => back('/history/body')} />
        <div className="pad bmi-chips">{chips}</div>
      </StickyTop>
      <div className="pad stack gap-16 bmi-content">
        {summary}
        {healthy}
        {levels}
        {info}
      </div>
    </main>
  );
}

