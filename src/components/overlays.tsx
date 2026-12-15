import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconAlertCircle, IconAlertTriangle, IconCircleCheck, IconInfoCircle, IconX } from '@tabler/icons-react';
import { Button, Icon3D, IconButton, type Icon3DName } from './ui';
import { prefersReducedMotion } from '../lib/motion';

/* =======================================================================
   Sheet: bottom sheet on mobile, centred modal on wide screens.
   Enter 480ms on the iOS drawer curve, exit 300ms (exit is always faster).
   Drag down anywhere to dismiss: a quick flick is enough (velocity), no
   need to cross a distance threshold. Dragging up meets friction, not a wall.
   ======================================================================= */

const EXIT_MS = 300;
const VELOCITY_DISMISS = 0.11; // px per ms, measured over the whole drag

let openSheets = 0;

interface SheetProps {
  open: boolean;
  /** Return false to veto (for example to ask "Discard?" first). */
  onRequestClose: () => boolean | void;
  label: string;
  children: ReactNode;
  variant?: 'sheet' | 'dialog' | 'panel';
  className?: string;
}

export function Sheet({ open, onRequestClose, label, children, variant = 'sheet', className = '' }: SheetProps) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);
  const requestClose = useRef(onRequestClose);
  requestClose.current = onRequestClose;

  // Mount, then flip to the open state on the next frame so the transition runs.
  useLayoutEffect(() => {
    if (open) {
      restoreFocus.current = document.activeElement as HTMLElement;
      setMounted(true);
      const r = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(r);
    }
    setShown(false);
    const t = window.setTimeout(() => setMounted(false), EXIT_MS);
    return () => window.clearTimeout(t);
  }, [open]);

  // Body scroll lock and focus handling.
  useEffect(() => {
    if (!mounted) return;
    openSheets += 1;
    document.body.classList.add('is-locked');
    return () => {
      openSheets -= 1;
      if (openSheets === 0) document.body.classList.remove('is-locked');
      restoreFocus.current?.focus?.({ preventScroll: true });
    };
  }, [mounted]);

  useEffect(() => {
    // Focus the field marked data-autofocus (search), else the dialog itself.
    if (shown) (panel.current?.querySelector<HTMLElement>('[data-autofocus]') ?? panel.current)?.focus({ preventScroll: true });
  }, [shown]);

  const close = useCallback(() => requestClose.current() !== false, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    if (e.key === 'Tab' && panel.current) {
      const f = panel.current.querySelectorAll<HTMLElement>('button:not([disabled]), input, textarea, [tabindex="0"], a[href]');
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };

  /* ----- Drag to dismiss ----- */
  const drag = useRef<{ y: number; x: number; t: number; dy: number; active: boolean; id: number } | null>(null);

  const onPointerDown = (e: React.PointerEvent) => {
    if (drag.current || e.button !== 0) return; // ignore extra fingers once a drag has begun
    if (e.pointerType === 'mouse' || variant === 'panel') return; // drag to dismiss is a touch gesture; a mouse closes with the scrim or Esc
    const target = e.target as HTMLElement;
    if (target.closest('input, textarea, select, [data-no-drag]')) return;
    const scroller = target.closest<HTMLElement>('[data-sheet-scroll]');
    if (scroller && scroller.scrollTop > 0) return;
    drag.current = { y: e.clientY, x: e.clientX, t: performance.now(), dy: 0, active: false, id: e.pointerId };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id || !panel.current) return;
    const dy = e.clientY - d.y, dx = e.clientX - d.x;
    if (!d.active) {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) { drag.current = null; return; }
      if (Math.abs(dy) < 6) return;
      d.active = true; d.t = performance.now(); d.y = e.clientY;
      panel.current.setPointerCapture(e.pointerId);
      panel.current.style.transition = 'none';
      if (scrim.current) scrim.current.style.transition = 'none';
      return;
    }
    // Friction above the resting point: the more you pull, the less it moves.
    const offset = dy >= 0 ? dy : -Math.sqrt(-dy) * 3;
    d.dy = dy;
    panel.current.style.transform = `translate3d(0, ${offset}px, 0)`;
    if (scrim.current) scrim.current.style.opacity = String(Math.max(0, 1 - Math.max(0, dy) / panel.current.offsetHeight));
  };

  const endDrag = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.active || !panel.current) return;
    const el = panel.current;
    const elapsed = Math.max(1, performance.now() - d.t);
    const velocity = d.dy / elapsed;
    const dismiss = d.dy > 12 && (d.dy > el.offsetHeight * 0.3 || velocity > VELOCITY_DISMISS);
    try { el.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    const ok = dismiss && close();
    el.style.transition = `transform ${ok ? EXIT_MS : 400}ms var(--ease-drawer)`;
    el.style.transform = ok ? 'translate3d(0, 100%, 0)' : '';
    if (scrim.current) { scrim.current.style.transition = ''; scrim.current.style.opacity = ok ? '0' : ''; }
    const clean = () => { if (!ok) { el.style.transition = ''; el.style.transform = ''; } el.removeEventListener('transitionend', clean); };
    el.addEventListener('transitionend', clean);
  };

  if (!mounted) return null;
  return createPortal(
    <div className={`overlay overlay--${variant}`} data-state={shown ? 'open' : 'closed'}>
      <div ref={scrim} className="scrim" onClick={close} aria-hidden />
      <div
        ref={panel} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}
        className={`sheet sheet--${variant} ${className}`} onKeyDown={onKeyDown}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}
      >
        <span className="sheet__handle" aria-hidden />
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** Sheet header. "centered": close left, centred title, optional action right. "left": title left, close right. */
export function SheetHeader({ title, subtitle, onClose, action, layout = 'left' }: {
  title: string; subtitle?: string; onClose: () => void; action?: ReactNode; layout?: 'left' | 'centered';
}) {
  const closeBtn = <IconButton label="Close" onClick={onClose}><IconX size={20} stroke={1.75} /></IconButton>;
  if (layout === 'centered') {
    return (
      <div className="sheet-header sheet-header--centered">
        {closeBtn}
        <div className="sheet-header__text">
          <p className="t-body-strong">{title}</p>
          {subtitle && <p className="t-caption c-secondary">{subtitle}</p>}
        </div>
        {action ?? <span className="icon-btn-spacer" />}
      </div>
    );
  }
  return (
    <div className="sheet-header">
      <div className="sheet-header__text">
        <p className="t-heading">{title}</p>
        {subtitle && <p className="t-label c-secondary">{subtitle}</p>}
      </div>
      {closeBtn}
    </div>
  );
}

