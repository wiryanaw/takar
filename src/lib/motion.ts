import { useEffect, useRef, useState } from 'react';

export const prefersReducedMotion = () =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function useReducedMotion() {
  const [r, setR] = useState(prefersReducedMotion);
  useEffect(() => {
    const m = matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setR(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return r;
}

/** Strong ease-in-out (0.77, 0, 0.175, 1) evaluated in JS for tweened SVG paths. */
export function easeInOut(t: number) {
  // Cubic bezier solve via Newton iterations.
  const x1 = 0.77, y1 = 0, x2 = 0.175, y2 = 1;
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  let u = t;
  for (let i = 0; i < 6; i++) {
    const x = ((ax * u + bx) * u + cx) * u - t;
    const d = (3 * ax * u + 2 * bx) * u + cx;
    if (Math.abs(d) < 1e-6) break;
    u -= x / d;
  }
  return ((ay * u + by) * u + cy) * u;
}

/**
 * Tweens an array of numbers toward a target (used to morph chart lines between ranges).
 * Interruptible: a new target starts from wherever the line currently is.
 */
export function useTweenedArray(target: number[], duration = 320) {
  const [value, setValue] = useState(target);
  const current = useRef(target);
  const raf = useRef(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    cancelAnimationFrame(raf.current);
    const from = current.current;
    if (reduced || from.length !== target.length) {
      current.current = target; setValue(target); return;
    }
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const k = easeInOut(t);
      const next = target.map((v, i) => from[i] + (v - from[i]) * k);
      current.current = next; setValue(next);
      if (t < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [target, duration, reduced]);
  return value;
}

/** Light haptic tick where supported (Android). Silent elsewhere. */
export function tick(ms = 4) {
  try { navigator.vibrate?.(ms); } catch { /* not allowed */ }
}
