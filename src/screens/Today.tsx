import { useEffect, useMemo, useRef, useState } from 'react';
import { IconSearch } from '@tabler/icons-react';
import { useStore, sortEntries, trendSeries, trendAt, goalEta, PACE_KG, type Entry, type State, type Unit } from '../lib/store';
import { useRouter } from '../lib/router';
import { useActions } from '../lib/actions';
import { TODAY, addDays, dayNum, daysBetween, fmtDayRow, fmtFull, fmtLong, fmtRange, fmtRelativeDay, isoWeek, weekdayShort, fmtShort, fmtShortYear } from '../lib/date';
import { fmtChange, fmtW, splitW, toUnit } from '../lib/format';
import { Avatar, Chip, Icon3D, ListRow, SectionHeader, StickyTop, WeightValue } from '../components/ui';
import { GoalCard, QuickAction, RecapCard, SetupCard, TrendPill, WeekDay, type DayState, type SetupStep } from '../components/cards';
import { TrendChart } from '../components/charts';
import { toast } from '../components/overlays';
import { PageHeader, SearchLauncher, StatSplit, greeting, weekStats } from '../components/desktop';
import { useDesktop } from '../lib/desktop';

export const RANGES = { '1W': 7, '1M': 30, '3M': 90, '1Y': 365, All: Infinity } as const;
export type Range = keyof typeof RANGES;

export function sliceRange<T extends { date: string }>(series: T[], range: Range) {
  const days = RANGES[range];
  if (days === Infinity) return series;
  const from = addDays(TODAY, -(days - 1));
  return series.filter((p) => p.date >= from);
}

/** About five evenly spaced dates for a wide chart, ending at Today. */
export function chartXLabels(pts: { date: string }[]) {
  if (pts.length < 2) return [];
  const n = Math.min(5, pts.length);
  return Array.from({ length: n }, (_, i) => {
    const p = pts[Math.round((i / (n - 1)) * (pts.length - 1))];
    return { date: p.date, label: p.date === TODAY ? 'Today' : fmtShort(p.date) };
  });
}

/** Real weight change from the first entry to the latest, worded and toned by goal (green towards it, red away; maintain stays neutral). */
export function totalChange(sorted: Entry[], goalType: string | undefined, unit: Unit) {
  const first = sorted[0], latest = sorted.at(-1)!;
  const total = latest.kg - first.kg;
  const abs = Math.abs(toUnit(total, unit));
  const since = first.date.slice(0, 4) === TODAY.slice(0, 4) ? fmtShort(first.date) : fmtShortYear(first.date);
  const text = abs < 0.05 ? `No change since ${since}` : `${abs.toFixed(1)} ${unit} ${total < 0 ? 'lost' : 'gained'} since ${since}`;
  const towards = goalType === 'gain' ? 1 : goalType === 'maintain' ? 0 : -1;
  const tone: 'good' | 'bad' | undefined = abs < 0.05 || !towards ? undefined : Math.sign(total) === towards ? 'good' : 'bad';
  return { total, text, tone };
}

export function entrySubtitle(e: Entry) {
  if (e.note) return `${e.time} · Note added`;
  if (e.date === TODAY && e.tag) return `${e.time} · ${e.tag}`;
  return e.time;
}

export function useDailyChange(state: State) {
  const sorted = sortEntries(state.entries);
  return (e: Entry) => {
    if (state.settings.hideDaily) return undefined;
    const i = sorted.findIndex((x) => x.id === e.id);
    const prev = sorted[i - 1];
    return prev ? fmtChange(e.kg - prev.kg, state.settings.unit) : undefined;
  };
}

function TopBar() {
  const { state } = useStore();
  const { go } = useRouter();
  return (
    <StickyTop>
    <div className="topbar">
      <button type="button" className="search search--fake" onClick={() => go('/search')}>
        <IconSearch size={18} stroke={2} className="search__icon" aria-hidden />
        <span>Search entries</span>
      </button>
      <button type="button" className="avatar-btn" aria-label="Profile" onClick={() => go('/profile')}>
        <Avatar name={state.profile.fullName} src={state.profile.avatar} />
      </button>
    </div>
    </StickyTop>
  );
}

