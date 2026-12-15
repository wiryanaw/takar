import { useEffect, useState } from 'react';
import { signOutCloud } from '../lib/cloud';
import {
  IconArrowDownRight, IconBell, IconBodyScan, IconCalendar, IconClock, IconDeviceDesktopAnalytics, IconFileExport, IconFlag,
  IconHelpCircle, IconRuler2, IconSettings, IconShieldCheck, IconTarget, IconTrash, IconUser, IconWeight,
} from '@tabler/icons-react';
import { useStore, sortEntries, round1, PACE_LABEL, type Unit } from '../lib/store';
import { useRouter } from '../lib/router';
import { fmtLong, fmtShortYear } from '../lib/date';
import { cmToFtIn, fmtHeight, fmtW, fromUnit, toUnit } from '../lib/format';
import { fileToDataUrl, pickImage } from '../lib/image';
import { Avatar, Button, Chip, CollapsingTitleBar, Icon3D, InputField, NavBar, Notice, Segmented, SettingsCard, SettingsRow } from '../components/ui';
import { Dialog, Sheet, SheetHeader, toast } from '../components/overlays';
import { ExportSheet } from './History';
import { PageHeader, SectionNav } from '../components/desktop';
import { useDesktop } from '../lib/desktop';
import { bmiInfo } from './Bmi';

const TIMES = ['06:00', '06:30', '07:00', '07:30', '08:00', '08:30'];
const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function daysLabel(days: boolean[]) {
  const on = days.filter(Boolean).length;
  if (on === 7) return 'Every day';
  if (on === 0) return 'No days';
  if (on === 5 && days.slice(0, 5).every(Boolean)) return 'Weekdays';
  if (on === 2 && days[5] && days[6]) return 'Weekends';
  return DAY_NAMES.filter((_, i) => days[i]).map((d) => d.slice(0, 3)).join(', ');
}

type SheetName = 'time' | 'days' | 'unit' | 'height' | 'export' | null;

const SECTIONS = [
  { id: 'account', label: 'Account', Icon: IconUser },
  { id: 'reminder', label: 'Reminder', Icon: IconBell },
  { id: 'goal', label: 'Goal & units', Icon: IconTarget },
  { id: 'calm', label: 'Calm mode', Icon: IconSettings },
  { id: 'data', label: 'Data', Icon: IconFileExport },
  { id: 'help', label: 'Help & privacy', Icon: IconHelpCircle },
];

