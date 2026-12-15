import { useEffect, useMemo, useState } from 'react';
import { IconCalendarEvent, IconNotes } from '@tabler/icons-react';
import { Dialog, Sheet, SheetHeader, toast } from '../components/overlays';
import { Button, IconButton, InputField, Segmented, WeightValue } from '../components/ui';
import { DatePicker } from '../components/datepicker';
import { useDesktop } from '../lib/desktop';
import { ValueEntry, type EntryMode } from '../components/entry';
import { useStore, entryOn, sortEntries, trendSeries, round1, type Entry, type Unit } from '../lib/store';
import { TODAY, fmtDayRow, fmtRelativeDay, fmtShort, nowTime, tagFor } from '../lib/date';
import { fmtW, fromUnit, splitW, toUnit } from '../lib/format';

/* =======================================================================
   Log weight: the core action. A few taps: slide, save.
   Closing with unsaved changes asks "Discard?" first.
   ======================================================================= */

export function LogWeightSheet({ open, date = TODAY, onClose, onSaved }: {
  open: boolean; date?: string; onClose: () => void; onSaved?: (entry: Entry, trend: number) => void;
}) {
  const { state, set } = useStore();
  const desktop = useDesktop();
  const unit = state.settings.unit;
  // The weight a day starts on: its own entry, else the last one before it.
  const startKgFor = (d: string) =>
    entryOn(state.entries, d)?.kg ?? sortEntries(state.entries).filter((e) => e.date < d).at(-1)?.kg ?? state.profile.startKg;

  const [day, setDay] = useState(date);
  const [kg, setKg] = useState(() => startKgFor(date));
  const [entryUnit, setEntryUnit] = useState<Unit>(unit);
  const [mode, setMode] = useState<EntryMode>('slide');
  const [note, setNote] = useState(entryOn(state.entries, date)?.note ?? '');
  const [showNote, setShowNote] = useState(!!entryOn(state.entries, date)?.note);
  const [confirm, setConfirm] = useState(false);
  const [picking, setPicking] = useState(false);
  const [pick, setPick] = useState(date);

  const goToDay = (d: string) => {
    const ex = entryOn(state.entries, d);
    setDay(d); setKg(startKgFor(d)); setNote(ex?.note ?? ''); setShowNote(!!ex?.note);
  };

  // Fresh values each time the sheet opens.
  useEffect(() => {
    if (!open) return;
    goToDay(date); setEntryUnit(unit); setMode('slide'); setConfirm(false); setPicking(false);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const existing = entryOn(state.entries, day);
  const dirty = round1(kg) !== round1(startKgFor(day)) || note !== (existing?.note ?? '');
  const shown = toUnit(kg, entryUnit);
  const [whole, rest] = splitW(kg, entryUnit);
  const prev = sortEntries(state.entries).filter((e) => e.date < day).at(-1);
  const time = existing?.time ?? (day === TODAY ? nowTime() : '07:00');
  const logged = useMemo(() => new Set(state.entries.map((e) => e.date)), [state.entries]);

  const openPicker = () => { setPick(day); setPicking(true); };
  const usePick = () => { if (pick !== day) goToDay(pick); setPicking(false); };

  const requestClose = () => {
    // From the calendar, closing goes back to the weight, not out of the sheet.
    if (picking) { setPicking(false); return false; }
    if (dirty) { setConfirm(true); return false; }
    onClose();
  };

  const save = () => {
    const entry: Entry = {
      id: day, date: day, time, kg: round1(kg),
      tag: existing?.tag ?? tagFor(time),
      note: note.trim() || undefined,
    };
    const entries = [...state.entries.filter((e) => e.date !== day), entry];
    const trend = trendSeries(entries).at(-1)?.trend ?? entry.kg;
    set((s) => ({ ...s, entries }));
    onClose();
    toast(`Weight saved. Trend is ${fmtW(trend, unit)}.`);
    if (state.settings.milestones) {
      const before = trendSeries(state.entries).at(-1)?.trend;
      if (before && Math.floor(before) !== Math.floor(trend)) setTimeout(() => toast(`Your trend reached ${Math.round(toUnit(trend, unit))} ${unit}.`, { type: 'info' }), 600);
    }
    onSaved?.(entry, trend);
  };

  const step = entryUnit === 'kg' ? 0.1 : 0.2;
  const [min, max] = entryUnit === 'kg' ? [30, 250] : [66, 551];
  const pickLabel = pick === TODAY ? 'Use today' : `Use ${fmtDayRow(pick)}`;

  return (
    <>
      <Sheet open={open} onRequestClose={requestClose} label={picking ? 'Choose date' : 'Log weight'} className="log-dialog">
        {picking ? (
          <div className="sheet-body log-sheet date-sheet" key="pick">
            <SheetHeader
              layout={desktop ? 'centered' : 'left'} title="Choose date" subtitle="Log a weight for an earlier day"
              onClose={() => setPicking(false)}
            />
            <div className="log-sheet__body">
              <DatePicker value={pick} onChange={setPick} max={TODAY} today={TODAY} logged={logged} />
            </div>
            <div className="log-sheet__footer">
              {desktop && <Button kind="secondary" block onClick={() => setPicking(false)}>Cancel</Button>}
              <Button block onClick={usePick}>{pickLabel}</Button>
            </div>
          </div>
        ) : (
          <div className="sheet-body log-sheet" key="log">
            <SheetHeader
              layout="centered" title="Log weight" subtitle={`${fmtRelativeDay(day)}, ${time}`} onClose={requestClose}
              action={(
                <IconButton label="Change date" onClick={openPicker}>
                  <IconCalendarEvent size={20} stroke={1.75} />
                </IconButton>
              )}
            />
            <div className="log-sheet__body">
              <ValueEntry
                mode={mode} onModeChange={setMode} value={Number(shown.toFixed(1))}
                onChange={(v) => setKg(fromUnit(v, entryUnit))}
                min={min} max={max} step={step} major={5} unit={entryUnit} rulerLabel="Weight"
                hero={(
                  <div className="stack center gap-6 log-sheet__hero">
                    <WeightValue whole={whole} rest={rest} />
                    <p className="t-label c-secondary">{prev ? `${fmtRelativeDay(prev.date)} ${fmtW(prev.kg, entryUnit)}` : 'Your first entry'}</p>
                  </div>
                )}
              />
              <Segmented
                label="Unit" value={entryUnit} onChange={setEntryUnit}
                options={[{ value: 'kg', label: 'kg' }, { value: 'lb', label: 'lb' }]}
              />
              {showNote && (
                <div className="reveal">
                  <textarea className="note-input" placeholder="Add a note, like late dinner or a long run" value={note} onChange={(e) => setNote(e.target.value)} autoFocus={!existing?.note} aria-label="Note" maxLength={140} />
                </div>
              )}
              {!showNote && (
                <div className="row" style={{ justifyContent: 'center' }}>
                  <button type="button" className="chip chip--lg" onClick={() => setShowNote(true)}><IconNotes size={18} stroke={1.75} />Add note</button>
                </div>
              )}
            </div>
            <div className="log-sheet__footer">
              {desktop && <Button kind="secondary" block onClick={requestClose}>Cancel</Button>}
              <Button block onClick={save}>Save entry</Button>
            </div>
          </div>
        )}
      </Sheet>
      <Dialog
        open={confirm} onClose={() => setConfirm(false)} icon="warning" tone="destructive"
        title="Discard this weight?"
        message={`You haven’t saved ${fmtW(kg, entryUnit)} yet. If you leave now, it won’t be logged.`}
        confirmLabel="Discard" cancelLabel="Keep editing"
        onConfirm={() => { setConfirm(false); onClose(); }}
      />
    </>
  );
}

/* =======================================================================
   Add measurements: body fat, waist, hips.
   ======================================================================= */

export function MeasurementsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, set } = useStore();
  const last = [...state.measurements].reverse();
  const lastOf = (k: 'bodyFat' | 'waist' | 'hips') => last.find((m) => m[k] != null)?.[k];
  const [vals, setVals] = useState({ bodyFat: '', waist: '', hips: '' });
  useEffect(() => { if (open) setVals({ bodyFat: '', waist: '', hips: '' }); }, [open]);

  const parse = (s: string) => { const n = parseFloat(s.replace(',', '.')); return Number.isFinite(n) ? n : undefined; };
  const any = Object.values(vals).some((v) => parse(v) != null);

  const save = () => {
    const m = { date: TODAY, bodyFat: parse(vals.bodyFat), waist: parse(vals.waist), hips: parse(vals.hips) };
    set((s) => ({ ...s, measurements: [...s.measurements.filter((x) => x.date !== TODAY), { ...s.measurements.find((x) => x.date === TODAY), ...Object.fromEntries(Object.entries(m).filter(([, v]) => v != null)) } as typeof m] }));
    onClose();
    toast('Measurements saved.');
  };

  const field = (k: 'bodyFat' | 'waist' | 'hips', label: string, suffix: string, helper: string) => (
    <InputField
      label={label} value={vals[k]} onChange={(v) => setVals((s) => ({ ...s, [k]: v.replace(/[^\d.,]/g, '') }))} suffix={suffix}
      inputMode="decimal" placeholder={lastOf(k)?.toFixed(1)} helper={helper}
    />
  );

  return (
    <Sheet open={open} onRequestClose={onClose} label="Add measurements">
      <div className="sheet-body">
        <SheetHeader title="Add measurements" subtitle={`Today, ${fmtShort(TODAY)} · fill in what you have`} onClose={onClose} />
        {field('bodyFat', 'Body fat', '%', 'From a smart scale or caliper')}
        {field('waist', 'Waist', 'cm', 'Around your navel, breathing out')}
        {field('hips', 'Hips', 'cm', 'At the widest point')}
        <Button block onClick={save} disabled={!any}>Save measurements</Button>
      </div>
    </Sheet>
  );
}
