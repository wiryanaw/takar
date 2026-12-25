import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { IconCalendarEvent, IconCheck, IconLock, IconShield, IconX } from '@tabler/icons-react';
import { demoState, sortEntries, trendSeries, trendAt } from '../lib/store';
import { TODAY, addDays } from '../lib/date';
import { fmtChange, fmtW, splitW } from '../lib/format';
import { prefersReducedMotion } from '../lib/motion';
import { Button, Chip, IconButton, Logo, SettingsCard, SettingsRow, WeightValue } from '../components/ui';
import { GoalCard, KeyPointsCard, FAQItem, HighlightTile, TrendPill } from '../components/cards';
import { TrendChart } from '../components/charts';
import { ValueEntry } from '../components/entry';
import { IconArrowDownRight, IconFlag } from '@tabler/icons-react';
import { RANGES, chartXLabels, sliceRange, totalChange, type Range } from './Today';
import { BmiScale, LevelPill } from './Bmi';
import { useGoogleSignIn } from './Welcome';

/* =======================================================================
   Landing page (Figma 255:9584). Shown to signed out visitors in a browser.
   Motion: content rises in as it enters the viewport, the demo pieces act
   themselves out once (ruler glides, BMI marker slides, goal bar fills,
   a toggle flips), and every demo stays usable after that.
   ======================================================================= */

/** True once the element has been at least `amount` visible. Never flips back. */
function useInView<T extends Element>(amount = 0.35) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: amount });
    io.observe(el);
    return () => io.disconnect();
  }, [amount, seen]);
  return [ref, seen] as const;
}

/** Adds .is-in to every [data-reveal] inside the page the first time it scrolls into view. */
function useReveal(root: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const els = root.current?.querySelectorAll<HTMLElement>('[data-reveal]');
    if (!els?.length) return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [root]);
}

const d = (i: number) => ({ '--d': i } as CSSProperties);
const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });

/* ---------- Pieces ---------- */

function GoogleButton({ button, block = true }: { button: 'Hero' | 'Bottom'; block?: boolean }) {
  const { signIn, connecting } = useGoogleSignIn(button);
  return (
    <Button
      kind="secondary" block={block} loading={connecting} onClick={signIn} className="btn--google lp-google"
      leading={<img src="/brand/google.svg" width={20} height={20} alt="" />}
    >
      {connecting ? 'Connecting to Google' : 'Continue with Google'}
    </Button>
  );
}

function Trust({ items }: { items: { icon: ReactNode; label: string }[] }) {
  return (
    <ul className="lp-trust">
      {items.map((t) => <li key={t.label} className="t-label c-secondary">{t.icon}{t.label}</li>)}
    </ul>
  );
}
const TRUST = [
  { icon: <IconCheck size={18} stroke={2} aria-hidden />, label: 'Free, in any browser' },
  { icon: <IconShield size={18} stroke={2} aria-hidden />, label: 'No ads, never sold' },
  { icon: <IconLock size={18} stroke={2} aria-hidden />, label: 'Only you see your entries' },
];

function SectionHead({ eyebrow, title, subtitle, className = '' }: { eyebrow: string; title: ReactNode; subtitle?: string; className?: string }) {
  return (
    <header className={`lp-head ${className}`} data-reveal>
      <p className="t-label lp-eyebrow">{eyebrow}</p>
      <h2 className="lp-h2">{title}</h2>
      {subtitle && <p className="t-body-l c-secondary">{subtitle}</p>}
    </header>
  );
}

/* ---------- Nav ---------- */

function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const { signIn } = useGoogleSignIn('Get started');
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const links: [string, string][] = [['How it works', 'how'], ['Features', 'features'], ['Privacy', 'privacy'], ['FAQ', 'faq']];
  return (
    <header className={`lp-nav ${scrolled ? 'is-scrolled' : ''}`}>
      <div className="lp-wrap lp-nav__row">
        <button type="button" className="lp-nav__logo" aria-label="Takar, back to top" onClick={() => window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })}>
          <Logo height={40} />
        </button>
        <nav className="lp-nav__links" aria-label="Sections">
          {links.map(([label, id]) => <button key={id} type="button" className="lp-link t-label" onClick={() => scrollTo(id)}>{label}</button>)}
        </nav>
        <div className="lp-nav__actions">
          <Button size="small" onClick={signIn}>Get started</Button>
        </div>
      </div>
    </header>
  );
}

/* ---------- Hero ---------- */

