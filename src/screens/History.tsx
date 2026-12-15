import { useMemo, useState } from 'react';
import {
  IconBodyScan, IconChevronDown, IconFileDownload, IconFileExport, IconPlus, IconRuler2, IconUser,
} from '@tabler/icons-react';
import { useStore, sortEntries, bmi, type Entry, type State } from '../lib/store';
import { useRouter } from '../lib/router';
import { useActions } from '../lib/actions';
import {
  TODAY, addDays, dayNum, fmtDayRow, fmtMonthYear, fmtShort, fmtShortYear, monthKey, monthName, monthShort, year, MONTH_NAMES,
} from '../lib/date';
import { fmtHeight, fmtW } from '../lib/format';
import { Button, Chip, Icon3D, IconButton, LargeTitleBar, ListRow, SectionHeader, SettingsRow, StickyTop, UnderlineTabs } from '../components/ui';
import { MissedEntryRow, MonthCell, TrendArrow } from '../components/cards';
import { MiniLineChart } from '../components/charts';
import { Sheet, SheetHeader, toast } from '../components/overlays';
import { PageHeader, SearchLauncher, StatSplit } from '../components/desktop';
import { useDesktop } from '../lib/desktop';

type Tab = 'entries' | 'body';
const TABS: { value: Tab; label: string }[] = [
  { value: 'entries', label: 'Entries' }, { value: 'body', label: 'Body stats' },
];

export function History({ tab }: { tab: Tab }) {
  const { go } = useRouter();
  const { state } = useStore();
  const desktop = useDesktop();
  const [exportOpen, setExportOpen] = useState(false);
  const tabs = (
    <UnderlineTabs
      tabs={TABS} value={tab}
      onChange={(t) => go(t === 'entries' ? '/history' : `/history/${t}`, { replace: true, dir: 'tab' })}
    />
  );
  if (desktop) {
    const first = sortEntries(state.entries)[0];
    const n = state.entries.length;
    return (
      <main className="screen screen--tab">
        <PageHeader title="History" subtitle={first ? `${n} ${n === 1 ? 'entry' : 'entries'} since ${fmtShort(first.date)}` : 'No entries yet'}>
          <SearchLauncher />
          <Button leading={<IconFileExport size={20} stroke={1.75} />} onClick={() => setExportOpen(true)}>Export CSV</Button>
        </PageHeader>
        <div className="dk-tabs">{tabs}</div>
        {tab === 'entries' && <EntriesTab />}
        {tab === 'body' && <BodyTab />}
        <ExportSheet open={exportOpen} onClose={() => setExportOpen(false)} />
      </main>
    );
  }
  return (
    <main className="screen screen--tab">
      <StickyTop divider={false}>
      <LargeTitleBar
        title="History"
        action={<IconButton label="Export" onClick={() => setExportOpen(true)}><IconFileExport size={20} stroke={1.75} /></IconButton>}
      />
      <UnderlineTabs
        tabs={TABS} value={tab}
        onChange={(t) => go(t === 'entries' ? '/history' : `/history/${t}`, { replace: true, dir: 'tab' })}
      />
      </StickyTop>
      {tab === 'entries' && <EntriesTab />}
      {tab === 'body' && <BodyTab />}
      <ExportSheet open={exportOpen} onClose={() => setExportOpen(false)} />
    </main>
  );
}

/* =======================================================================
   Entries
   ======================================================================= */

function entrySub(e: Entry) {
  if (e.note) return `“${e.note}”`;
  return e.tag ?? 'Morning';
}

