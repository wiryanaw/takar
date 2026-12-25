import { useRef, useState } from 'react';
import { signOutCloud } from '../lib/cloud';
import { trackStep } from '../lib/analytics';
import { IconBell } from '@tabler/icons-react';
import { useStore, round1, PACE_KG, PACE_LABEL, type GoalType, type Pace, type Unit } from '../lib/store';
import { useRouter } from '../lib/router';
import { TODAY, fmtMonthYearShort, nowTime, tagFor } from '../lib/date';
import { cmToFtIn, fmtW, fromUnit, splitW, toUnit } from '../lib/format';
import { Avatar, Button, Icon3D, InputField, ListRow, Notice, OptionCard, Segmented, SettingsRow, WeightValue, Chip } from '../components/ui';
import { ValueEntry, type EntryMode } from '../components/entry';
import { toast } from '../components/overlays';
import { FlowScreen, GoalWeightInput, PacePicker, etaFor, goalPresets } from './flow';

const TOTAL = 7;
const TIMES = ['06:00', '06:30', '07:00', '07:30'];

const GOAL_TYPES: { value: GoalType; title: string; subtitle: string }[] = [
  { value: 'lose', title: 'Lose weight', subtitle: 'Reach a lower weight at a steady pace' },
  { value: 'maintain', title: 'Maintain my weight', subtitle: 'Stay within a range you choose' },
  { value: 'gain', title: 'Gain weight', subtitle: 'Build up gradually' },
  { value: 'track', title: 'Just track for now', subtitle: 'No goal, only your trend' },
];