function Hero() {
  const shot = useRef<HTMLDivElement>(null);
  // Scroll parallax: the phone drifts up a little faster than the laptop.
  useEffect(() => {
    if (prefersReducedMotion()) return;
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = shot.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const p = Math.max(-1, Math.min(1, (window.innerHeight - r.top) / (window.innerHeight + r.height) * 2 - 1));
        el.style.setProperty('--p', p.toFixed(3));
      });
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', on); window.removeEventListener('resize', on); };
  }, []);

  return (
    <section className="lp-hero lp-wrap">
      <h1 className="lp-h1">
        <span className="lp-line"><span style={d(0)}>Your weight,</span></span>
        <span className="lp-line"><span style={d(1)}>without the noise.</span></span>
      </h1>
      <p className="lp-hero__sub t-body-l c-secondary lp-in" style={d(3)}>Weigh in once a day. Takar smooths out water, salt and sleep so you see where you are really heading.</p>
      <div className="lp-signin lp-in" style={d(4)}>
        <GoogleButton button="Hero" />
        <p className="t-caption c-tertiary">By continuing you agree to the Terms and the Privacy Policy.</p>
      </div>
      <div className="lp-in" style={d(5)}><Trust items={TRUST} /></div>
      <div className="lp-shot" ref={shot}>
        <img className="lp-shot__laptop" src="/landing/laptop.png" width={1060} height={610} alt="Takar on a laptop: today’s weight, the trend chart, a goal card and this week’s stats" />
        <img className="lp-shot__phone" src="/landing/phone-today.png" width={260} height={539} alt="Takar on a phone: today’s weight and the trend" />
      </div>
    </section>
  );
}

/* ---------- Why a trend ---------- */

