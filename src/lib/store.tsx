import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import demo from '../data/demo.json';
import { TODAY, addDays, daysBetween } from './date';

export type Unit = 'kg' | 'lb';
export type Pace = 'gentle' | 'steady' | 'faster';
export type GoalType = 'lose' | 'maintain' | 'gain' | 'track';

export interface Entry { id: string; date: string; time: string; kg: number; tag?: string; note?: string }
export interface Measurement { date: string; bodyFat?: number; waist?: number; hips?: number }
export interface Goal { type: GoalType; targetKg: number; pace: Pace }
export interface Profile { name: string; fullName: string; email: string; birth: string; heightCm: number; startKg: number; since: string; avatar?: string }
export interface Settings {
  unit: Unit;
  heightUnit: 'cm' | 'ftin';
  reminderOn: boolean;
  reminderTime: string;
  reminderDays: boolean[]; // Monday first
  hideDaily: boolean;
  milestones: boolean;
  bmiScale?: 'who' | 'asia';
}
export type Session = 'signedOut' | 'onboarding' | 'signedIn';

export interface State {
  session: Session;
  onboarded: boolean;
  profile: Profile;
  entries: Entry[];
  goal: Goal | null;
  settings: Settings;
  measurements: Measurement[];
  recentSearches: string[];
}

export const PACE_KG: Record<Pace, number> = { gentle: 0.25, steady: 0.4, faster: 0.6 };
export const PACE_LABEL: Record<Pace, string> = { gentle: 'Gentle', steady: 'Steady', faster: 'Faster' };

const defaultSettings: Settings = {
  unit: 'kg', heightUnit: 'cm', reminderOn: true, reminderTime: '06:30',
  reminderDays: [true, true, true, true, true, true, true], hideDaily: true, milestones: false,
};

/** The demo account: Rina, 75 days of data from 1 Oct 2026. */
export function demoState(): State {
  return {
    session: 'signedOut',
    onboarded: true,
    profile: { name: 'Rina', fullName: 'Rina Ayu', email: 'rina.ayu@mail.com', birth: '1994-05-12', heightCm: 172, startKg: 78.0, since: '2026-10-01' },
    entries: (demo.entries as Entry[]).map((e) => ({ ...e })),
    goal: { type: 'lose', targetKg: 68.0, pace: 'steady' },
    settings: { ...defaultSettings },
    measurements: [
      { date: '2026-10-01', bodyFat: 26.2, waist: 88, hips: 101 },
      { date: '2026-10-12', waist: 87.5 },
      { date: '2026-10-22', waist: 87 },
      { date: '2026-11-02', bodyFat: 25.4, waist: 86.5, hips: 100 },
      { date: '2026-11-13', waist: 86 },
      { date: '2026-11-23', waist: 85.5 },
      { date: '2026-11-30', bodyFat: 25.0, hips: 100 },
      { date: '2026-12-07', bodyFat: 24.1, waist: 84, hips: 98 },
    ],
    recentSearches: ['late dinner', 'December', 'highest weight'],
  };
}

/** A brand new account, used after "Delete all data" and for onboarding. */
export function freshState(email = 'rina.ayu@mail.com', fullName = 'Rina Ayu'): State {
  return {
    session: 'onboarding', onboarded: false,
    profile: { name: fullName.split(' ')[0], fullName, email, birth: '', heightCm: 172, startKg: 78.0, since: TODAY },
    entries: [], goal: null, settings: { ...defaultSettings, reminderOn: false }, measurements: [], recentSearches: [],
  };
}

const KEY = 'takar:v1';

let initial: State | null = null;
/** Runs once per page load (StrictMode calls initialisers twice, and the URL flags are consumed on first read). */
function load(): State {
  return (initial ??= readStored());
}

function readStored(): State {
  try {
    const params = new URLSearchParams(location.search);
    const isNew = params.has('new');
    if (params.has('reset') || isNew) {
      localStorage.removeItem(KEY);
      // Drop the flag so a reload later doesn't wipe the data again.
      params.delete('reset'); params.delete('new');
      const q = params.toString();
      history.replaceState(null, '', `${location.pathname}${q ? `?${q}` : ''}${location.hash}`);
    }
    if (isNew) return { ...freshState(), session: 'signedOut' };
    const raw = localStorage.getItem(KEY);
    if (raw) { const { photos: _p, ...saved } = JSON.parse(raw); return { ...demoState(), ...saved } as State; }
  } catch { /* storage unavailable: fall back to demo */ }
  return demoState();
}

interface Store {
  state: State;
  set: (fn: (s: State) => State) => void;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(load);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* quota: keep in memory */ }
  }, [state]);
  const set = useCallback((fn: (s: State) => State) => setState(fn), []);
  const value = useMemo(() => ({ state, set }), [state, set]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  return s;
}

/* ---------- Derived data ---------- */

export const ALPHA = 0.15;

export interface TrendPoint { date: string; kg?: number; trend: number }

/** Sorted entries, oldest first. */
export const sortEntries = (entries: Entry[]) => [...entries].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

/**
 * Trend: exponential moving average, one point per calendar day.
 * The first entries warm up (alpha 2/(n+1), down to 0.15 by the 12th entry) so a handful of
 * weigh ins are not pinned to the very first one. Days between entries are interpolated, so the
 * line slopes across a gap instead of sitting flat and then dropping; after the last entry it holds.
 */
export function trendSeries(entries: Entry[]): TrendPoint[] {
  const sorted = [...new Map(sortEntries(entries).map((e) => [e.date, e])).values()];
  if (!sorted.length) return [];
  const marks: { date: string; kg: number; trend: number }[] = [];
  let t: number | undefined;
  sorted.forEach((e, i) => {
    const a = Math.max(ALPHA, 2 / (i + 2));
    t = t === undefined ? e.kg : t + a * (e.kg - t);
    marks.push({ date: e.date, kg: e.kg, trend: t });
  });
  const out: TrendPoint[] = [];
  let m = 0;
  for (let d = marks[0].date; d <= TODAY; d = addDays(d, 1)) {
    while (m + 1 < marks.length && marks[m + 1].date <= d) m++;
    const cur = marks[m], next = marks[m + 1];
    if (cur.date === d) out.push({ date: d, kg: cur.kg, trend: cur.trend });
    else if (next) {
      const f = daysBetween(cur.date, d) / daysBetween(cur.date, next.date);
      out.push({ date: d, trend: cur.trend + (next.trend - cur.trend) * f });
    } else out.push({ date: d, trend: cur.trend });
  }
  return out;
}

export function trendAt(series: TrendPoint[], date: string) {
  let v: number | undefined;
  for (const p of series) { if (p.date > date) break; v = p.trend; }
  return v;
}

export const round1 = (n: number) => Math.round(n * 10) / 10;

export function bmi(kg: number, cm: number) {
  const m = cm / 100;
  return kg / (m * m);
}

export function goalEta(trendKg: number, goal: Goal, pace: Pace = goal.pace) {
  const remaining = Math.abs(trendKg - goal.targetKg);
  const weeks = remaining / PACE_KG[pace];
  return addDays(TODAY, Math.round(weeks * 7));
}

export const latestEntry = (entries: Entry[]) => sortEntries(entries).at(-1);
export const entryOn = (entries: Entry[], date: string) => entries.find((e) => e.date === date);