export function Onboarding() {
  const { state, set } = useStore();
  const { go } = useRouter();
  const p = state.profile;

  const [step, setStep] = useState(1);
  const [dir, setDir] = useState<'forward' | 'back'>('forward');
  const [name, setName] = useState(p.name);
  const [heightCm, setHeightCm] = useState(p.heightCm);
  const [heightUnit, setHeightUnit] = useState(state.settings.heightUnit);
  const [unit, setUnit] = useState<Unit>(state.settings.unit);
  const [kg, setKg] = useState(p.startKg);
  const [goalType, setGoalType] = useState<GoalType>('lose');
  const [goalKg, setGoalKg] = useState<number | null>(null);
  const [pace, setPace] = useState<Pace>('steady');
  const [skippedGoal, setSkippedGoal] = useState(false);
  const [time, setTime] = useState(state.settings.reminderTime);
  const [reminder, setReminder] = useState(true);
  const [reminderSaved, setReminderSaved] = useState(false);
  const [mode, setMode] = useState<EntryMode>('slide');
  const firstTime = useRef(nowTime());
  const timeInput = useRef<HTMLInputElement>(null);

  const to = (n: number, d: 'forward' | 'back' = 'forward') => { setDir(d); setMode('slide'); setStep(n); window.scrollTo(0, 0); };
  const hasGoalWeight = goalType !== 'track';
  const hasPace = goalType === 'lose' || goalType === 'gain';
  const presets = goalPresets(kg, goalType === 'gain' ? 'gain' : goalType === 'maintain' ? 'maintain' : 'lose');
  const target = goalKg ?? presets[goalType === 'maintain' ? 1 : 2] ?? presets[0];

  const next = () => {
    if (step === 4) return to(hasGoalWeight ? 5 : 7);
    if (step === 5) return to(hasPace ? 6 : 7);
    to(step + 1);
  };
  const prev = () => {
    if (step === 1) { void signOutCloud(); set((s) => ({ ...s, session: 'signedOut' })); return; }
    if (step === 7) return to(hasPace && !skippedGoal ? 6 : hasGoalWeight && !skippedGoal ? 5 : 4, 'back');
    if (step === 8) return to(7, 'back');
    to(step - 1, 'back');
  };

  const saveWeight = () => {
    const time = firstTime.current;
    const entry = { id: TODAY, date: TODAY, time, kg: round1(kg), tag: tagFor(time) };
    set((s) => ({
      ...s,
      profile: { ...s.profile, name: name.trim() || s.profile.name, heightCm, startKg: round1(kg), since: TODAY },
      settings: { ...s.settings, unit, heightUnit },
      entries: [...s.entries.filter((e) => e.date !== TODAY), entry],
    }));
    next();
  };

  const turnOnReminder = (on: boolean) => {
    if (on) { try { void Notification?.requestPermission?.(); } catch { /* unsupported */ } }
    setReminderSaved(on);
    set((s) => ({ ...s, settings: { ...s.settings, reminderOn: on, reminderTime: time } }));
    to(8);
  };

  const finish = () => {
    set((s) => ({
      ...s, session: 'signedIn', onboarded: true,
      goal: skippedGoal || goalType === 'track' ? (goalType === 'track' ? { type: 'track', targetKg: round1(kg), pace } : null) : { type: goalType, targetKg: round1(target), pace },
    }));
    trackStep('Setup finished');
    go('/today', { replace: true, dir: 'none' });
    toast(`Welcome to Takar, ${name.trim() || p.name}.`);
  };

  /* ----- 1. Name ----- */
  if (step === 1) {
    return (
      <FlowScreen
        step={1} total={TOTAL} onBack={prev} dir={dir}
        title="Hi! What should we call you?" subtitle="We took this from your Google account. Change it if you like."
        footer={<Button block disabled={!name.trim()} onClick={() => { set((s) => ({ ...s, profile: { ...s.profile, name: name.trim() } })); next(); }}>Continue</Button>}
      >
        <div className="stack gap-20">
          <div className="google-card">
            <Avatar name={name || p.fullName} />
            <div className="grow">
              <p className="t-caption c-secondary">Signed in with Google</p>
              <p className="t-label ellipsis">{p.email}</p>
            </div>
            <img src="/brand/google.svg" width={24} height={24} alt="" />
          </div>
          <InputField label="First name" value={name} onChange={setName} helper="This is how Takar will greet you" autoComplete="given-name" enterKeyHint="next" maxLength={40} />
        </div>
      </FlowScreen>
    );
  }

  /* ----- 2. Height ----- */
  if (step === 2) {
    const inches = Math.round(heightCm / 2.54);
    const { ft, inch } = cmToFtIn(heightCm);
    return (
      <FlowScreen
        step={2} total={TOTAL} onBack={prev} dir={dir}
        title="How tall are you?" subtitle="We only use your height to work out BMI."
        footer={<Button block onClick={next}>Continue</Button>}
      >
        <div className="stack center gap-20">
          <Segmented label="Height unit" value={heightUnit} onChange={setHeightUnit} options={[{ value: 'cm', label: 'cm' }, { value: 'ftin', label: 'ft in' }]} />
          {heightUnit === 'cm' ? (
            <ValueEntry
              mode={mode} onModeChange={setMode} value={Math.round(heightCm)} onChange={setHeightCm}
              min={120} max={220} step={1} major={5} unit="cm" format={(v) => String(Math.round(v))} rulerLabel="Height" inputLabel="Height"
              hero={<WeightValue whole={String(Math.round(heightCm))} rest=" cm" />}
            />
          ) : (
            <ValueEntry
              mode={mode} onModeChange={setMode} value={inches} onChange={(v) => setHeightCm(v * 2.54)}
              min={48} max={87} step={1} major={6} unit="in" rulerLabel="Height in inches" inputLabel="Height in inches"
              format={(v) => `${Math.floor(v / 12)}′${Math.round(v % 12)}″`}
              hero={<WeightValue whole={`${ft}`} rest={` ft ${inch} in`} />}
            />
          )}
        </div>
      </FlowScreen>
    );
  }

  /* ----- 3. Current weight ----- */
  if (step === 3) {
    const [whole, rest] = splitW(kg, unit);
    const [min, max] = unit === 'kg' ? [30, 250] : [66, 551];
    return (
      <FlowScreen
        step={3} total={TOTAL} onBack={prev} dir={dir}
        title="What do you weigh today?" subtitle="Step on the scale before breakfast if you can. This becomes your first entry."
        footer={<Button block onClick={saveWeight}>Save and continue</Button>}
      >
        <div className="stack center gap-20">
          <Segmented label="Weight unit" value={unit} onChange={setUnit} options={[{ value: 'kg', label: 'kg' }, { value: 'lb', label: 'lb' }]} />
          <ValueEntry
            mode={mode} onModeChange={setMode} value={Number(toUnit(kg, unit).toFixed(1))} onChange={(v) => setKg(fromUnit(v, unit))}
            min={min} max={max} step={unit === 'kg' ? 0.1 : 0.2} major={5} unit={unit} rulerLabel="Weight" inputLabel="Weight"
            hero={<WeightValue whole={whole} rest={rest} />}
          />
          <Notice>You can edit this entry later in History.</Notice>
        </div>
      </FlowScreen>
    );
  }

  /* ----- 4. Goal type ----- */
  if (step === 4) {
    return (
      <FlowScreen
        step={4} total={TOTAL} onBack={prev} dir={dir}
        title="What’s your goal?" subtitle="Pick what fits now. You can change it anytime."
        footer={<Button block onClick={() => { setSkippedGoal(false); setGoalKg(null); next(); }}>Continue</Button>}
      >
        <div className="stack gap-12" role="radiogroup" aria-label="Goal">
          {GOAL_TYPES.map((g) => <OptionCard key={g.value} title={g.title} subtitle={g.subtitle} selected={goalType === g.value} onClick={() => setGoalType(g.value)} />)}
        </div>
      </FlowScreen>
    );
  }

  /* ----- 5. Goal weight ----- */
  if (step === 5) {
    return (
      <FlowScreen
        step={5} total={TOTAL} onBack={prev} dir={dir}
        title={goalType === 'maintain' ? 'What weight do you want to keep?' : 'What’s your goal weight?'}
        subtitle={`You’re ${fmtW(kg, unit)} today. Pick a goal that feels sustainable. You can change it anytime.`}
        footer={(
          <>
            <Button block onClick={() => { setGoalKg(target); setSkippedGoal(false); next(); }}>Continue</Button>
            <Button kind="ghost" block className="btn--accent-text" onClick={() => { setSkippedGoal(true); to(7); }}>Skip for now</Button>
          </>
        )}
      >
        <GoalWeightInput valueKg={target} onChange={setGoalKg} unit={unit} heightCm={heightCm} presets={presets} />
      </FlowScreen>
    );
  }

  /* ----- 6. Pace ----- */
  if (step === 6) {
    return (
      <FlowScreen
        step={6} total={TOTAL} onBack={prev} dir={dir}
        title="How fast do you want to go?" subtitle="Slower is easier to keep up. We use your trend, not single days."
        footer={(
          <>
            <Button block onClick={next}>Continue</Button>
            <Button kind="ghost" block className="btn--accent-text" onClick={() => { setPace('steady'); next(); }}>Skip for now</Button>
          </>
        )}
      >
        <PacePicker currentKg={kg} targetKg={target} pace={pace} onChange={setPace} unit={unit} />
      </FlowScreen>
    );
  }

  /* ----- 7. Reminder ----- */
  if (step === 7) {
    const custom = !TIMES.includes(time);
    return (
      <FlowScreen
        step={7} total={TOTAL} onBack={prev} dir={dir}
        title="When do you usually weigh in?" subtitle="A quiet daily reminder keeps a steady rhythm. The same time each day gives the cleanest trend."
        footer={(
          <>
            <Button block onClick={() => turnOnReminder(reminder)}>{reminder ? 'Turn on reminder' : 'Continue'}</Button>
            <Button kind="ghost" block className="btn--accent-text" onClick={() => turnOnReminder(false)}>Not now</Button>
          </>
        )}
      >
        <div className="stack gap-20">
          <div className="chips" role="radiogroup" aria-label="Reminder time">
            {TIMES.map((t) => <Chip key={t} selected={t === time} onClick={() => setTime(t)}>{t}</Chip>)}
            <label className={`chip ${custom ? 'is-selected' : ''}`}>
              {custom ? time : 'Other time'}
              <input ref={timeInput} type="time" className="date-overlay" value={time} onChange={(e) => e.target.value && setTime(e.target.value)} aria-label="Other time" />
            </label>
          </div>
          <div className="settings-group settings-group--flush">
            <SettingsRow
              icon={<IconBell size={20} stroke={1.75} />} title={`Daily reminder at ${time}`} subtitle="Only if you haven’t logged yet"
              trailing="toggle" checked={reminder} onToggle={setReminder}
            />
          </div>
          {reminder && <Notice>Your browser will ask to allow notifications from takar.app.</Notice>}
        </div>
      </FlowScreen>
    );
  }

  /* ----- 8. All set ----- */
  const goalSet = !skippedGoal && goalType !== 'track';
  return (
    <main className="screen flow flow--done">
      <div className="flow__content flow__content--forward all-set">
        <Icon3D name="success" size="xl" className="pop-in" />
        <h1 className="t-title stagger" style={{ '--i': 1 } as React.CSSProperties}>You’re all set, {name.trim() || p.name}</h1>
        <p className="t-body c-secondary stagger" style={{ '--i': 2 } as React.CSSProperties}>Weigh in tomorrow morning. Your trend line appears after 3 entries.</p>
        <div className="list all-set__rows">
          <div className="stagger" style={{ '--i': 3 } as React.CSSProperties}>
            <ListRow leading={<Icon3D name="scale" size="l" />} title="First entry" subtitle={`Today, ${firstTime.current}`} value={fmtW(kg, unit)} />
          </div>
          <div className="stagger" style={{ '--i': 4 } as React.CSSProperties}>
            {goalSet ? (
              <ListRow
                leading={<Icon3D name="target" size="l" />} title="Goal"
                subtitle={hasPace ? `${PACE_LABEL[pace]}, ${toUnit(PACE_KG[pace], unit).toFixed(pace === 'gentle' && unit === 'kg' ? 2 : 1)} ${unit} a week` : 'Hold steady'}
                value={fmtW(target, unit)} valueSub={hasPace ? fmtMonthYearShort(etaFor(kg, target, pace)) : undefined}
              />
            ) : <ListRow leading={<Icon3D name="target" size="l" />} title="Goal" subtitle={goalType === 'track' ? 'Just tracking for now' : 'Set one anytime from Today'} value="None" />}
          </div>
          <div className="stagger" style={{ '--i': 5 } as React.CSSProperties}>
            <ListRow leading={<Icon3D name="bell" size="l" />} title="Reminder" subtitle={reminderSaved ? 'Every day' : 'Off for now'} value={reminderSaved ? time : 'Off'} />
          </div>
        </div>
      </div>
      <div className="footer-actions">
        <Button block onClick={finish}>Go to Today</Button>
      </div>
    </main>
  );
}