function Last7({ state }: { state: State }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(TODAY, i - 6));
  const logged = days.filter((d) => state.entries.some((e) => e.date === d)).length;
  return (
    <section className="stack gap-14" aria-label="Last 7 days">
      <SectionHeader title="Last 7 days" meta={`${logged} of 7 logged`} />
      <div className="weekdays">
        {days.map((d) => {
          const e = state.entries.find((x) => x.date === d);
          const st: DayState = d === TODAY ? (e ? 'today' : 'today-empty') : e ? 'logged' : 'missed';
          return <WeekDay key={d} label={weekdayShort(d)} day={dayNum(d)} state={st} value={e ? toUnit(e.kg, state.settings.unit).toFixed(1) : undefined} />;
        })}
      </div>
    </section>
  );
}

function useSetupSteps(): SetupStep[] {
  const { state, set } = useStore();
  const { go } = useRouter();
  const { logWeight } = useActions();
  const first = sortEntries(state.entries)[0];
  const u = state.settings.unit;
  return [
    { icon: 'profile', title: 'Profile ready', subtitle: `${state.profile.heightCm} cm · ${fmtW(state.profile.startKg, u)} at sign up`, done: true },
    { icon: 'scale', title: 'Log your first weight', subtitle: first ? `${fmtW(first.kg, u)} logged ${first.date === TODAY ? 'today' : fmtShort(first.date)}` : 'Before breakfast is best', done: !!first, action: { label: 'Log', onClick: () => logWeight(), primary: true } },
    { icon: 'target', title: 'Set a goal', subtitle: 'See when you’ll reach it', done: !!state.goal, action: { label: 'Set goal', onClick: () => go('/goal'), primary: !!first } },
    {
      icon: 'bell', title: 'Turn on a reminder', subtitle: 'A nudge each morning', done: state.settings.reminderOn,
      action: {
        label: 'Turn on', onClick: () => {
          try { void Notification?.requestPermission?.(); } catch { /* unsupported */ }
          set((s) => ({ ...s, settings: { ...s.settings, reminderOn: true } }));
          toast(`Reminder on at ${state.settings.reminderTime}.`);
        },
      },
    },
  ];
}

