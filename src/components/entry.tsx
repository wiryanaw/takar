import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { IconKeyboard, IconRuler2 } from '@tabler/icons-react';
import { InputField, Segmented } from './ui';
import { tick } from '../lib/motion';
import { playTick } from '../lib/sound';

/* =======================================================================
   Ruler: scroll to pick a number. Follows the finger 1:1 (native scroll),
   settles on the nearest tick, glides with momentum when dragged by mouse,
   and works with arrow keys (no animation for keyboard input).
   ======================================================================= */

const GAP = 10; // px between ticks

interface RulerProps {
  value: number; onChange: (v: number) => void; min: number; max: number; step: number;
  major?: number; format?: (v: number) => string; label: string;
}

const roundTo = (v: number, step: number) => Math.round(v / step) * step;
const fix = (v: number, step: number) => Number(v.toFixed(step < 1 ? 1 : 0));

export function Ruler({ value, onChange, min, max, step, major = 5, format = (v) => v.toFixed(1), label }: RulerProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const emitted = useRef(value);
  const settleTimer = useRef(0);
  const pointerDown = useRef(false);
  const glide = useRef(0);
  const count = Math.round((max - min) / step);

  useLayoutEffect(() => {
    const el = scroller.current!;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const xFor = (v: number) => ((v - min) / step) * GAP;

  // Jump to the current value on mount / resize; glide to externally changed values.
  useLayoutEffect(() => {
    if (!width || !scroller.current) return;
    scroller.current.scrollLeft = xFor(value);
    emitted.current = value;
  }, [width]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!scroller.current || fix(value, step) === fix(emitted.current, step)) return;
    emitted.current = value;
    scroller.current.scrollTo({ left: xFor(value), behavior: 'smooth' });
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const settle = () => {
    const el = scroller.current;
    if (!el || pointerDown.current) return;
    const target = Math.round(el.scrollLeft / GAP) * GAP;
    if (Math.abs(target - el.scrollLeft) > 0.5) el.scrollTo({ left: target, behavior: 'smooth' });
  };

  const onScroll = () => {
    const el = scroller.current!;
    const v = fix(Math.min(max, Math.max(min, min + Math.round(el.scrollLeft / GAP) * step)), step);
    if (v !== fix(emitted.current, step)) {
      emitted.current = v;
      onChange(v);
      const isMajor = Math.round((v - min) / step) % major === 0;
      playTick(isMajor);
      if (isMajor) tick(3);
    }
    window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(settle, 110);
  };

  /* Mouse drag with momentum (touch uses native scrolling). */
  const last = useRef({ x: 0, t: 0, v: 0 });
  const onPointerDown = (e: React.PointerEvent) => {
    cancelAnimationFrame(glide.current);
    pointerDown.current = true;
    if (e.pointerType !== 'mouse') return;
    e.preventDefault();
    scroller.current!.setPointerCapture(e.pointerId);
    last.current = { x: e.clientX, t: performance.now(), v: 0 };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || !pointerDown.current) return;
    const now = performance.now();
    const dx = e.clientX - last.current.x;
    scroller.current!.scrollLeft -= dx;
    // Smoothed velocity so one jumpy event can't fling the ruler.
    const inst = dx / Math.max(8, now - last.current.t);
    last.current = { x: e.clientX, t: now, v: last.current.v * 0.4 + inst * 0.6 };
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointerDown.current = false;
    if (e.pointerType !== 'mouse') return;
    // No fling if the pointer rested before release; cap the speed otherwise.
    const rested = performance.now() - last.current.t > 80;
    let v = rested ? 0 : Math.max(-1.6, Math.min(1.6, last.current.v)) * 16; // px per frame
    const el = scroller.current!;
    const step = () => {
      if (Math.abs(v) < 0.4) { settle(); return; }
      el.scrollLeft -= v;
      v *= 0.93;
      glide.current = requestAnimationFrame(step);
    };
    glide.current = requestAnimationFrame(step);
  };

  const onWheel = (e: React.WheelEvent) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) scroller.current!.scrollLeft += e.deltaY;
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const big = e.shiftKey ? major : 1;
    let next: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = value + step * big;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = value - step * big;
    if (e.key === 'Home') next = min;
    if (e.key === 'End') next = max;
    if (next == null) return;
    e.preventDefault();
    next = fix(Math.min(max, Math.max(min, roundTo(next, step))), step);
    emitted.current = next;
    scroller.current!.scrollLeft = xFor(next); // keyboard: no animation
    onChange(next);
  };

  const labels: ReactNode[] = [];
  for (let i = 0; i <= count; i += major) {
    const v = min + i * step;
    labels.push(<span key={i} className="ruler__label t-caption" style={{ left: i * GAP }}>{format(v)}</span>);
  }

  return (
    <div className="ruler" data-no-drag>
      <div
        ref={scroller} className="ruler__scroll" onScroll={onScroll} onWheel={onWheel}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
        role="slider" tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
        aria-valuetext={format(value)} onKeyDown={onKeyDown}
      >
        <div className="ruler__track" style={{ width: count * GAP + width, paddingInline: width / 2 }}>
          <div className="ruler__ticks" style={{ width: count * GAP + 1, '--major': `${major * GAP}px` } as React.CSSProperties}>
            {labels}
          </div>
        </div>
      </div>
      <span className="ruler__needle" aria-hidden />
    </div>
  );
}