function useCountUp(target: number, run: boolean, decimals = 0, ms = 1100) {
  const [v, setV] = useState(run ? target : 0);
  useEffect(() => {
    if (!run) return;
    if (prefersReducedMotion()) { setV(target); return; }
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setV(target * (1 - (1 - k) ** 3));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [run, target, ms]);
  return v.toFixed(decimals);
}

function Stat({ value, label, i }: { value: ReactNode; label: string; i: number }) {
  return (
    <div className="lp-stat" data-reveal style={d(i)}>
      <p className="lp-stat__value">{value}</p>
      <p className="t-body-l c-secondary">{label}</p>
    </div>
  );
}

function WhyTrend() {
  const demo = useMemo(() => demoState(), []);
  const sorted = useMemo(() => sortEntries(demo.entries), [demo]);
  const series = useMemo(() => trendSeries(demo.entries), [demo]);
  const [range, setRange] = useState<Range>('1M');
  const [chartRef, seen] = useInView<HTMLDivElement>(0.4);
  const [numsRef, numsSeen] = useInView<HTMLDivElement>(0.4);
  const latest = sorted.at(-1)!;
  const now = series.at(-1)!.trend;
  const week = now - (trendAt(series, addDays(TODAY, -7)) ?? now);
  const real = totalChange(sorted, demo.goal?.type, 'kg');
  const [whole, rest] = splitW(latest.kg, 'kg');
  const pts = sliceRange(series, range);
  const real02 = useCountUp(0.2, numsSeen, 1);
  const seven = useCountUp(7, numsSeen, 0, 900);

  return (
    <section className="lp-section lp-wrap lp-why" aria-labelledby="why-title">
      <div className="lp-why__copy">
        <SectionHead
          eyebrow="Why a trend"
          title={<span id="why-title">Daily weight is noisy.<br />Your trend is not.</span>}
          subtitle="Your weight can swing a kilo overnight from water, salt or a late dinner. Takar turns those swings into one steady line, so a single morning never decides how you feel."
        />
        <div className="lp-stats" ref={numsRef}>
          <Stat i={0} value="1 to 2 kg" label="a normal swing from one day to the next" />
          <Stat i={1} value={`${real02} kg`} label="the real change this week" />
          <Stat i={2} value={`${seven} days`} label="for your trend to take shape" />
        </div>
      </div>
      <div className="chart-card lp-chart" ref={chartRef} data-reveal style={d(1)}>
        <div className="chart-card__top">
          <div className="dk-summary">
            <p className="t-label c-secondary">Today, {latest.time} · {latest.tag}</p>
            <WeightValue whole={whole} rest={rest} />
            <TrendPill delta={real.total} tone={real.tone}>{real.text}</TrendPill>
            <p className="t-label c-secondary hero-trend">Trend {fmtW(now, 'kg')} · {fmtChange(week, 'kg')} this week</p>
          </div>
          <div className="chips range-chips" role="group" aria-label="Range">
            {(Object.keys(RANGES) as Range[]).map((r) => <Chip key={r} selected={r === range} onClick={() => setRange(r)}>{r}</Chip>)}
          </div>
        </div>
        {/* Mount on first view so the line draws in front of the reader; redraw on every range change. */}
        <div className="lp-chart__plot">
          {seen && <TrendChart key={range} points={pts} unit="kg" drawIn height={240} axis label={`Demo weight trend, ${range}`} xLabels={chartXLabels(pts)} />}
        </div>
      </div>
    </section>
  );
}

/* ---------- Features (bento) ---------- */

function Bento({ title, body, className = '', i, children, id }: { title: string; body: string; className?: string; i: number; children: ReactNode; id?: string }) {
  return (
    <article id={id} className={`lp-card ${className}`} data-reveal style={d(i)}>
      <div className="lp-card__text">
        <h3 className="lp-card__title">{title}</h3>
        <p className="t-body-l c-secondary">{body}</p>
      </div>
      <div className="lp-card__visual">{children}</div>
    </article>
  );
}

function LogDemo() {
  const kg = 72.2;
  const [whole, rest] = splitW(kg, 'kg');
  return (
    <div className="lp-log" inert aria-hidden>
      <div className="lp-log__head">
        <IconButton label="Close" tabIndex={-1}><IconX size={20} stroke={1.75} /></IconButton>
        <div className="center">
          <p className="t-body-strong">Log weight</p>
          <p className="t-caption c-secondary">Today, 06:42</p>
        </div>
        <IconButton label="Change date" tabIndex={-1}><IconCalendarEvent size={20} stroke={1.75} /></IconButton>
      </div>
      <ValueEntry
        mode="slide" onModeChange={() => {}} value={kg} onChange={() => {}}
        min={60} max={85} step={0.1} major={5} unit="kg" rulerLabel="Weight, try it"
        hero={<WeightValue whole={whole} rest={rest} />}
      />
    </div>
  );
}

function RecapDemo() {
  const r = useMemo(() => {
    const st = demoState();
    const sorted = sortEntries(st.entries);
    const series = trendSeries(st.entries);
    const days = Array.from({ length: 7 }, (_, i) => addDays(TODAY, i - 6));
    const logged = days.map((dd) => sorted.find((e) => e.date === dd)).filter(Boolean) as typeof sorted;
    const avg = logged.reduce((a, e) => a + e.kg, 0) / (logged.length || 1);
    const trendNow = series.at(-1)?.trend ?? 0;
    const delta = trendNow - (trendAt(series, addDays(TODAY, -7)) ?? trendNow);
    // same 58% the Goals card and the hero mockups show
    return { logged: logged.length, avg, delta, progress: 0.58, target: st.goal!.targetKg, notes: logged.filter((e) => e.note).length };
  }, []);
  return (
    <div className="lp-recapv" inert aria-hidden>
      <p className="t-caption lp-recapv__eyebrow">Week 50 recap · 8 to 14 Dec</p>
      <p className="t-heading">A steady week. Your trend moved {Math.abs(r.delta).toFixed(1)} kg {r.delta < 0 ? 'down' : 'up'}.</p>
      <div className="highlights">
        <HighlightTile index={0} icon="success" tone="green" value={`${r.logged} of 7`} label="days logged" />
        <HighlightTile index={1} icon="scale" tone="blue" value={fmtW(r.avg, 'kg')} label="week average" />
        <HighlightTile index={2} icon="target" tone="red" value={`${Math.round(r.progress * 100)}%`} label={`of the way to ${r.target.toFixed(0)} kg`} />
        <HighlightTile index={3} icon="note" tone="yellow" value={String(r.notes)} label={r.notes === 1 ? 'note written' : 'notes written'} />
      </div>
    </div>
  );
}

function BmiDemo() {
  const [ref, seen] = useInView<HTMLDivElement>(0.5);
  return (
    <div className="lp-mini lp-bmi" ref={ref}>
      <div className="row bmi-card__top">
        <div className="stack gap-2">
          <p className="t-caption c-secondary">Your BMI</p>
          <p className="lp-bmi__value">24.4</p>
        </div>
        <LevelPill level="Healthy" />
      </div>
      <BmiScale value={seen ? 24.4 : 15} scale="who" />
      <p className="t-label c-secondary">You’re in the healthy range, 1.5 kg below its top.</p>
    </div>
  );
}

function GoalDemo() {
  const [ref, seen] = useInView<HTMLDivElement>(0.5);
  return (
    <div className="lp-goal" ref={ref}>
      <GoalCard goal="Your goal · 68.0 kg" remaining="4.2 kg to go" progress={seen ? 0.58 : 0} pace="58% there · 0.4 kg a week" eta="On pace for 6 March 2027" onViewPlan={() => {}} />
    </div>
  );
}

function ReminderDemo() {
  const [ref, seen] = useInView<HTMLDivElement>(0.6);
  const notes: [string, string, string][] = [
    ['now', 'Good morning, Rina', 'Ready for a quick weigh in? Before breakfast gives the steadiest trend.'],
    ['yesterday', 'Skipped a day? That is fine', 'Your trend picks up right where you left off.'],
  ];
  return (
    <div className="lp-reminder" ref={ref} role="img" aria-label="Two gentle Takar notifications: a morning weigh in nudge, and a note that skipping a day is fine.">
      {notes.map(([when, title, body], i) => (
        <div key={title} className={`lp-notif ${seen ? 'is-in' : ''}`} style={d(i)}>
          <img src="/brand/app-icon.svg" width={28} height={28} alt="" />
          <div className="lp-notif__text">
            <p className="row lp-notif__top"><span className="t-caption">Takar</span><span className="t-caption c-tertiary">{when}</span></p>
            <p className="t-label">{title}</p>
            <p className="t-caption c-secondary">{body}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function PrivacyDemo() {
  const [ref, seen] = useInView<HTMLDivElement>(0.5);
  return (
    <div className={`lp-privacy ${seen ? 'is-in' : ''}`} ref={ref}>
      <KeyPointsCard
        icon="privacy" title="Private by default" subtitle="The short version"
        points={['Only you can see your entries', 'Encrypted in transit and at rest', 'No ads, and your data is never sold', 'Export or delete everything, any time']}
      />
    </div>
  );
}

function CalmDemo() {
  const [ref, seen] = useInView<HTMLDivElement>(0.6);
  const [hide, setHide] = useState(false);
  const [miles, setMiles] = useState(false);
  useEffect(() => { if (seen) { const t = setTimeout(() => setHide(true), 500); return () => clearTimeout(t); } }, [seen]);
  return (
    <div className="lp-calm" ref={ref}>
      <SettingsCard label="Calm mode">
        <SettingsRow icon={<IconArrowDownRight size={20} stroke={1.75} />} title="Hide daily changes" subtitle="Show the trend first, not daily jumps" trailing="toggle" checked={hide} onToggle={setHide} />
        <SettingsRow icon={<IconFlag size={20} stroke={1.75} />} title="Milestone messages" subtitle="Only at every 1 kg of trend change" trailing="toggle" checked={miles} onToggle={setMiles} />
      </SettingsCard>
    </div>
  );
}

function Features() {
  return (
    <section id="features" className="lp-section lp-wrap" aria-labelledby="features-title">
      <SectionHead eyebrow="Features" title={<span id="features-title">Everything you need. Nothing you don’t.</span>} />
      <div className="lp-bento">
        <Bento i={0} className="lp-card--log" title="Log in seconds" body="Slide or type your weight. One tap and today is done."><LogDemo /></Bento>
        <Bento i={1} className="lp-card--s lp-card--recap" title="Weekly recaps" body="Every Monday, a short look at your trend and your pace."><RecapDemo /></Bento>
        <Bento i={0} className="lp-card--s" title="Your healthy range" body="See your BMI and the weight range that fits your height."><BmiDemo /></Bento>
        <Bento i={1} className="lp-card--s" title="Goals at a calm pace" body="Pick a target and a gentle weekly pace. Takar shows when you could get there."><GoalDemo /></Bento>
        <Bento i={2} className="lp-card--s" title="Gentle reminders" body="One quiet nudge at the time you pick. Skip days whenever you like."><ReminderDemo /></Bento>
        <Bento i={0} id="privacy" className="lp-card--m" title="Private by design" body="Only you can see your entries. Export or delete everything, any time."><PrivacyDemo /></Bento>
        <Bento i={1} className="lp-card--m" title="Calm mode" body="Hide daily changes and see the trend first. Milestones only when they matter."><CalmDemo /></Bento>
      </div>
    </section>
  );
}

/* ---------- How it works ---------- */

const STEPS = [
  ['Sign in with Google', 'No new password to remember. Your account is ready right away.'],
  ['Set your starting point', 'Add your height, today’s weight and a goal if you want one.'],
  ['Weigh in each morning', 'Log once a day and watch your trend take shape within a week.'],
];

function How() {
  return (
    <section id="how" className="lp-section lp-wrap" aria-labelledby="how-title">
      <SectionHead eyebrow="How it works" title={<span id="how-title">Three steps. About a minute.</span>} />
      <ol className="lp-steps">
        {STEPS.map(([t, b], i) => (
          <li key={t} className="lp-step" data-reveal style={d(i)}>
            <span className="lp-step__num" aria-hidden>{String(i + 1).padStart(2, '0')}</span>
            <h3 className="t-heading">{t}</h3>
            <p className="t-body-l c-secondary">{b}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------- FAQ ---------- */

const FAQS = [
  ['Do I need to install an app?', 'No. Takar runs in any modern browser on your phone or laptop. You can add it to your home screen if you like.'],
  ['Why is my trend different from today’s weight?', 'Daily weight can swing 1 to 2 kg from water, salt and sleep. The trend smooths those swings, so it moves slowly and shows the real change.'],
  ['Who can see my data?', 'Only you, when you’re signed in. Takar staff can’t browse your weights, measurements or notes.'],
  ['Where is my data stored?', 'In your Takar account, encrypted in transit and at rest, so it follows you to any browser you sign in on.'],
  ['Can I export or delete my data?', 'Yes. Profile has Export as CSV and Delete all data. Both work any time, and deleting is permanent.'],
];

function Faq() {
  return (
    <section id="faq" className="lp-section lp-wrap lp-faq" aria-labelledby="faq-title">
      <SectionHead eyebrow="FAQ" title={<span id="faq-title">Questions, answered</span>} subtitle="Everything about how Takar works and what happens to your data." />
      <div className="lp-faq__items" data-reveal style={d(1)}>
        {FAQS.map(([q, a], i) => <FAQItem key={q} q={q} a={a} defaultOpen={i === 0} />)}
      </div>
    </section>
  );
}

/* ---------- Get started ---------- */

function Cta() {
  return (
    <section className="lp-section lp-wrap" aria-labelledby="cta-title">
      <div className="lp-cta" data-reveal>
        <div className="lp-cta__copy">
          <h2 id="cta-title" className="lp-h1 lp-cta__title">Start your trend today.</h2>
          <p className="t-body-l c-secondary">One weigh in a day. No streaks, no judgement.</p>
          <div className="lp-signin">
            <GoogleButton button="Bottom" />
            <p className="t-caption c-secondary">By continuing you agree to the Terms and the Privacy Policy.</p>
          </div>
          <Trust items={TRUST.slice(0, 2)} />
        </div>
        <div className="lp-cta__visual" aria-hidden>
          <img className="lp-cta__back" src="/landing/phone-bmi.png" width={299} height={620} alt="" />
          <img className="lp-cta__front" src="/landing/phone-today-cta.png" width={299} height={620} alt="" />
        </div>
      </div>
    </section>
  );
}

/* ---------- Footer ---------- */

function Footer() {
  const col = (title: string, links: [string, string][]) => (
    <div className="lp-foot__col">
      <p className="t-label">{title}</p>
      {links.map(([l, id]) => <button key={l} type="button" className="lp-link t-label c-secondary" onClick={() => scrollTo(id)}>{l}</button>)}
    </div>
  );
  return (
    <footer className="lp-foot lp-wrap">
      <div className="lp-foot__brand">
        <Logo height={40} />
        <p className="t-label c-secondary">Calm weight tracking for one.</p>
        <p className="t-caption c-tertiary">© 2026 Takar</p>
      </div>
      <div className="lp-foot__cols">
        {col('Privacy', [['Privacy policy', 'privacy'], ['Your data', 'faq'], ['Contact', 'faq']])}
      </div>
    </footer>
  );
}

export function Landing() {
  const root = useRef<HTMLElement>(null);
  useReveal(root);
  return (
    <main className="lp" ref={root}>
      <Nav />
      <Hero />
      <WhyTrend />
      <Features />
      <How />
      <Faq />
      <Cta />
      <Footer />
    </main>
  );
}
