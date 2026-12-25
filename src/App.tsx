import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActionsCtx, type Actions } from './lib/actions';
import { RouterProvider, useRouter } from './lib/router';
import { StoreProvider, useStore } from './lib/store';
import { CloudSync, isSigningIn } from './lib/cloud';
import { readTrackSwitch, trackVisit } from './lib/analytics';
import { TabBar } from './components/TabBar';
import { DesktopBrand, Dock, RouteModal } from './components/desktop';
import { Logo } from './components/ui';
import { isOverlayRoute, useDesktop } from './lib/desktop';
import { Toaster, toast } from './components/overlays';
import { LogWeightSheet, MeasurementsSheet } from './screens/sheets';
import { TODAY } from './lib/date';
import { Welcome } from './screens/Welcome';
import { Landing } from './screens/Landing';

import { Onboarding } from './screens/Onboarding';
import { Today } from './screens/Today';
import { Trends } from './screens/Trends';
import { History } from './screens/History';
import { Bmi } from './screens/Bmi';
import { EntryDetail } from './screens/EntryDetail';
import { Search } from './screens/Search';
import { Recap } from './screens/Recap';
import { GoalSetup } from './screens/GoalSetup';
import { Profile, EditProfile, SmartScale } from './screens/Profile';
import { PrivacyPolicy, HelpFAQ } from './screens/Docs';

/** Installed to the home screen: skip the marketing page and go straight to sign in. */
const standalone = typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

function Shell() {
  const { state } = useStore();
  const { path, back } = useRouter();
  const desktop = useDesktop();
  const [log, setLog] = useState<{ open: boolean; date: string }>({ open: false, date: TODAY });
  const [measure, setMeasure] = useState(false);
  // Desktop: the page a modal route opens over (Search over Today, an entry over History).
  const lastPage = useRef(path.startsWith('/entry/') ? '/history' : '/today');

  // A visit is a page load that opens on the landing page. Coming back from Google passes through
  // it for a moment and signing out ends on it, so neither counts.
  const [arrived] = useState(() => state.session === 'signedOut' && !standalone && !isSigningIn());
  useEffect(() => {
    const changed = readTrackSwitch();
    if (changed) toast(changed === 'off' ? 'Visits from this browser won’t be counted.' : 'Visits from this browser are counted again.');
    if (arrived) trackVisit();
  }, [arrived]);

  const actions = useMemo<Actions>(() => ({
    logWeight: (date = TODAY) => setLog({ open: true, date }),
    addMeasurements: () => setMeasure(true),
  }), []);

  const signedIn = state.session !== 'signedOut' && state.session !== 'onboarding' && state.onboarded;

  const resolve = (p: string): { screen: ReactNode; tabs: boolean } => {
    const [, a, b] = p.split('/');
    switch (a) {
      case 'trends': return { screen: <Trends />, tabs: true };
      case 'history':
        if (b === 'bmi') return { screen: <Bmi />, tabs: false };
        return { screen: <History tab={b === 'body' ? 'body' : 'entries'} />, tabs: true };
      case 'profile':
        if (b === 'edit') return { screen: <EditProfile />, tabs: false };
        if (b === 'scale') return { screen: <SmartScale />, tabs: false };
        if (b === 'privacy') return { screen: <PrivacyPolicy />, tabs: false };
        if (b === 'help') return { screen: <HelpFAQ />, tabs: false };
        return { screen: <Profile />, tabs: true };
      case 'entry': return { screen: <EntryDetail id={b} />, tabs: false };
      case 'search': return { screen: <Search />, tabs: false };
      case 'recap': return { screen: <Recap />, tabs: false };
      case 'goal': return { screen: <GoalSetup step={b === 'pace' ? 2 : 1} />, tabs: false };
      default: return { screen: <Today />, tabs: true };
    }
  };

  let screen: ReactNode;
  let tabs = false;
  let modal: ReactNode = null;
  let page = path;
  const landing = state.session === 'signedOut' && !standalone;
  if (landing) screen = <Landing />;
  else if (state.session === 'signedOut') screen = <Welcome />;
  else if (state.session === 'onboarding' || !state.onboarded) screen = <Onboarding />;
  else if (desktop && isOverlayRoute(path)) {
    page = lastPage.current;
    screen = resolve(page).screen;
    modal = resolve(path).screen;
  } else {
    if (desktop) lastPage.current = path;
    ({ screen, tabs } = resolve(path));
  }

  const modalLabel = path.startsWith('/entry/') ? 'Entry' : path === '/search' ? 'Search' : path.startsWith('/goal') ? 'Set your goal' : path === '/profile/edit' ? 'Edit profile' : 'Smart scale';

  return (
    <ActionsCtx.Provider value={actions}>
      <div className={`app ${landing ? 'app--landing' : ''} ${desktop && signedIn ? 'app--desktop' : ''} ${desktop && state.session === 'signedOut' ? 'app--wide' : ''} ${desktop && !signedIn && state.session !== 'signedOut' ? 'app--onboard' : ''}`}>
        {desktop && signedIn && <DesktopBrand />}
        {desktop && !signedIn && state.session !== 'signedOut' && <header className="dk-onboard-logo"><Logo height={36} /></header>}
        {screen}
      </div>
      {desktop ? signedIn && <Dock path={page} /> : tabs && <TabBar />}
      {modal && (
        <RouteModal key={path} panel={path.startsWith('/entry/')} className={path === '/search' ? 'search-modal' : ''} label={modalLabel} onClose={() => back(lastPage.current)}>{modal}</RouteModal>
      )}
      <Toaster hasNav={desktop ? !!signedIn : tabs} />
      <LogWeightSheet open={log.open} date={log.date} onClose={() => setLog((l) => ({ ...l, open: false }))} />
      <MeasurementsSheet open={measure} onClose={() => setMeasure(false)} />
    </ActionsCtx.Provider>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <CloudSync />
      <RouterProvider>
        <Shell />
      </RouterProvider>
    </StoreProvider>
  );
}
