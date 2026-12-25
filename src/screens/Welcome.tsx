import { useMemo, useState } from 'react';
import { useStore, demoState, sortEntries, trendSeries, trendAt } from '../lib/store';
import { useRouter } from '../lib/router';
import { TODAY, addDays, isoWeek } from '../lib/date';
import { fmtChange, fmtW, splitW, toUnit } from '../lib/format';
import { Button, Icon3D, Logo, WeightValue } from '../components/ui';
import { TrendPill } from '../components/cards';
import { TrendChart } from '../components/charts';
import { toast } from '../components/overlays';
import { sliceRange } from './Today';
import { cloudEnabled } from '../lib/supabase';
import { signInWithGoogle } from '../lib/cloud';
import { trackStep } from '../lib/analytics';

/* The welcome hero always shows the demo story, so a new person sees what Takar looks like with data. */
function HeroStack() {
  const demo = useMemo(() => demoState(), []);
  const series = useMemo(() => trendSeries(demo.entries), [demo]);
  const latest = sortEntries(demo.entries).at(-1)!;
  const now = series.at(-1)!.trend;
  const delta = now - (trendAt(series, addDays(TODAY, -7)) ?? now);
  const [whole, rest] = splitW(latest.kg, 'kg');
  const goal = demo.goal!;
  return (
    <div className="welcome-stack" aria-hidden>
      <div className="welcome-card welcome-card--recap stagger" style={{ '--i': 2 } as React.CSSProperties}>
        <Icon3D name="weekly" size="m" />
        <span className="t-label">Week {isoWeek(addDays(TODAY, -6))} recap is ready</span>
      </div>
      <div className="welcome-card welcome-card--goal stagger" style={{ '--i': 1 } as React.CSSProperties}>
        <div>
          <p className="t-caption">Your goal · {fmtW(goal.targetKg)}</p>
          <p className="t-body-strong">{toUnit(Math.abs(now - goal.targetKg), 'kg').toFixed(1)} kg to go</p>
        </div>
        <Icon3D name="target" size="m" />
      </div>
      <div className="welcome-card welcome-card--main stagger" style={{ '--i': 0 } as React.CSSProperties}>
        <p className="t-caption c-secondary">Today, {latest.time} · {latest.tag}</p>
        <WeightValue whole={whole} rest={rest} size="l" />
        <TrendChart points={sliceRange(series, '1M')} unit="kg" height={72} label="Demo trend" />
        <TrendPill delta={delta}>Trend {fmtChange(delta, 'kg')} kg this week</TrendPill>
      </div>
    </div>
  );
}

/** Google sign in, shared by Welcome and the landing page, which names its button so taps can be counted. */
export function useGoogleSignIn(button?: 'Get started' | 'Hero' | 'Bottom') {
  const { state, set } = useStore();
  const { go } = useRouter();
  const [connecting, setConnecting] = useState(false);

  const signIn = () => {
    if (connecting) return;
    setConnecting(true);
    if (button) trackStep('Sign-in tap', { button });
    if (cloudEnabled) {
      // Real sign in: the page goes to Google and comes back; CloudSync loads the account.
      signInWithGoogle().catch(() => {
        setConnecting(false);
        toast('Couldn’t sign in with Google.', { type: 'error', action: { label: 'Try again', onClick: signIn } });
      });
      return;
    }
    const fail = new URLSearchParams(location.search).has('fail') || !navigator.onLine;
    window.setTimeout(() => {
      setConnecting(false);
      if (fail) {
        toast('Couldn’t sign in with Google.', { type: 'error', action: { label: 'Try again', onClick: signIn } });
        return;
      }
      const returning = state.onboarded && state.entries.length > 0;
      if (returning) {
        set((s) => ({ ...s, session: 'signedIn' }));
        go('/today', { replace: true, dir: 'none' });
        toast(`Welcome back, ${state.profile.name}`);
      } else {
        set((s) => ({ ...s, session: 'onboarding' }));
        toast(`Signed in as ${state.profile.email}`);
      }
    }, 1400);
  };
  return { signIn, connecting };
}

export function Welcome() {
  const { signIn, connecting } = useGoogleSignIn();

  return (
    <main className="screen welcome">
      <header className="welcome__logo"><Logo height={40} /></header>
      <div className="welcome__signin">
      <HeroStack />
      <section className="welcome__copy stagger" style={{ '--i': 3 } as React.CSSProperties}>
        <h1 className="t-title">See your real weight trend</h1>
        <p className="t-body c-secondary">Weigh in each morning. Takar smooths the daily ups and downs so you can see real progress.</p>
      </section>
      <div className="footer-actions welcome__footer">
        <Button
          kind="secondary" block loading={connecting} onClick={signIn}
          leading={<img src="/brand/google.svg" width={20} height={20} alt="" />}
          className="btn--google"
        >
          {connecting ? 'Connecting to Google' : 'Continue with Google'}
        </Button>
        <p className="t-caption c-tertiary center">By continuing you agree to the Terms and the Privacy Policy.</p>
      </div>
      </div>
    </main>
  );
}
