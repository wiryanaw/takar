// Generates Takar demo data: 75 days from 1 Oct 2026, 6 missed days, EMA alpha 0.15.
import { writeFileSync } from 'node:fs';
const ALPHA = 0.15;
const start = Date.UTC(2026, 9, 1);
const DAYS = 75;
const missed = new Set(['2026-10-09', '2026-10-23', '2026-11-07', '2026-11-15', '2026-11-28', '2026-12-10']);
const fixed = { '2026-10-01': 78.0, '2026-12-08': 72.9, '2026-12-09': 73.0, '2026-12-11': 72.3, '2026-12-12': 72.6, '2026-12-13': 72.7, '2026-12-14': 72.2 };
const iso = (i) => new Date(start + i * 864e5).toISOString().slice(0, 10);
function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }
function build(seed, end, curve) {
  const r = rng(seed); const out = [];
  for (let i = 0; i < DAYS; i++) {
    const d = iso(i); const noise = (r() - 0.5) * 1.1;
    const p = i / (DAYS - 1); const base = 78 - (78 - end) * (1 - Math.pow(1 - p, curve));
    if (missed.has(d)) { r(); continue; }
    out.push({ date: d, kg: Math.round((fixed[d] ?? base + noise) * 10) / 10 });
  }
  return out;
}
function ema(list) { let t; const m = {}; for (const e of list) { t = t === undefined ? e.kg : t + ALPHA * (e.kg - t); m[e.date] = t; } return m; }
const targets = { '2026-12-14': 72.7, '2026-12-07': 72.9, '2026-11-30': 73.3, '2026-11-14': 74.1 };
let best;
for (let seed = 1; seed < 4000; seed++) for (const end of [72.0, 72.1, 72.2, 72.3, 72.4]) for (const curve of [1.2, 1.4, 1.6, 1.8, 2.0]) {
  const l = build(seed, end, curve); const m = ema(l);
  const score = Object.entries(targets).reduce((s, [d, v]) => s + Math.abs(Math.round(m[d] * 10) / 10 - v) * 10 + Math.abs(m[d] - v), 0);
  if (!best || score < best.score) best = { score, seed, end, curve, l, m };
}
const times = rng(99);
const special = { '2026-12-14': ['06:42', 'Before breakfast'], '2026-12-13': ['07:05'], '2026-12-12': ['06:58'], '2026-12-11': ['06:40'], '2026-12-09': ['06:51'] };
const notes = { '2026-12-12': 'Late dinner last night', '2026-12-08': 'Long walk after work', '2026-11-20': 'Late flight, slept badly', '2026-11-01': 'Late snack after work' };
const entries = best.l.map((e) => {
  const mins = 395 + Math.floor(times() * 30);
  const t = special[e.date]?.[0] ?? `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  return { id: e.date, date: e.date, time: t, kg: e.kg, tag: special[e.date]?.[1] ?? (e.date === '2026-10-01' ? 'First entry' : 'Morning'), note: notes[e.date] };
});
console.log('score', best.score.toFixed(3), 'seed', best.seed, 'end', best.end, 'curve', best.curve);
for (const d of Object.keys(targets)) console.log(d, best.m[d].toFixed(2));
writeFileSync(new URL('../src/data/demo.json', import.meta.url), JSON.stringify({ alpha: ALPHA, entries }, null, 0));
console.log(entries.length, 'entries');
