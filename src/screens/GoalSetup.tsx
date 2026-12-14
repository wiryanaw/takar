import { useMemo, useState } from 'react';
import { useStore, trendSeries, sortEntries, round1, PACE_KG, type GoalType, type Pace } from '../lib/store';
import { useRouter } from '../lib/router';
import { fmtLong } from '../lib/date';
import { fmtW, toUnit } from '../lib/format';
import { Button } from '../components/ui';
import { Dialog, toast } from '../components/overlays';
import { FlowScreen, GoalWeightInput, PacePicker, etaFor, goalPresets } from './flow';

/* The goal draft survives the push from step 1 to step 2 (and back). */
let draft: { kg: number; pace: Pace } | null = null;

export function GoalSetup({ step }: { step: 1 | 2 }) {
  const { state, set } = useStore();
  const { go, back } = useRouter();
  const unit = state.settings.unit;
  const series = useMemo(() => trendSeries(state.entries), [state.entries]);
  const latest = sortEntries(state.entries).at(-1);
  const currentKg = latest?.kg ?? state.profile.startKg;
  const trendKg = series.at(-1)?.trend ?? currentKg;

  const initial = draft ?? { kg: state.goal && state.goal.type !== 'track' ? state.goal.targetKg : Math.round(currentKg * 0.94), pace: state.goal?.pace ?? 'steady' };
  const [kg, setKg] = useState(initial.kg);
  const [pace, setPace] = useState<Pace>(initial.pace);
  const [confirm, setConfirm] = useState(false);
  draft = { kg: round1(kg), pace };

  const type: GoalType = Math.abs(kg - trendKg) < 0.5 ? 'maintain' : kg < trendKg ? 'lose' : 'gain';
  const presets = useMemo(() => {
    const list = goalPresets(currentKg, type === 'gain' ? 'gain' : 'lose');
    if (state.goal && state.goal.type !== 'track' && !list.includes(state.goal.targetKg)) list.splice(1, 1, state.goal.targetKg);
    return list.sort((a, b) => b - a);
  }, [currentKg]); // eslint-disable-line react-hooks/exhaustive-deps

  const eta = etaFor(trendKg, kg, pace);
  const history = series.map((p) => p.trend);

  if (step === 1) {
    return (
      <FlowScreen
        step={1} total={2} onBack={() => { draft = null; back('/today'); }}
        title="What’s your goal weight?"
        subtitle={`You’re ${fmtW(currentKg, unit)} today. Pick a goal that feels sustainable. You can change it anytime.`}
        footer={<Button block onClick={() => (type === 'maintain' ? setConfirm(true) : go('/goal/pace'))}>Continue</Button>}
      >
        <GoalWeightInput valueKg={kg} onChange={setKg} unit={unit} heightCm={state.profile.heightCm} presets={presets} stepper />
        {saveDialog()}
      </FlowScreen>
    );
  }

  function saveDialog() {
    const msg = type === 'maintain'
      ? `Hold around ${fmtW(kg, unit)}. Takar will show how close your trend stays.`
      : `${fmtW(kg, unit)} around ${fmtLong(eta)}, ${type === 'lose' ? 'losing' : 'gaining'} about ${toUnit(PACE_KG[pace], unit).toFixed(pace === 'gentle' && unit === 'kg' ? 2 : 1)} ${unit} a week. Your projections will update.`;
    return (
      <Dialog
        open={confirm} onClose={() => setConfirm(false)} icon="info" title="Save your new goal?" message={msg}
        confirmLabel="Save goal"
        onConfirm={() => {
          set((s) => ({ ...s, goal: { type, targetKg: round1(kg), pace } }));
          setConfirm(false);
          draft = null;
          go('/today', { dir: 'back', replace: true });
          toast(type === 'maintain' ? 'Goal saved.' : `Goal saved. On pace for ${fmtLong(eta)}.`);
        }}
      />
    );
  }

  return (
    <FlowScreen
      step={2} total={2} onBack={() => back('/goal')}
      title="How fast do you want to go?"
      subtitle="Slower is easier to keep up. We’ll use your trend, not single days."
      footer={<Button block onClick={() => setConfirm(true)}>Save goal</Button>}
    >
      <PacePicker
        currentKg={trendKg} targetKg={kg} pace={pace} onChange={setPace} unit={unit}
        history={history} startDate={series[0]?.date} startKg={sortEntries(state.entries)[0]?.kg}
      />
      {saveDialog()}
    </FlowScreen>
  );
}
