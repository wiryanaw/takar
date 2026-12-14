import { createContext, useSyncExternalStore } from 'react';

/* Desktop web: one app, two layouts. At 1024px and up the phone column opens
   into the wide layout from the Figma desktop frames (71:4004). */

export const DESKTOP_MQ = '(min-width: 1024px)';
const mql = typeof window !== 'undefined' ? window.matchMedia(DESKTOP_MQ) : null;

export const isDesktop = () => !!mql?.matches;

const subscribe = (cb: () => void) => {
  mql?.addEventListener('change', cb);
  return () => mql?.removeEventListener('change', cb);
};

export function useDesktop() {
  return useSyncExternalStore(subscribe, isDesktop, () => false);
}

/** Routes that are full screens on a phone but open over the page on desktop
    (a centred modal, or the side panel for an entry). */
export const isOverlayRoute = (p: string) =>
  p === '/search' || p === '/goal' || p.startsWith('/goal/') || p.startsWith('/entry/') || p === '/profile/edit' || p === '/profile/scale';

/** True inside a route shown as a desktop modal: back buttons become close buttons. */
export const InModalCtx = createContext(false);
