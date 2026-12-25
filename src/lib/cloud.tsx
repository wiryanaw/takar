import { useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { demoState, freshState, useStore, type Entry, type Measurement, type State } from './store';
import { toast } from '../components/overlays';
import { trackStep } from './analytics';

/*
 * Cloud sync with Supabase.
 *
 * The app keeps working from local state as before. This file only:
 *  1. signs in with Google and loads the account's data into the store,
 *  2. watches the store and writes what changed (upserts and deletes by date),
 *  3. remembers the last state the server confirmed, so edits made offline
 *     are sent the next time the app opens.
 */

type CloudData = Pick<State, 'onboarded' | 'profile' | 'goal' | 'settings' | 'recentSearches' | 'entries' | 'measurements'>;
const DOC_KEYS = ['onboarded', 'profile', 'goal', 'settings', 'recentSearches'] as const;

const pick = (s: State): CloudData => ({
  onboarded: s.onboarded, profile: s.profile, goal: s.goal, settings: s.settings,
  recentSearches: s.recentSearches, entries: s.entries, measurements: s.measurements,
});

/* ---------- Last confirmed state, per user ---------- */

const SNAP = 'takar:synced';
function readSnap(uid: string): CloudData | null {
  try {
    const v = JSON.parse(localStorage.getItem(SNAP) || 'null');
    return v?.uid === uid ? (v.data as CloudData) : null;
  } catch { return null; }
}
function writeSnap(uid: string, data: CloudData) {
  try { localStorage.setItem(SNAP, JSON.stringify({ uid, data })); } catch { /* quota */ }
}
const clearSnap = () => { try { localStorage.removeItem(SNAP); } catch { /* ignore */ } };

/* ---------- Rows ---------- */

type Row = Record<string, unknown>;
const num = (v: unknown) => (v == null ? undefined : Number(v));

const entryRow = (uid: string, e: Entry) => ({ user_id: uid, date: e.date, time: e.time, kg: e.kg, tag: e.tag ?? null, note: e.note ?? null });
const rowEntry = (r: Row): Entry => {
  const e: Entry = { id: String(r.date), date: String(r.date), time: String(r.time), kg: Number(r.kg) };
  if (r.tag) e.tag = String(r.tag);
  if (r.note) e.note = String(r.note);
  return e;
};
const measRow = (uid: string, m: Measurement) => ({ user_id: uid, date: m.date, body_fat: m.bodyFat ?? null, waist: m.waist ?? null, hips: m.hips ?? null });
const rowMeas = (r: Row): Measurement => {
  const m: Measurement = { date: String(r.date) };
  if (r.body_fat != null) m.bodyFat = num(r.body_fat);
  if (r.waist != null) m.waist = num(r.waist);
  if (r.hips != null) m.hips = num(r.hips);
  return m;
};

function diffByDate<T extends { date: string }>(prev: T[], next: T[]) {
  const before = new Map(prev.map((x) => [x.date, JSON.stringify(x)]));
  const after = new Set(next.map((x) => x.date));
  return {
    upsert: next.filter((x) => before.get(x.date) !== JSON.stringify(x)),
    remove: [...before.keys()].filter((d) => !after.has(d)),
  };
}

/** Supabase returns at most 1000 rows per request, so read in pages. */
async function selectAll(table: 'entries' | 'measurements', uid: string): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase!.from(table).select('*').eq('user_id', uid).order('date').range(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

async function pull(uid: string): Promise<CloudData | null> {
  const { data: doc, error } = await supabase!.from('profiles').select('*').eq('user_id', uid).maybeSingle();
  if (error) throw error;
  if (!doc) return null;
  const [entries, measurements] = await Promise.all([selectAll('entries', uid), selectAll('measurements', uid)]);
  const base = freshState();
  return {
    onboarded: !!doc.onboarded,
    profile: { ...base.profile, ...(doc.profile ?? {}) },
    goal: doc.goal ?? null,
    settings: { ...base.settings, ...(doc.settings ?? {}) },
    recentSearches: doc.recent_searches ?? [],
    entries: entries.map(rowEntry),
    measurements: measurements.map(rowMeas),
  };
}

async function push(uid: string, prev: CloudData | null, next: CloudData) {
  const sb = supabase!;
  const jobs: PromiseLike<{ error: unknown }>[] = [];
  if (!prev || DOC_KEYS.some((k) => JSON.stringify(prev[k]) !== JSON.stringify(next[k]))) {
    jobs.push(sb.from('profiles').upsert({
      user_id: uid, onboarded: next.onboarded, profile: next.profile, goal: next.goal,
      settings: next.settings, recent_searches: next.recentSearches, updated_at: new Date().toISOString(),
    }));
  }
  const e = diffByDate(prev?.entries ?? [], next.entries);
  if (e.upsert.length) jobs.push(sb.from('entries').upsert(e.upsert.map((x) => entryRow(uid, x)), { onConflict: 'user_id,date' }));
  if (e.remove.length) jobs.push(sb.from('entries').delete().eq('user_id', uid).in('date', e.remove));
  const m = diffByDate(prev?.measurements ?? [], next.measurements);
  if (m.upsert.length) jobs.push(sb.from('measurements').upsert(m.upsert.map((x) => measRow(uid, x)), { onConflict: 'user_id,date' }));
  if (m.remove.length) jobs.push(sb.from('measurements').delete().eq('user_id', uid).in('date', m.remove));
  const results = await Promise.all(jobs);
  const failed = results.find((r) => r.error);
  if (failed) throw failed.error;
}

/* ---------- Sign in and out ---------- */

const SIGNING_IN = 'takar:signing-in';

/** True while a trip to Google is under way, including the page load that comes back from it. */
export const isSigningIn = () => sessionStorage.getItem(SIGNING_IN) === '1';

/** Leaves for Google, then comes back to this page with ?code=… which Supabase swaps for a session. */
export async function signInWithGoogle() {
  sessionStorage.setItem(SIGNING_IN, '1');
  const { error } = await supabase!.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${location.origin}${location.pathname}`, queryParams: { prompt: 'select_account' } },
  });
  if (error) { sessionStorage.removeItem(SIGNING_IN); throw error; }
}

/** Signs out on this device only; the phone stays signed in when the laptop signs out. */
export async function signOutCloud() {
  if (supabase) await supabase.auth.signOut({ scope: 'local' });
}

/* ---------- The sync component, mounted once inside StoreProvider ---------- */

export function CloudSync() {
  const { state, set } = useStore();
  const stateRef = useRef(state);
  stateRef.current = state;
  const [uid, setUid] = useState<string | null>(null);
  const uidRef = useRef<string | null>(null);
  const synced = useRef<CloudData | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!supabase) return;
    let alive = true;

    // Google sent the person back with an error (for example they closed the account picker).
    const params = new URLSearchParams(location.search);
    if (params.has('error')) {
      sessionStorage.removeItem(SIGNING_IN);
      history.replaceState(null, '', `${location.pathname}${location.hash}`);
      toast('Couldn’t sign in with Google.', { type: 'error' });
    }

    const signedOutState = (): State => ({ ...demoState(), session: 'signedOut' });

    const hydrate = async (user: User) => {
      const fresh = sessionStorage.getItem(SIGNING_IN) === '1';
      sessionStorage.removeItem(SIGNING_IN);
      const snap = readSnap(user.id);
      try {
        // Edits saved on this device while offline go up first, so the pull below includes them.
        if (snap) await push(user.id, snap, pick(stateRef.current)).catch(() => undefined);
        const remote = await pull(user.id);
        if (!alive) return;
        const meta = user.user_metadata ?? {};
        const fullName: string = meta.full_name || meta.name || user.email?.split('@')[0] || 'You';
        let next: State;
        if (remote) {
          next = { ...stateRef.current, ...remote, session: remote.onboarded ? 'signedIn' : 'onboarding' };
          writeSnap(user.id, remote);
        } else {
          const blank = freshState(user.email ?? '', fullName);
          next = { ...blank, profile: { ...blank.profile, avatar: meta.avatar_url || meta.picture || undefined }, session: 'onboarding' };
          clearSnap();
          if (fresh) trackStep('New account');
        }
        synced.current = remote;
        uidRef.current = user.id;
        setUid(user.id);
        set(() => next);
        if (fresh) toast(remote?.onboarded ? `Welcome back, ${next.profile.name}` : `Signed in as ${user.email}`);
      } catch {
        if (!alive) return;
        if (snap) {
          // Offline: keep using what this device has and sync when the connection returns.
          synced.current = snap;
          uidRef.current = user.id;
          setUid(user.id);
          toast('You’re offline. Changes will sync when you’re back online.');
        } else {
          set(signedOutState);
          toast('Couldn’t load your data. Check your connection and try again.', { type: 'error' });
        }
      }
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      // Supabase asks that no other Supabase call runs inside this callback, so defer.
      setTimeout(() => {
        if (!alive) return;
        const user = session?.user;
        if (user && user.id !== uidRef.current && (event === 'INITIAL_SESSION' || event === 'SIGNED_IN')) {
          void hydrate(user);
        } else if (!user && (event === 'INITIAL_SESSION' || event === 'SIGNED_OUT')) {
          uidRef.current = null;
          synced.current = null;
          setUid(null);
          if (event === 'SIGNED_OUT') clearSnap();
          // Without an account the device holds no one's data.
          if (event === 'SIGNED_OUT' || stateRef.current.session !== 'signedOut') set(signedOutState);
        }
      }, 0);
    });

    const online = () => setRetry((n) => n + 1);
    window.addEventListener('online', online);
    return () => { alive = false; subscription.unsubscribe(); window.removeEventListener('online', online); };
  }, [set]);

  // Write changes a moment after they happen, batching quick edits together.
  useEffect(() => {
    if (!uid || state.session === 'signedOut') return;
    const t = window.setTimeout(async () => {
      if (uidRef.current !== uid) return;
      const next = pick(stateRef.current);
      const prev = synced.current;
      if (prev && JSON.stringify(prev) === JSON.stringify(next)) return;
      try {
        await push(uid, prev, next);
        if (uidRef.current !== uid) return;
        synced.current = next;
        writeSnap(uid, next);
      } catch { /* kept for the next change or when the connection returns */ }
    }, 800);
    return () => window.clearTimeout(t);
  }, [state, uid, retry]);

  return null;
}
