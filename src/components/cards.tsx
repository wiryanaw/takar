import { useState, type ReactNode } from 'react';
import { IconArrowDownRight, IconArrowUpRight, IconArrowRight, IconCheck, IconChevronDown, IconChevronRight, IconCircleCheck, IconPlus } from '@tabler/icons-react';
import { Icon3D, type Icon3DName } from './ui';

/* ---------- Trend pill: neutral only, never red or green ---------- */
export function TrendArrow({ delta, size = 16 }: { delta: number; size?: number }) {
  if (Math.abs(delta) < 0.05) return <IconArrowRight size={size} stroke={2} aria-hidden />;
  return delta < 0 ? <IconArrowDownRight size={size} stroke={2} aria-hidden /> : <IconArrowUpRight size={size} stroke={2} aria-hidden />;
}

/** tone: good (green) is towards your goal, bad (red) is away from it; none stays neutral. */
export function TrendPill({ children, delta, tone }: { children: ReactNode; delta?: number; tone?: 'good' | 'bad' }) {
  return (
    <span className={`trend-pill t-label${tone ? ` trend-pill--${tone}` : ''}`}>
      {delta != null && <TrendArrow delta={delta} />}
      {children}
    </span>
  );
}

/* ---------- Quick action: bordered card, 32 icon on a 40 tile, label below ---------- */
export function QuickAction({ icon, tone, label, onClick }: { icon: Icon3DName; tone: 'green' | 'yellow' | 'purple' | 'red'; label: string; onClick: () => void }) {
  return (
    <button type="button" className="qa" onClick={onClick}>
      <span className={`qa__tile tone-${tone}`}><Icon3D name={icon} size="m" /></span>
      <span className="t-label qa__label">{label}</span>
    </button>
  );
}

/* ---------- Weekly recap card ---------- */
export function RecapCard({ title, subtitle, onClick }: { title: string; subtitle: string; onClick: () => void }) {
  return (
    <button type="button" className="recap-card" onClick={onClick}>
      <Icon3D name="weekly" size="l" />
      <span className="recap-card__text">
        <span className="t-heading ellipsis">{title}</span>
        <span className="t-label c-secondary ellipsis">{subtitle}</span>
      </span>
      <IconChevronRight size={18} stroke={2} className="recap-card__chev" aria-hidden />
    </button>
  );
}