export function Today() {
  const { state } = useStore();
  const { go } = useRouter();
  const { logWeight, addMeasurements } = useActions();
  const desktop = useDesktop();
  const [range, setRange] = useState<Range>('1M');
  const unit = state.settings.unit;
  const sorted = useMemo(() => sortEntries(state.entries), [state.entries]);
  const series = useMemo(() => trendSeries(state.entries), [state.entries]);
  const steps = useSetupSteps();
  const dailyChange = useDailyChange(state);
  const latest = sorted.at(-1);

  // Morph the hero number when a new weight lands (not on first render).
  const prevKg = useRef(latest?.kg);
  const [morphKey, setMorphKey] = useState(0);
  useEffect(() => {
    if (latest && prevKg.current !== undefined && prevKg.current !== latest.kg) setMorphKey((k) => k + 1);
    prevKg.current = latest?.kg;
  }, [latest?.kg]); // eslint-disable-line react-hooks/exhaustive-deps

  // Draw the trend line once per session.
  const [drawIn] = useState(() => { const d = !sessionStorage.getItem('takar:drawn'); sessionStorage.setItem('takar:drawn', '1'); return d; });

  const setupOpen = steps.some((s) => !s.done);
  const setupSubtitle = (() => {
    const left = steps.filter((s) => !s.done).length;
    return left === 3 ? 'Three quick steps to your first trend' : left === 1 ? 'One more step to go' : `${left === 2 ? 'Two' : left} more steps to go`;
  })();

  const recent = [...sorted].reverse().slice(0, 3);
  const recentList = (
    <section className="stack gap-12" aria-label="Recent entries">
      <SectionHeader title="Recent entries" action={recent.length ? { label: 'See all', onClick: () => go('/history') } : undefined} />
      {recent.length ? (
        <div className="list">
          {recent.map((e) => (
            <ListRow
              key={e.id} onClick={() => go(`/entry/${e.id}`)} leading={<Icon3D name={e.note ? 'note' : 'scale'} size="l" />}
              title={e.date === TODAY ? 'Today' : fmtDayRow(e.date)} subtitle={entrySubtitle(e)} value={fmtW(e.kg, unit)} valueSub={dailyChange(e)}
            />
          ))}
        </div>
      ) : (
        <div className="row gap-12 empty-line">
          <Icon3D name="note" size="s" />
          <p className="t-body c-secondary">Your entries will show up here, newest first.</p>
        </div>
      )}
    </section>
  );

  const quickActions = (
    <div className="qa-row">
      <QuickAction icon="scale" tone="green" label="Log weight" onClick={() => logWeight()} />
      <QuickAction icon="tape" tone="yellow" label="Measure" onClick={addMeasurements} />
      <QuickAction icon="target" tone="red" label="Goal" onClick={() => go('/goal')} />
    </div>
  );
  const firstName = state.profile.fullName.split(' ')[0] || 'there';
  const desktopHeader = (
    <PageHeader title={`${greeting()}, ${firstName}`} subtitle={`${fmtFull(TODAY)} · Day ${daysBetween(state.profile.since, TODAY) + 1}`}>
      <SearchLauncher />
    </PageHeader>
  );

  /* ----- Empty: no entries yet ----- */
  if (!latest && desktop) {
    return (
      <main className="screen screen--tab">
        {desktopHeader}
        <div className="dk-cols">
          <div className="dk-col">
            <SetupCard steps={steps} subtitle={setupSubtitle} />
            <Last7 state={state} />
            {recentList}
          </div>
          <aside className="dk-col dk-col--side">{quickActions}</aside>
        </div>
      </main>
    );
  }
  if (!latest) {
    return (
      <main className="screen screen--tab">
        <TopBar />
        <div className="pad stack gap-28 today-empty">
          <div className="stagger" style={{ '--i': 0 } as React.CSSProperties}><SetupCard steps={steps} subtitle={setupSubtitle} /></div>
          <Last7 state={state} />
          {recentList}
        </div>
      </main>
    );
  }

  const [whole, rest] = splitW(latest.kg, unit);
  const trendNow = series.at(-1)!.trend;
  const trendWeekAgo = trendAt(series, addDays(TODAY, -7)) ?? series[0].trend;
  const delta = trendNow - trendWeekAgo;
  const enough = sorted.length >= 3;
  // Total change since the first weigh in, from real weigh ins (Option A): the number people check first.
  const first = sorted[0];
  const { total, text: totalText, tone } = totalChange(sorted, state.goal?.type, unit);
  const heroTrend = enough ? (
    <>
      <TrendPill delta={total} tone={tone}>{totalText}</TrendPill>
      <p className="t-label c-secondary hero-trend">Trend {fmtW(trendNow, unit)} · {fmtChange(delta, unit)} this week</p>
    </>
  ) : <TrendPill>Your trend starts after 3 entries</TrendPill>;
  const heroLabel = latest.date === TODAY
    ? `Today, ${latest.time} · ${sorted.length === 1 ? 'First entry' : latest.tag ?? 'Morning'}`
    : `Last weigh in · ${fmtRelativeDay(latest.date)}, ${latest.time}`;

  const goal = state.goal && state.goal.type !== 'track' ? state.goal : null;
  const weekStart = addDays(TODAY, -6);
  const goalCard = goal && enough ? (() => {
          // Progress from real weigh ins, first to latest, so it agrees with the total in the hero.
          const remaining = goal.type === 'lose' ? Math.max(0, latest.kg - goal.targetKg)
            : goal.type === 'gain' ? Math.max(0, goal.targetKg - latest.kg) : Math.abs(latest.kg - goal.targetKg);
          const span = Math.abs(first.kg - goal.targetKg) || 1;
          const progress = Math.max(0, Math.min(1, 1 - remaining / span));
          const reached = goal.type === 'lose' ? trendNow <= goal.targetKg || remaining < 0.05
            : goal.type === 'gain' ? trendNow >= goal.targetKg || remaining < 0.05 : remaining < 0.5;
          return (
            <GoalCard
              goal={`Your goal · ${fmtW(goal.targetKg, unit)}`}
              remaining={reached ? 'Goal reached' : `${toUnit(remaining, unit).toFixed(1)} ${unit} to go`}
              progress={reached ? 1 : progress}
              pace={`${Math.round(progress * 100)}% there · ${toUnit(PACE_KG[goal.pace], unit).toFixed(goal.pace === 'gentle' && unit === 'kg' ? 2 : 1)} ${unit} a week`}
              eta={reached ? 'Keep weighing in to hold it' : `On pace for ${fmtLong(goalEta(trendNow, goal))}`}
              onViewPlan={() => go('/goal')}
            />
          );
  })() : null;

  const recapCard = enough && sorted.length >= 7 ? (
    <RecapCard
      title={`Week ${isoWeek(addDays(TODAY, -6))} recap is ready`}
      subtitle={`${fmtRange(weekStart, TODAY)} · trend ${fmtChange(delta, unit)} ${unit}`}
      onClick={() => go('/recap')}
    />
  ) : null;

  if (desktop) {
    const chartPts = sliceRange(series, range);
    const ws = weekStats(sorted);
    return (
      <main className="screen screen--tab">
        {desktopHeader}
        <div className="dk-cols">
          <div className="dk-col">
            <section className="chart-card" aria-label="Latest weight">
              <div className="chart-card__top">
                <div className="dk-summary">
                  <p className="t-label c-secondary">{heroLabel}</p>
                  <WeightValue key={morphKey} whole={whole} rest={rest} className={morphKey ? 'wv-morph' : ''} />
                  {heroTrend}
                </div>
                {enough && (
                  <div className="chips range-chips" role="group" aria-label="Range">
                    {(Object.keys(RANGES) as Range[]).map((r) => <Chip key={r} selected={r === range} onClick={() => setRange(r)}>{r}</Chip>)}
                  </div>
                )}
              </div>
              {enough ? (
                <TrendChart
                  points={chartPts} unit={unit} drawIn={drawIn} height={240} axis label={`Weight trend, ${range}`}
                  xLabels={chartXLabels(chartPts)}
                />
              ) : (
                <div className="dashed-card">
                  <div className="dots3" aria-hidden>{[0, 1, 2].map((i) => <span key={i} className={i < sorted.length ? 'is-on' : ''} />)}</div>
                  <p className="t-body-strong">{3 - sorted.length} more {3 - sorted.length === 1 ? 'entry' : 'entries'} to see your trend</p>
                  <p className="t-label c-secondary">{sorted.length} of 3 morning entries</p>
                </div>
              )}
            </section>
            {setupOpen && <SetupCard steps={steps} subtitle={setupSubtitle} />}
            <Last7 state={state} />
            {recentList}
          </div>
          <aside className="dk-col dk-col--side">
            {quickActions}
            {recapCard}
            {goalCard}
            {ws && (
              <>
                <SectionHeader title="This week" meta={fmtRange(weekStart, TODAY)} />
                <StatSplit items={[
                  { value: fmtW(ws.lowest.kg, unit), label: `Lowest · ${ws.lowDay}` },
                  { value: fmtW(ws.highest.kg, unit), label: `Highest · ${ws.highDay}` },
                  { value: ws.prevAvg ? fmtW(ws.prevAvg, unit) : 'None', label: 'Last week avg' },
                ]} />
              </>
            )}
          </aside>
        </div>
      </main>
    );
  }

  return (
    <main className="screen screen--tab">
      <TopBar />
      <section className="hero" aria-label="Latest weight">
        <p className="t-label c-secondary">{heroLabel}</p>
        <WeightValue key={morphKey} whole={whole} rest={rest} className={morphKey ? 'wv-morph' : ''} />
        {heroTrend}
      </section>

      {enough ? (
        <>
          <TrendChart
            points={sliceRange(series, range)} unit={unit} drawIn={drawIn} label={`Weight trend, ${range}`}
            xLabels={[{ date: sliceRange(series, range)[0].date, label: fmtShort(sliceRange(series, range)[0].date) }, { date: TODAY, label: 'Today' }]}
          />
          <div className="chips range-chips" role="group" aria-label="Range">
            {(Object.keys(RANGES) as Range[]).map((r) => <Chip key={r} selected={r === range} onClick={() => setRange(r)}>{r}</Chip>)}
          </div>
        </>
      ) : (
        <div className="pad" style={{ paddingTop: 20, paddingBottom: 8 }}>
          <div className="dashed-card">
            <div className="dots3" aria-hidden>{[0, 1, 2].map((i) => <span key={i} className={i < sorted.length ? 'is-on' : ''} />)}</div>
            <p className="t-body-strong">{3 - sorted.length} more {3 - sorted.length === 1 ? 'entry' : 'entries'} to see your trend</p>
            <p className="t-label c-secondary">{sorted.length} of 3 morning entries</p>
          </div>
        </div>
      )}

      {quickActions}

      {recapCard && <div className="pad" style={{ paddingTop: 20 }}>{recapCard}</div>}

      <div className={`pad stack gap-28 today-content${enough ? '' : setupOpen ? ' today-content--setup' : ' today-content--early'}`}>
        {goalCard}
        {setupOpen && <SetupCard steps={steps} subtitle={setupSubtitle} />}
        <Last7 state={state} />
        {recentList}
      </div>
    </main>
  );
}