/* =======================================================================
   Dialog: confirmation sheet (mobile) / centred modal (desktop).
   ======================================================================= */

export function Dialog({ open, onClose, icon, title, message, confirmLabel, cancelLabel = 'Cancel', onConfirm, onCancel, tone = 'primary' }: {
  open: boolean; onClose: () => void; icon: Icon3DName; title: string; message: ReactNode;
  confirmLabel: string; cancelLabel?: string; onConfirm: () => void; onCancel?: () => void; tone?: 'primary' | 'destructive';
}) {
  return (
    <Sheet open={open} onRequestClose={onClose} label={title} variant="dialog">
      <div className="dialog">
        <Icon3D name={icon} size="l" className="dialog__icon" />
        <div className="dialog__text">
          <p className="t-heading">{title}</p>
          <p className="t-body c-secondary">{message}</p>
        </div>
        <div className="dialog__buttons">
          <Button block kind={tone === 'destructive' ? 'destructive' : 'primary'} onClick={onConfirm}>{confirmLabel}</Button>
          <Button block kind="secondary" onClick={onCancel ?? onClose}>{cancelLabel}</Button>
        </div>
      </div>
    </Sheet>
  );
}

/* =======================================================================
   Toasts: feedback after an action. Never a modal.
   Pill, centred, 12px above the floating tab bar. Swipe down to dismiss.
   Timers pause while the tab is hidden or while a finger rests on a toast.
   ======================================================================= */

type ToastType = 'success' | 'error' | 'warning' | 'info';
interface ToastItem { id: number; type: ToastType; message: string; action?: { label: string; onClick: () => void }; duration: number; removing?: boolean }

let toasts: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function toast(message: string, opts: { type?: ToastType; action?: ToastItem['action']; duration?: number } = {}) {
  const item: ToastItem = { id: nextId++, type: opts.type ?? 'success', message, action: opts.action, duration: opts.duration ?? (opts.action ? 6000 : 4000) };
  toasts = [item, ...toasts.filter((t) => !t.removing)].slice(0, 4);
  emit();
  return item.id;
}

export function dismissToast(id: number) {
  toasts = toasts.map((t) => (t.id === id ? { ...t, removing: true } : t));
  emit();
  window.setTimeout(() => { toasts = toasts.filter((t) => t.id !== id); emit(); }, 260);
}