/* ---------- Goal card ---------- */
export function GoalCard({ goal, remaining, progress, pace, eta, onViewPlan }: {
  goal: string; remaining: string; progress: number; pace: string; eta: string; onViewPlan: () => void;
}) {
  return (
    <section className="goal-card" aria-label="Goal">
      <span className="goal-card__glow" aria-hidden />
      <Icon3D name="target" size="xl" className="goal-card__icon" />
      <p className="t-label">{goal}</p>
      <p className="t-display-l">{remaining}</p>
      <div className="goal-card__bar" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to goal">
        <span style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, progress))})` }} />
      </div>
      <div className="goal-card__foot">
        <div>
          <p className="t-label">{pace}</p>
          <p className="t-body-strong">{eta}</p>
        </div>
        <button type="button" className="goal-card__cta t-label" onClick={onViewPlan}>
          View plan <IconChevronRight size={16} stroke={2} aria-hidden />
        </button>
      </div>
    </section>
  );
}

/* ---------- Last 7 days ---------- */
export type DayState = 'logged' | 'missed' | 'today' | 'today-empty' | 'upcoming';
export function WeekDay({ label, day, value, state }: { label: string; day: number; value?: string; state: DayState }) {
  const isToday = state === 'today' || state === 'today-empty';
  return (
    <div className={`weekday is-${state}`}>
      <span className={`t-caption ${isToday ? '' : 'c-tertiary'}`}>{label}</span>
      <span className="weekday__circle t-label">{day}</span>
      <span className={`t-caption ${state === 'logged' || state === 'today' ? 'c-secondary' : 'c-tertiary'}`}>
        {state === 'missed' ? 'None' : state === 'today-empty' ? 'Today' : value ?? '​'}
      </span>
    </div>
  );
}

/* ---------- Highlight tile (weekly recap) ---------- */
export function HighlightTile({ icon, value, label, tone, index = 0 }: { icon: Icon3DName; value: string; label: string; tone: 'green' | 'blue' | 'red' | 'yellow'; index?: number }) {
  return (
    <div className={`highlight tone-${tone} stagger`} style={{ '--i': index } as React.CSSProperties}>
      <Icon3D name={icon} size="m" className="highlight__icon" />
      <p className="t-heading">{value}</p>
      <p className="t-label c-secondary">{label}</p>
    </div>
  );
}

/* ---------- History rows ---------- */
export function MissedEntryRow({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="missed-row">
      <span className="missed-row__circle" aria-hidden><IconPlus size={18} stroke={1.75} /></span>
      <span className="list-row__text">
        <span className="t-body c-secondary">No entry</span>
        <span className="t-label c-tertiary">That's fine. The trend fills the gap</span>
      </span>
      <button type="button" className="link t-label" onClick={onAdd}>Add</button>
    </div>
  );
}

export function ChangeRow({ label, detail, delta, value }: { label: string; detail: string; delta: number; value: string }) {
  return (
    <div className="change-row">
      <span className="list-row__text">
        <span className="t-body-strong">{label}</span>
        <span className="t-caption c-secondary">{detail}</span>
      </span>
      <span className="change-row__value t-body-strong"><TrendArrow delta={delta} />{value}</span>
    </div>
  );
}

/* ---------- Month cell (month picker) ---------- */
export function MonthCell({ month, count, selected, disabled, onClick }: { month: string; count: number; selected: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`month-cell ${selected ? 'is-selected' : ''}`} disabled={disabled} onClick={onClick} aria-pressed={selected}>
      <span className="t-body-strong">{month}</span>
      <span className="t-caption">{count ? `${count} ${count === 1 ? 'entry' : 'entries'}` : 'No entries'}</span>
    </button>
  );
}

/* ---------- Key points card (privacy, help) ---------- */
export function KeyPointsCard({ icon, title, subtitle, points }: { icon: Icon3DName; title: string; subtitle: string; points: string[] }) {
  return (
    <section className="keypoints">
      <div className="keypoints__head">
        <Icon3D name={icon} size="l" />
        <div>
          <p className="t-heading">{title}</p>
          <p className="t-label c-secondary">{subtitle}</p>
        </div>
      </div>
      <ul>
        {points.map((p) => <li key={p} className="t-body"><IconCheck size={18} stroke={2} className="c-accent" aria-hidden />{p}</li>)}
      </ul>
    </section>
  );
}

/* ---------- FAQ item (accordion) ---------- */
export function FAQItem({ q, a, defaultOpen = false }: { q: string; a: string; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`faq ${open ? 'is-open' : ''}`}>
      <button type="button" className="faq__q t-body-strong" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{q}</span>
        <IconChevronDown size={18} stroke={2} className="faq__chev" aria-hidden />
      </button>
      <div className="faq__a"><div><p className="t-body c-secondary">{a}</p></div></div>
    </div>
  );
}

/* ---------- Setup checklist card (empty states) ---------- */
export interface SetupStep { icon: Icon3DName; title: string; subtitle: string; done: boolean; action?: { label: string; onClick: () => void; primary?: boolean } }
export function SetupCard({ steps, subtitle }: { steps: SetupStep[]; subtitle: string }) {
  const done = steps.filter((s) => s.done).length;
  const r = 26, c = 2 * Math.PI * r;
  return (
    <section className="setup" aria-label="Setup">
      <div className="setup__head">
        <span className="setup__ring" aria-label={`${done} of ${steps.length} done`}>
          <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden>
            <circle cx="32" cy="32" r={r} className="setup__ring-bg" />
            <circle cx="32" cy="32" r={r} className="setup__ring-fg" strokeDasharray={c} strokeDashoffset={c * (1 - done / steps.length)} />
          </svg>
          <span className="t-body-strong">{done}/{steps.length}</span>
        </span>
        <div>
          <p className="t-heading">Let's get you set up</p>
          <p className="t-label c-secondary">{subtitle}</p>
        </div>
      </div>
      <div className="setup__rows">
        {steps.map((s) => (
          <div key={s.title} className={`setup__row ${s.done ? 'is-done' : ''}`}>
            <Icon3D name={s.icon} size="l" />
            <span className="list-row__text">
              <span className="t-body-strong">{s.title}</span>
              <span className="t-label c-secondary">{s.subtitle}</span>
            </span>
            {s.done ? <IconCircleCheck size={22} stroke={1.75} className="c-accent setup__check" aria-label="Done" />
              : s.action && <button type="button" className={`btn btn--small ${s.action.primary ? 'btn--primary' : 'btn--secondary'}`} onClick={s.action.onClick}><span className="btn__content">{s.action.label}</span></button>}
          </div>
        ))}
      </div>
    </section>
  );
}