function EntriesTab() {
  const { state } = useStore();
  const { go } = useRouter();
  const { logWeight } = useActions();
  const unit = state.settings.unit;
  const sorted = useMemo(() => sortEntries(state.entries), [state.entries]);
  const [month, setMonth] = useState(monthKey(TODAY));
  const [notes, setNotes] = useState(false);
  const [mornings, setMornings] = useState(false);
  const [monthOpen, setMonthOpen] = useState(false);
  const desktop = useDesktop();

  if (!sorted.length) {
    return (
      <div className="pad stack center gap-6 empty-state">
        <Icon3D name="scale" size="xl" />
        <p className="t-heading" style={{ marginTop: 12 }}>No entries yet</p>
        <p className="t-body c-secondary">Your entries will show up here, grouped by day.</p>
        <Button size="small" leading={<IconPlus size={18} stroke={2} />} onClick={() => logWeight()} style={{ marginTop: 6 }}>Log first weight</Button>
      </div>
    );
  }

  const first = sorted[0].date;
  const monthStart = `${month}-01`;
  const lastDay = (() => { const d = addDays(`${month}-28`, 4); return addDays(`${monthKey(d)}-01`, -1); })();
  const end = lastDay < TODAY ? lastDay : TODAY;
  const start = monthStart > first ? monthStart : first;
  const inMonth = sorted.filter((e) => monthKey(e.date) === month);
  const filtered = inMonth.filter((e) => (!notes || !!e.note) && (!mornings || e.time < '10:00'));
  const days: string[] = [];
  for (let d = end; d >= start; d = addDays(d, -1)) days.push(d);
  const filtering = notes || mornings;
  const avg = inMonth.length ? inMonth.reduce((a, e) => a + e.kg, 0) / inMonth.length : 0;

  const lowest = inMonth.length ? Math.min(...inMonth.map((e) => e.kg)) : 0;
  const loggedDays = new Set(inMonth.map((e) => e.date)).size;
  const list = (
    <>
      <div className="pad history-filters">
        <div className="chips chips--scroll" role="group" aria-label="Filters">
          <Chip selected className="chip--month" onClick={() => setMonthOpen(true)} trailing={<IconChevronDown size={16} stroke={2} />}>
            {fmtMonthYear(monthStart)}
          </Chip>
          <Chip selected={notes} onClick={() => setNotes(!notes)}>With notes</Chip>
          <Chip selected={mornings} onClick={() => setMornings(!mornings)}>Mornings</Chip>
        </div>
      </div>
      <div className="pad row history-summary t-label c-secondary">
        <span>{inMonth.length ? `Average ${fmtW(avg, unit)}` : 'No entries this month'}</span>
        <span>{filtering ? `${filtered.length} ${filtered.length === 1 ? 'entry' : 'entries'}` : `${inMonth.length} of ${days.length} days logged`}</span>
      </div>
      <div className="pad history-days" key={`${month}${notes}${mornings}`}>
        {days.map((d) => {
          const e = filtered.find((x) => x.date === d);
          const hasAny = inMonth.some((x) => x.date === d);
          if (!e && (filtering || hasAny)) return null;
          return (
            <section key={d} className="day-group" aria-label={fmtDayRow(d)}>
              <h2 className="t-heading">{d === TODAY ? 'Today' : fmtDayRow(d)}</h2>
              {e ? (
                <ListRow
                  onClick={() => go(`/entry/${e.id}`)} leading={<Icon3D name={e.note ? 'note' : 'scale'} size="l" />}
                  title={e.time} subtitle={entrySub(e)} value={fmtW(e.kg, unit)}
                />
              ) : <MissedEntryRow onAdd={() => logWeight(d)} />}
            </section>
          );
        })}
        {filtering && !filtered.length && (
          <p className="t-body c-secondary center" style={{ padding: '40px 0' }}>No entries match these filters.</p>
        )}
      </div>
    </>
  );
  const monthSheet = (
    <MonthSheet
      open={monthOpen} onClose={() => setMonthOpen(false)} value={month} state={state}
      onPick={(m) => { setMonth(m); setMonthOpen(false); }}
    />
  );
  if (desktop) {
    return (
      <div className="dk-cols">
        <div className="dk-col dk-history">{list}</div>
        <aside className="dk-col dk-col--side dk-history__side">
          <SectionHeader title={month === monthKey(TODAY) ? `${monthName(monthStart)} so far` : fmtMonthYear(monthStart)} meta={`${dayNum(start)} to ${dayNum(end)} ${monthShort(end)}`} />
          <StatSplit items={[
            { value: inMonth.length ? fmtW(avg, unit) : 'None', label: 'Average' },
            { value: `${loggedDays} of ${days.length}`, label: 'Days logged' },
            { value: inMonth.length ? fmtW(lowest, unit) : 'None', label: 'Lowest' },
          ]} />
        </aside>
        {monthSheet}
      </div>
    );
  }
  return <>{list}{monthSheet}</>;
}