export function Profile() {
  const { state, set } = useStore();
  const { go } = useRouter();
  const s = state.settings;
  const [sheet, setSheet] = useState<SheetName>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const close = () => setSheet(null);
  const setSettings = (patch: Partial<typeof s>) => set((st) => ({ ...st, settings: { ...st.settings, ...patch } }));

  const goal = state.goal;
  const goalValue = !goal ? 'Not set' : goal.type === 'track' ? 'Just tracking' : goal.type === 'maintain' ? `${fmtW(goal.targetKg, s.unit)} · Maintain` : `${fmtW(goal.targetKg, s.unit)} · ${PACE_LABEL[goal.pace]}`;

  const deleteAll = () => {
    set((st) => ({
      ...st, entries: [], goal: null, measurements: [], recentSearches: [],
      settings: { ...st.settings, reminderOn: false }, profile: { ...st.profile, since: st.profile.since },
    }));
    setConfirmDelete(false);
    go('/today', { replace: true, dir: 'none' });
    toast('All your data was deleted.');
  };

  const signOut = () => {
    setConfirmSignOut(false);
    void signOutCloud();
    set((st) => ({ ...st, session: 'signedOut' }));
    go('/today', { replace: true, dir: 'none' });
    toast('You’re signed out');
  };

  const count = state.entries.length;
  const bmi = bmiInfo(state);
  const desktop = useDesktop();

  return (
    <main className="screen screen--tab profile">
      {desktop
        ? <PageHeader title="Profile" subtitle="Account and preferences" />
        : <CollapsingTitleBar title="Profile" />}
      <div className={desktop ? 'dk-profile' : undefined}>
      {desktop && <SectionNav items={SECTIONS} label="Profile sections" />}
      <div className="profile__body">
        <button type="button" id="sec-account" className="profile-head" onClick={() => go('/profile/edit')}>
          <Avatar name={state.profile.fullName} size={56} src={state.profile.avatar} />
          <span className="list-row__text">
            <span className="t-heading">{state.profile.fullName}</span>
            <span className="t-label c-secondary">Tracking since {fmtShortYear(state.profile.since)}</span>
          </span>
          <svg width="20" height="20" viewBox="0 0 24 24" className="settings-row__chev" aria-hidden><path d="M9 6l6 6l-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>

        <SettingsCard id="sec-reminder" label="Reminder">
          <SettingsRow
            icon={<IconBell size={20} stroke={1.75} />} title="Daily reminder" subtitle="A quiet nudge if you haven’t logged yet" trailing="toggle" checked={s.reminderOn}
            onToggle={(v) => {
              if (v) { try { void Notification?.requestPermission?.(); } catch { /* unsupported */ } }
              setSettings({ reminderOn: v });
              toast(v ? `Reminder on at ${s.reminderTime}.` : 'Reminder off.');
            }}
          />
          <SettingsRow icon={<IconClock size={20} stroke={1.75} />} title="Time" value={s.reminderTime} onClick={() => setSheet('time')} />
          <SettingsRow icon={<IconCalendar size={20} stroke={1.75} />} title="Days" value={daysLabel(s.reminderDays)} onClick={() => setSheet('days')} />
        </SettingsCard>

        <SettingsCard id="sec-goal" label="Goal & units">
          <SettingsRow icon={<IconTarget size={20} stroke={1.75} />} title="Goal" value={goalValue} onClick={() => go('/goal')} />
          <SettingsRow icon={<IconWeight size={20} stroke={1.75} />} title="Weight unit" value={s.unit} onClick={() => setSheet('unit')} />
          <SettingsRow icon={<IconRuler2 size={20} stroke={1.75} />} title="Height" value={fmtHeight(state.profile.heightCm, s.heightUnit)} onClick={() => setSheet('height')} />
          <SettingsRow icon={<IconBodyScan size={20} stroke={1.75} />} title="BMI & healthy weight" value={`${bmi.value.toFixed(1)} · ${bmi.level}`} onClick={() => go('/history/bmi')} />
        </SettingsCard>

        <SettingsCard id="sec-calm" label="Calm mode">
          <SettingsRow icon={<IconArrowDownRight size={20} stroke={1.75} />} title="Hide daily changes" subtitle="Show the trend first, not daily jumps" trailing="toggle" checked={s.hideDaily} onToggle={(v) => setSettings({ hideDaily: v })} />
          <SettingsRow icon={<IconFlag size={20} stroke={1.75} />} title="Milestone messages" subtitle={`Only at every 1 ${s.unit} of trend change`} trailing="toggle" checked={s.milestones} onToggle={(v) => setSettings({ milestones: v })} />
        </SettingsCard>

        <SettingsCard id="sec-data" label="Data">
          <SettingsRow icon={<IconDeviceDesktopAnalytics size={20} stroke={1.75} />} title="Connect a smart scale" value="Off" onClick={() => go('/profile/scale')} />
          <SettingsRow icon={<IconFileExport size={20} stroke={1.75} />} title="Export as CSV" onClick={() => setSheet('export')} />
          <SettingsRow icon={<IconTrash size={20} stroke={1.75} />} title="Delete all data" destructive onClick={() => setConfirmDelete(true)} />
        </SettingsCard>

        <SettingsCard id="sec-help" label="Help & privacy">
          <SettingsRow icon={<IconHelpCircle size={20} stroke={1.75} />} title="Help & FAQ" onClick={() => go('/profile/help')} />
          <SettingsRow icon={<IconShieldCheck size={20} stroke={1.75} />} title="Privacy policy" onClick={() => go('/profile/privacy')} />
        </SettingsCard>

        <Button kind="secondary" block={!desktop} className="profile__signout" onClick={() => setConfirmSignOut(true)}>Sign out</Button>
      </div>
      </div>

      <TimeSheet open={sheet === 'time'} onClose={close} value={s.reminderTime} onSave={(t) => { setSettings({ reminderTime: t, reminderOn: true }); close(); toast(`Reminder set for ${t}.`); }} />
      <DaysSheet open={sheet === 'days'} onClose={close} value={s.reminderDays} onSave={(d) => { setSettings({ reminderDays: d }); close(); toast(`Reminder days: ${daysLabel(d).toLowerCase()}.`); }} />
      <UnitSheet open={sheet === 'unit'} onClose={close} value={s.unit} onChange={(u) => setSettings({ unit: u })} />
      <HeightSheet open={sheet === 'height'} onClose={close} />
      <ExportSheet open={sheet === 'export'} onClose={close} />

      <Dialog
        open={confirmDelete} onClose={() => setConfirmDelete(false)} icon="delete" tone="destructive"
        title="Delete all your data?"
        message={`${count} ${count === 1 ? 'entry' : 'entries'}, notes, measurements and your goal will be removed for good. Export a CSV first if you want a copy.`}
        confirmLabel="Delete everything" cancelLabel="Export first"
        onConfirm={deleteAll} onCancel={() => { setConfirmDelete(false); setSheet('export'); }}
      />
      <Dialog
        open={confirmSignOut} onClose={() => setConfirmSignOut(false)} icon="signout"
        title="Sign out of Takar?" message="Your entries stay saved. Sign in with Google any time to pick up where you left off."
        confirmLabel="Sign out" onConfirm={signOut}
      />
    </main>
  );
}

