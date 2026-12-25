/*
 * Visitor counting with Umami (cookieless). It answers one question: does the landing page
 * turn visits into accounts? Four steps are sent and nothing else:
 *   visit, "Sign-in tap", "New account", "Setup finished".
 * The script is only loaded when one of them happens, so signed in people never load it,
 * and no name, email, account id or entry is ever part of what is sent.
 */

const WEBSITE_ID = '026d5e65-3da3-456e-adf5-8023a703cbe5';
const LIVE_HOST = 'takar.wiryanaw.com';
/** Umami's own switch: its script sends nothing while this is set in the browser. */
const OFF_KEY = 'umami.disabled';

type Payload = Record<string, unknown>;
type StepName = 'Sign-in tap' | 'New account' | 'Setup finished';
declare global {
  interface Window { umami?: { track: (build: (base: Payload) => Payload) => void } }
}

let loading: Promise<void> | null = null;
function load() {
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cloud.umami.is/script.js';
    s.async = true;
    s.dataset.websiteId = WEBSITE_ID;
    s.dataset.autoTrack = 'false'; // otherwise it would follow every screen of the app
    s.onload = () => resolve();
    s.onerror = reject;
    document.head.append(s);
  });
  return loading;
}

function send(extra: Payload) {
  if (location.hostname !== LIVE_HOST) {
    if (import.meta.env.DEV) console.info('[analytics] not sent outside the live site', extra);
    return;
  }
  // The address is always written out by hand: the real one can hold a Google sign in code.
  const go = () => window.umami?.track((base) => ({ ...base, url: '/', referrer: '', ...extra }));
  // Straight away when the script is ready, because a sign in tap leaves the page.
  if (window.umami) go();
  else load().then(go).catch(() => { /* blocked or offline: Takar works the same */ });
}

/**
 * ?notrack=1 stops counting this browser, ?notrack=0 starts again. For the owner's own devices.
 * Returns the new setting, or null when the address doesn't ask for a change.
 */
export function readTrackSwitch(): 'on' | 'off' | null {
  const url = new URL(location.href);
  const v = url.searchParams.get('notrack');
  if (v === null) return null;
  try { if (v === '0') localStorage.removeItem(OFF_KEY); else localStorage.setItem(OFF_KEY, '1'); } catch { /* storage blocked */ }
  url.searchParams.delete('notrack');
  history.replaceState(null, '', url);
  return v === '0' ? 'on' : 'off';
}

/** Where the visit came from, keeping only campaign tags from the address. */
function visitUrl() {
  const kept = new URLSearchParams([...new URLSearchParams(location.search)].filter(([k]) => k.startsWith('utm_') || k === 'ref'));
  return kept.size ? `/?${kept}` : '/';
}

let visited = false;
/** Counts one landing page visit per page load. */
export function trackVisit() {
  if (visited) return;
  visited = true;
  send({ url: visitUrl(), referrer: document.referrer });
}

export function trackStep(name: StepName, data?: Record<string, string>) {
  send(data ? { name, data } : { name });
}