function MonthSheet({ open, onClose, value, onPick, state }: { open: boolean; onClose: () => void; value: string; onPick: (m: string) => void; state: State }) {
  const since = state.profile.since;
  // Only years you could have logged in: from your start year to this year, never the future.
  const years: number[] = [];
  for (let y = year(since); y <= year(TODAY); y++) years.push(y);
  const [yr, setYr] = useState(Number(value.slice(0, 4)));
  const [pick, setPick] = useState(value);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    state.entries.forEach((e) => m.set(monthKey(e.date), (m.get(monthKey(e.date)) ?? 0) + 1));
    return m;
  }, [state.entries]);
  return (
    <Sheet open={open} onRequestClose={onClose} label="Choose month">
      <div className="sheet-body">
        <SheetHeader title="Choose month" subtitle={`You started on ${fmtShortYear(since)}`} onClose={onClose} />
        {years.length > 1 && (
          <div className="chips" role="group" aria-label="Year">
            {years.map((y) => <Chip key={y} selected={y === yr} onClick={() => setYr(y)}>{y}</Chip>)}
          </div>
        )}
        <div className="month-grid">
          {MONTH_NAMES.map((_, i) => {
            const key = `${yr}-${String(i + 1).padStart(2, '0')}`;
            const count = counts.get(key) ?? 0;
            return <MonthCell key={key} month={MONTH_NAMES[i].slice(0, 3)} count={count} selected={key === pick} disabled={!count} onClick={() => setPick(key)} />;
          })}
        </div>
        <Button block onClick={() => onPick(pick)}>Show {fmtMonthYear(`${pick}-01`)}</Button>
      </div>
    </Sheet>
  );
}

/* =======================================================================
   Body stats
   ======================================================================= */

const BMI_STOPS = [[13, 0], [18.5, 2.6 / 8.7], [25, 4.7 / 8.7], [30, 6.7 / 8.7], [40, 1]] as const;
function bmiPos(v: number) {
  for (let i = 1; i < BMI_STOPS.length; i++) {
    const [b0, p0] = BMI_STOPS[i - 1], [b1, p1] = BMI_STOPS[i];
    if (v <= b1) return p0 + ((Math.max(v, b0) - b0) / (b1 - b0)) * (p1 - p0);
  }
  return 1;
}
const bmiBand = (v: number) => (v < 18.5 ? 'Below healthy range' : v < 25 ? 'Healthy range' : v < 30 ? 'Above healthy range' : 'Well above healthy range');

function BodyTab() {
  const { state } = useStore();
  const { addMeasurements } = useActions();
  const unit = state.settings.unit;
  const latest = sortEntries(state.entries).at(-1);
  const kg = latest?.kg ?? state.profile.startKg;
  const value = bmi(kg, state.profile.heightCm);
  const ms = state.measurements;

  const series = (k: 'bodyFat' | 'waist' | 'hips') => ms.filter((m) => m[k] != null).map((m) => ({ date: m.date, v: m[k]! }));
  const row = (k: 'bodyFat' | 'waist' | 'hips', title: string, source: string, suffix: string, icon: React.ReactNode) => {
    const s = series(k);
    const last = s.at(-1), prev = s.at(-2);
    const f = (v: number) => `${suffix === '%' || !Number.isInteger(v) ? v.toFixed(1) : v}${suffix}`;
    return (
      <ListRow
        key={k} leading={<span className="row-icon">{icon}</span>} title={title} subtitle={source}
        value={last ? f(last.v) : 'None yet'} valueSub={prev ? `was ${f(prev.v)}` : undefined}
      />
    );
  };
  const waist = series('waist');
  const updated = ms.at(-1)?.date;

  const bmiCard = (
      <section className="card bmi-card">
        <div className="row bmi-card__head">
          <p className="t-label c-secondary">Body mass index</p>
          <span className="pill-accent t-caption">{bmiBand(value)}</span>
        </div>
        <p className="t-display-l">{value.toFixed(1)}</p>
        <div className="bmi-bar" aria-hidden>
          <span /><span className={value >= 18.5 && value < 25 ? 'is-healthy' : ''} /><span /><span className="is-high" />
          <i className="bmi-bar__marker" style={{ left: `${bmiPos(value) * 100}%` }} />
        </div>
        <div className="bmi-labels t-caption c-tertiary" aria-hidden>
          <span style={{ left: `${BMI_STOPS[1][1] * 100}%` }}>18.5</span>
          <span style={{ left: `${BMI_STOPS[2][1] * 100}%` }}>25</span>
          <span style={{ left: `${BMI_STOPS[3][1] * 100}%` }}>30</span>
        </div>
        <p className="t-label c-secondary" style={{ marginTop: 10 }}>
          Based on {fmtW(kg, unit)} and {fmtHeight(state.profile.heightCm, state.settings.heightUnit)}. BMI doesn’t tell the whole story. Waist and body fat add context.
        </p>
      </section>
  );
  const measurementsList = (
      <section>
        <SectionHeader title="Measurements" meta={updated ? `Updated ${fmtShort(updated)}` : undefined} />
        <div className="list" style={{ marginTop: 4 }}>
          {row('bodyFat', 'Body fat', 'Smart scale', '%', <IconBodyScan size={22} stroke={1.75} />)}
          {row('waist', 'Waist', 'Tape measure', ' cm', <IconRuler2 size={22} stroke={1.75} />)}
          {row('hips', 'Hips', 'Tape measure', ' cm', <IconRuler2 size={22} stroke={1.75} />)}
          <ListRow leading={<span className="row-icon"><IconUser size={22} stroke={1.75} /></span>} title="Height" subtitle="Set in profile" value={fmtHeight(state.profile.heightCm, state.settings.heightUnit)} />
        </div>
      </section>
  );
  const waistCard = waist.length >= 2 ? (
        <section className="card mini-card">
          <div className="row mini-card__head">
            <p className="t-body-strong">Waist · since {monthName(waist[0].date)}</p>
            <p className="t-body-strong row gap-6"><TrendArrow delta={waist.at(-1)!.v - waist[0].v} />{Math.abs(waist.at(-1)!.v - waist[0].v)} cm</p>
          </div>
          <MiniLineChart values={waist.map((w) => w.v)} />
        </section>
  ) : null;
  const desktop = useDesktop();
  if (desktop) {
    return (
      <div className="dk-cols body-tab">
        <div className="dk-col">{bmiCard}{measurementsList}</div>
        <aside className="dk-col dk-col--side">
          {waistCard}
          <Button kind="secondary" block onClick={addMeasurements}>Add measurements</Button>
        </aside>
      </div>
    );
  }
  return (
    <div className="pad stack gap-24 body-tab">
      {bmiCard}

      {measurementsList}

      {waistCard}

      <Button kind="secondary" block onClick={addMeasurements}>Add measurements</Button>
    </div>
  );
}