/* ---------- Sheets ---------- */

function TimeSheet({ open, onClose, value, onSave }: { open: boolean; onClose: () => void; value: string; onSave: (t: string) => void }) {
  const [t, setT] = useState(value);
  useEffect(() => { if (open) setT(value); }, [open, value]);
  const custom = !TIMES.includes(t);
  return (
    <Sheet open={open} onRequestClose={onClose} label="Reminder time">
      <div className="sheet-body">
        <SheetHeader title="Reminder time" subtitle="We only nudge you if you haven’t logged yet." onClose={onClose} />
        <div className="chips" role="radiogroup" aria-label="Time">
          {TIMES.map((x) => <Chip key={x} selected={x === t} onClick={() => setT(x)}>{x}</Chip>)}
          <label className={`chip ${custom ? 'is-selected' : ''}`}>
            {custom ? t : 'Other time'}
            <input type="time" className="date-overlay" value={t} onChange={(e) => e.target.value && setT(e.target.value)} aria-label="Other time" />
          </label>
        </div>
        <Button block onClick={() => onSave(t)}>Save</Button>
      </div>
    </Sheet>
  );
}

function DaysSheet({ open, onClose, value, onSave }: { open: boolean; onClose: () => void; value: boolean[]; onSave: (d: boolean[]) => void }) {
  const [d, setD] = useState(value);
  useEffect(() => { if (open) setD(value); }, [open, value]);
  const preset = (p: boolean[]) => setD(p);
  const label = daysLabel(d);
  return (
    <Sheet open={open} onRequestClose={onClose} label="Reminder days">
      <div className="sheet-body">
        <SheetHeader title="Reminder days" subtitle="Pick the mornings you usually weigh in." onClose={onClose} />
        <div className="day-toggles" role="group" aria-label="Days">
          {DAY_LETTERS.map((l, i) => (
            <button
              key={i} type="button" className={`day-toggle ${d[i] ? 'is-on' : ''}`} aria-pressed={d[i]} aria-label={DAY_NAMES[i]}
              onClick={() => setD(d.map((v, j) => (j === i ? !v : v)))}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="chips">
          <Chip selected={label === 'Every day'} onClick={() => preset([true, true, true, true, true, true, true])}>Every day</Chip>
          <Chip selected={label === 'Weekdays'} onClick={() => preset([true, true, true, true, true, false, false])}>Weekdays</Chip>
          <Chip selected={label === 'Weekends'} onClick={() => preset([false, false, false, false, false, true, true])}>Weekends</Chip>
        </div>
        <Button block disabled={!d.some(Boolean)} onClick={() => onSave(d)}>Save</Button>
      </div>
    </Sheet>
  );
}

function UnitSheet({ open, onClose, value, onChange }: { open: boolean; onClose: () => void; value: Unit; onChange: (u: Unit) => void }) {
  return (
    <Sheet open={open} onRequestClose={onClose} label="Weight unit">
      <div className="sheet-body">
        <SheetHeader title="Weight unit" subtitle="Past entries convert automatically." onClose={onClose} />
        <div className="settings-group settings-group--flush" role="radiogroup" aria-label="Weight unit">
          <SettingsRow title="Kilograms" subtitle="kg" trailing="check" checked={value === 'kg'} onClick={() => onChange('kg')} />
          <SettingsRow title="Pounds" subtitle="lb" trailing="check" checked={value === 'lb'} onClick={() => onChange('lb')} />
        </div>
        <Button block onClick={onClose}>Done</Button>
      </div>
    </Sheet>
  );
}

function HeightSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, set } = useStore();
  const [unit, setUnit] = useState(state.settings.heightUnit);
  const [cm, setCm] = useState('');
  const [ft, setFt] = useState('');
  const [inch, setInch] = useState('');
  useEffect(() => {
    if (!open) return;
    const h = state.profile.heightCm;
    setUnit(state.settings.heightUnit); setCm(String(Math.round(h)));
    const f = cmToFtIn(h); setFt(String(f.ft)); setInch(String(f.inch));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const value = unit === 'cm' ? Number(cm) : (Number(ft) * 12 + Number(inch || 0)) * 2.54;
  const valid = Number.isFinite(value) && value >= 120 && value <= 220;
  const save = () => {
    set((s) => ({ ...s, profile: { ...s.profile, heightCm: Math.round(value * 10) / 10 }, settings: { ...s.settings, heightUnit: unit } }));
    onClose();
    toast(`Height saved. ${fmtHeight(value, unit)}.`);
  };
  const digits = (v: string) => v.replace(/[^\d]/g, '').slice(0, 3);
  return (
    <Sheet open={open} onRequestClose={onClose} label="Height">
      <div className="sheet-body">
        <SheetHeader title="Height" subtitle="Used for BMI only. Nobody else sees it." onClose={onClose} />
        <Segmented label="Height unit" value={unit} onChange={setUnit} options={[{ value: 'cm', label: 'cm' }, { value: 'ftin', label: 'ft in' }]} />
        {unit === 'cm' ? (
          <InputField label="Height" value={cm} onChange={(v) => setCm(digits(v))} suffix="cm" inputMode="numeric" error={cm && !valid ? 'Enter a height between 120 and 220 cm' : undefined} />
        ) : (
          <div className="row gap-12">
            <InputField label="Feet" value={ft} onChange={(v) => setFt(digits(v).slice(0, 1))} suffix="ft" inputMode="numeric" className="grow" />
            <InputField label="Inches" value={inch} onChange={(v) => setInch(digits(v).slice(0, 2))} suffix="in" inputMode="numeric" className="grow" />
          </div>
        )}
        <Button block disabled={!valid} onClick={save}>Save</Button>
      </div>
    </Sheet>
  );
}

/* =======================================================================
   Edit profile
   ======================================================================= */

export function EditProfile() {
  const { state, set } = useStore();
  const { back } = useRouter();
  const p = state.profile;
  const unit = state.settings.unit;
  const first = sortEntries(state.entries)[0];
  const [fullName, setFullName] = useState(p.fullName);
  const [birth, setBirth] = useState(p.birth);
  const [height, setHeight] = useState(String(Math.round(p.heightCm)));
  const [start, setStart] = useState(toUnit(first?.kg ?? p.startKg, unit).toFixed(1));
  const [avatar, setAvatar] = useState(p.avatar);

  const h = Number(height), w = Number(start.replace(',', '.'));
  const hErr = height && (h < 120 || h > 220) ? 'Enter a height between 120 and 220 cm' : undefined;
  const wErr = start && !(w > 0) ? 'Enter a weight' : undefined;
  const valid = fullName.trim() && !hErr && !wErr && h && w;

  const save = () => {
    const kg = round1(fromUnit(w, unit));
    set((s) => ({
      ...s,
      profile: { ...s.profile, fullName: fullName.trim(), name: fullName.trim().split(' ')[0], birth, heightCm: h, startKg: kg, avatar },
      entries: first ? s.entries.map((e) => (e.id === first.id ? { ...e, kg } : e)) : s.entries,
    }));
    back('/profile');
    toast('Profile saved.');
  };

  const changePhoto = async () => {
    const file = await pickImage(false);
    if (file) setAvatar(await fileToDataUrl(file, 320));
  };

  return (
    <main className="screen edit-profile">
      <NavBar title="Edit profile" onBack={() => back('/profile')} />
      <div className="pad stack gap-16">
        <div className="stack center gap-12 edit-profile__avatar">
          <Avatar name={fullName || p.fullName} size={88} src={avatar} />
          <button type="button" className="link t-label" onClick={changePhoto}>Change photo</button>
        </div>
        <InputField label="Name" value={fullName} onChange={setFullName} autoComplete="name" />
        <InputField label="Email" value={p.email} onChange={() => {}} readOnly clearable={false} helper="Used to sign in and back up your data" />
        <div className="field">
          <label className="field__label t-label" htmlFor="birth">Birth date</label>
          <label className="field__box date-field">
            <span className="field__input">{birth ? fmtLong(birth) : 'Add your birth date'}</span>
            <input id="birth" type="date" className="date-overlay" value={birth} max="2014-12-31" onChange={(e) => setBirth(e.target.value)} />
          </label>
          <p className="field__help t-caption c-secondary">For BMI context only</p>
        </div>
        <InputField label="Height" value={height} onChange={(v) => setHeight(v.replace(/[^\d]/g, '').slice(0, 3))} suffix="cm" inputMode="numeric" clearable={false} error={hErr} />
        <InputField
          label="Starting weight" value={start} onChange={(v) => setStart(v.replace(/[^\d.,]/g, ''))} suffix={unit} inputMode="decimal" clearable={false}
          error={wErr} helper={first ? `Logged on ${fmtShortYear(first.date)}` : undefined}
        />
      </div>
      <div className="footer-actions">
        <Button block disabled={!valid} onClick={save}>Save changes</Button>
      </div>
    </main>
  );
}

/* =======================================================================
   Connect a smart scale
   ======================================================================= */

const SCALES = [
  { name: 'Withings', models: 'Body+, Body Smart, Body Comp' },
  { name: 'Garmin', models: 'Index S2, Index BPM' },
  { name: 'Fitbit', models: 'Aria Air' },
  { name: 'Health Connect', models: 'Any scale that syncs to Android' },
];

export function SmartScale() {
  const { back } = useRouter();
  return (
    <main className="screen smart-scale">
      <NavBar title="Smart scale" onBack={() => back('/profile')} />
      <div className="pad stack gap-24">
        <header className="stack center gap-8 smart-scale__head">
          <Icon3D name="scale" size="xl" className="pop-in" />
          <h1 className="t-title">Connect a smart scale</h1>
          <p className="t-body c-secondary">New weights arrive on their own each morning. You can still log by hand anytime.</p>
        </header>
        <section>
          <p className="t-label c-secondary">Works with</p>
          <div className="settings-group">
            {SCALES.map((s) => (
              <SettingsRow
                key={s.name} title={s.name} subtitle={s.models} value={<span className="c-accent">Connect</span>}
                onClick={() => toast(`${s.name} sync is coming soon. Log by hand for now.`, { type: 'info' })}
              />
            ))}
          </div>
        </section>
        <Notice>Takar only reads weight and body fat. Nothing else is shared.</Notice>
      </div>
    </main>
  );
}
