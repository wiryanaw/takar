import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { prefersReducedMotion } from './motion';
import { isDesktop, isOverlayRoute } from './desktop';

/* Hash router with a direction hint so screens can move like a native stack:
   push slides in from the right, back slides out to the right, tab switches do not move at all
   (they happen tens of times a day, so motion would only slow them down). */

export type Direction = 'push' | 'back' | 'tab' | 'none';

const TAB_ROOTS = ['/today', '/trends', '/history', '/profile'];
const isTab = (p: string) => TAB_ROOTS.some((t) => p === t || (t === '/history' && p.startsWith('/history')));

/* Today is home, so it lives at the bare address (takar.wiryanaw.com). Every other screen keeps its
   #/path, which GitHub Pages can reload without a server rewrite. */
const HOME = '/today';
const readPath = () => {
  const h = location.hash.replace(/^#/, '');
  return !h || h === '/' ? HOME : h;
};
const urlFor = (to: string) => (to === HOME ? `${location.pathname}${location.search}` : `#${to}`);
// Old links and bookmarks to #/today or #/ settle on the bare address.
if (typeof window !== 'undefined' && (location.hash === `#${HOME}` || location.hash === '#/')) {
  history.replaceState(null, '', urlFor(HOME));
}

interface RouterValue {
  path: string;
  go: (to: string, opts?: { replace?: boolean; dir?: Direction }) => void;
  back: (fallback?: string) => void;
}

const Ctx = createContext<RouterValue | null>(null);
const scrollMemory = new Map<string, number>();
let depth = 0;

function withTransition(dir: Direction, update: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void>; ready: Promise<void> } };
  // Desktop pages swap in place: the slide only makes sense on a phone stack.
  if (dir === 'none' || dir === 'tab' || isDesktop() || !doc.startViewTransition) { update(); return; }
  const root = document.documentElement;
  root.dataset.nav = prefersReducedMotion() ? 'fade' : dir;
  const t = doc.startViewTransition(() => flushSync(update));
  // A transition can be skipped (resize, rapid taps). The update still applies, so just ignore the rejection.
  t.ready.catch(() => {});
  t.finished.catch(() => {}).finally(() => { delete root.dataset.nav; });
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [path, setPath] = useState(readPath);

  useEffect(() => {
    const onPop = () => {
      const next = readPath();
      depth = Math.max(0, depth - 1);
      withTransition(isTab(next) && isTab(path) ? 'tab' : 'back', () => setPath(next));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [path]);

  // Restore scroll for the screen we land on; new screens start at the top.
  // On desktop a modal route opens over the page, so the page keeps its place.
  const prevPath = useRef(path);
  useEffect(() => {
    const was = prevPath.current;
    prevPath.current = path;
    if (isDesktop() && (isOverlayRoute(path) || isOverlayRoute(was))) return;
    window.scrollTo(0, scrollMemory.get(path) ?? 0);
  }, [path]);

  const go = useCallback<RouterValue['go']>((to, opts = {}) => {
    if (to === readPath()) return;
    scrollMemory.set(readPath(), window.scrollY);
    const dir: Direction = opts.dir ?? (isTab(to) && isTab(readPath()) ? 'tab' : 'push');
    if (dir === 'push' && !(isDesktop() && isOverlayRoute(to))) scrollMemory.delete(to);
    withTransition(dir, () => {
      if (opts.replace) history.replaceState(null, '', urlFor(to));
      else { history.pushState(null, '', urlFor(to)); depth += 1; }
      setPath(to);
    });
  }, []);

  const back = useCallback((fallback = '/today') => {
    if (depth > 0) history.back();
    else go(fallback, { replace: true, dir: 'back' });
  }, [go]);

  const value = useMemo(() => ({ path, go, back }), [path, go, back]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useRouter() {
  const r = useContext(Ctx);
  if (!r) throw new Error('RouterProvider missing');
  return r;
}