/* =======================================================================
   Export as CSV (shared with Profile)
   ======================================================================= */

type ExportRange = 'all' | 'year' | '90';

export function ExportSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state } = useStore();
  const [range, setRange] = useState<ExportRange>('all');
  const [inc, setInc] = useState({ notes: true, body: true });
  const sorted = sortEntries(state.entries);
  const from = range === 'all' ? '0000' : range === 'year' ? `${year(TODAY)}-01-01` : addDays(TODAY, -89);
  const list = sorted.filter((e) => e.date >= from);
  const first = list[0]?.date, last = list.at(-1)?.date;
  const subtitle = list.length
    ? `${list.length} ${list.length === 1 ? 'entry' : 'entries'} from ${year(first!) === year(last!) ? `${dayNum(first!)} ${monthShort(first!)}` : fmtShortYear(first!)} to ${fmtShortYear(last!)}`
    : 'No entries in this range';

  const download = () => {
    const unit = state.settings.unit;
    const head = ['date', 'time', `weight_${unit}`];
    if (inc.notes) head.push('note');
    if (inc.body) head.push('body_fat_pct', 'waist_cm', 'hips_cm');
    const esc = (v: string | number | undefined) => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    const rows = list.map((e) => {
      const r: (string | number | undefined)[] = [e.date, e.time, (unit === 'lb' ? e.kg * 2.20462 : e.kg).toFixed(1)];
      if (inc.notes) r.push(e.note);
      if (inc.body) { const m = state.measurements.find((x) => x.date === e.date); r.push(m?.bodyFat, m?.waist, m?.hips); }
      return r.map(esc).join(',');
    });
    const blob = new Blob([[head.join(','), ...rows].join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'takar entries.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    onClose();
    toast('takar entries.csv downloaded');
  };

  return (
    <Sheet open={open} onRequestClose={onClose} label="Export as CSV">
      <div className="sheet-body">
        <SheetHeader title="Export as CSV" subtitle={subtitle} onClose={onClose} />
        <div className="stack gap-12">
          <p className="t-label c-secondary">Range</p>
          <div className="chips" role="radiogroup" aria-label="Range">
            {([['all', 'All time'], ['year', 'This year'], ['90', 'Last 90 days']] as const).map(([v, l]) => (
              <Chip key={v} selected={range === v} onClick={() => setRange(v)}>{l}</Chip>
            ))}
          </div>
        </div>
        <div className="stack">
          <p className="t-label c-secondary" style={{ marginBottom: 4 }}>Include</p>
          <div className="settings-group settings-group--flush">
            <SettingsRow title="Notes" trailing="toggle" checked={inc.notes} onToggle={(v) => setInc((s) => ({ ...s, notes: v }))} />
            <SettingsRow title="Body stats" trailing="toggle" checked={inc.body} onToggle={(v) => setInc((s) => ({ ...s, body: v }))} />
          </div>
        </div>
        <Button block leading={<IconFileDownload size={20} stroke={1.75} />} disabled={!list.length} onClick={download}>Download CSV</Button>
      </div>
    </Sheet>
  );
}