/* =======================================================================
   Value entry: every weight, height and goal input offers Slide and Type.
   ======================================================================= */

export type EntryMode = 'slide' | 'type';

export function EntryModeToggle({ mode, onChange }: { mode: EntryMode; onChange: (m: EntryMode) => void }) {
  return (
    <Segmented
      label="Entry mode" value={mode} onChange={onChange} className="seg--mode"
      options={[
        { value: 'slide', label: 'Slide', icon: <IconRuler2 size={16} stroke={2} /> },
        { value: 'type', label: 'Type', icon: <IconKeyboard size={16} stroke={2} /> },
      ]}
    />
  );
}

interface ValueEntryProps {
  mode: EntryMode; onModeChange: (m: EntryMode) => void;
  value: number; onChange: (v: number) => void;
  min: number; max: number; step: number; major?: number; unit: string;
  format?: (v: number) => string; hero?: ReactNode; inputLabel?: string; rulerLabel: string;
  /** Rendered between the hero and the mode toggle (e.g. a "Yesterday" line). */
}

export function ValueEntry({ mode, onModeChange, value, onChange, min, max, step, major, unit, format, hero, inputLabel, rulerLabel }: ValueEntryProps) {
  const decimals = step < 1 ? 1 : 0;
  const [text, setText] = useState(value.toFixed(decimals));
  const [error, setError] = useState<string>();
  const inputRef = useRef<HTMLInputElement>(null);

  // Keep the text in step when the value changes from elsewhere (presets, ruler).
  useEffect(() => {
    if (mode === 'slide') { setText(value.toFixed(decimals)); setError(undefined); }
  }, [value, mode, decimals]);

  useEffect(() => {
    if (mode === 'type') requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  }, [mode]);

  const onText = (t: string) => {
    const clean = t.replace(',', '.').replace(/[^\d.]/g, '');
    setText(clean);
    const n = parseFloat(clean);
    if (!clean || Number.isNaN(n)) { setError(undefined); return; }
    if (n < min || n > max) { setError(`Enter a number between ${min} and ${max} ${unit}`); return; }
    setError(undefined);
    onChange(Number(n.toFixed(decimals)));
  };

  return (
    <div className="value-entry">
      {mode === 'slide' && hero}
      <EntryModeToggle mode={mode} onChange={onModeChange} />
      <div className="value-entry__body" key={mode}>
        {mode === 'slide' ? (
          <Ruler value={value} onChange={onChange} min={min} max={max} step={step} major={major} format={format} label={rulerLabel} />
        ) : (
          <InputField
            ref={inputRef} label={inputLabel} value={text} onChange={onText} suffix={unit} inputMode="decimal"
            helper={`Between ${min} and ${max} ${unit}`} error={error} className="value-entry__field" aria-label={rulerLabel}
          />
        )}
      </div>
    </div>
  );
}