const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

/* Where toasts sit. Screens with the tab bar use the default; others can raise it. */
let anchor: number | null = null;
const anchorListeners = new Set<() => void>();
export function useToastAnchor(px: number | null) {
  useEffect(() => {
    anchor = px; anchorListeners.forEach((l) => l());
    return () => { anchor = null; anchorListeners.forEach((l) => l()); };
  }, [px]);
}
const subscribeAnchor = (l: () => void) => { anchorListeners.add(l); return () => anchorListeners.delete(l); };

const ICONS: Record<ToastType, ReactNode> = {
  success: <IconCircleCheck size={20} stroke={2} className="toast__icon toast__icon--success" />,
  error: <IconAlertCircle size={20} stroke={2} className="toast__icon toast__icon--error" />,
  warning: <IconAlertTriangle size={20} stroke={2} className="toast__icon toast__icon--warning" />,
  info: <IconInfoCircle size={20} stroke={2} className="toast__icon toast__icon--info" />,
};

export function Toaster({ hasNav }: { hasNav: boolean }) {
  const list = useSyncExternalStore(subscribe, () => toasts);
  const customAnchor = useSyncExternalStore(subscribeAnchor, () => anchor);
  const bottom = customAnchor != null
    ? `calc(${customAnchor}px + env(safe-area-inset-bottom, 0px))`
    : hasNav ? 'calc(var(--tabbar-bottom) + var(--tabbar-h) + 12px)' : 'calc(16px + env(safe-area-inset-bottom, 0px))';
  return (
    <section className="toaster" style={{ bottom }} aria-live="polite" aria-label="Notifications">
      {list.map((t, i) => <Toast key={t.id} item={t} index={list.slice(0, i).filter((x) => !x.removing).length} />)}
    </section>
  );
}

function Toast({ item, index }: { item: ToastItem; index: number }) {
  const [mounted, setMounted] = useState(false);
  const el = useRef<HTMLDivElement>(null);
  const remaining = useRef(item.duration);
  const paused = useRef(false);

  useEffect(() => { const r = requestAnimationFrame(() => setMounted(true)); return () => cancelAnimationFrame(r); }, []);

  // Timer that pauses when the page is hidden or the toast is being touched.
  useEffect(() => {
    if (item.removing) return;
    let last = performance.now();
    const iv = window.setInterval(() => {
      const now = performance.now();
      if (!paused.current && !document.hidden && index === 0) remaining.current -= now - last;
      last = now;
      if (remaining.current <= 0) dismissToast(item.id);
    }, 100);
    return () => window.clearInterval(iv);
  }, [item.id, item.removing, index]);

  const drag = useRef<{ y: number; t: number; dy: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    paused.current = true;
    drag.current = { y: e.clientY, t: performance.now(), dy: 0 };
    el.current?.setPointerCapture(e.pointerId);
    if (el.current) el.current.style.transition = 'none';
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current || !el.current) return;
    const dy = e.clientY - drag.current.y;
    drag.current.dy = dy;
    el.current.style.transform = `translate3d(0, ${dy > 0 ? dy : -Math.sqrt(-dy)}px, 0)`;
  };
  const onUp = () => {
    paused.current = false;
    const d = drag.current; drag.current = null;
    if (!d || !el.current) return;
    el.current.style.transition = '';
    const v = d.dy / Math.max(1, performance.now() - d.t);
    if (d.dy > 40 || (d.dy > 8 && v > 0.11)) {
      el.current.style.transform = 'translate3d(0, 120%, 0)';
      el.current.style.opacity = '0';
      dismissToast(item.id);
    } else {
      el.current.style.transform = '';
    }
  };

  const style = {
    '--i': index,
    zIndex: 10 - index,
  } as React.CSSProperties;

  return (
    <div
      ref={el} role="status" className="toast" data-mounted={mounted} data-removing={item.removing ? '' : undefined}
      data-front={index === 0} data-hidden={index > 2} style={style}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
    >
      {ICONS[item.type]}
      <p className="t-label toast__msg">{item.message}</p>
      {item.action && (
        <button type="button" className="link t-label toast__action" onClick={() => { item.action!.onClick(); dismissToast(item.id); }}>
          {item.action.label}
        </button>
      )}
    </div>
  );
}

export const reducedMotion = prefersReducedMotion;
