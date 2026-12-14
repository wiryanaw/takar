/*
  Tiny UI sounds made with Web Audio (no files to load).
  The ruler plays a short click as each step passes under the needle, like a picker wheel.
  Browsers only allow audio after a user gesture, so the context starts on the first touch.
  On iPhone these follow the ring/silent switch, the same as system clicks.
*/

let ctx: AudioContext | null = null;
let minor: AudioBuffer | null = null;
let major: AudioBuffer | null = null;
let lastAt = 0;

function makeClick(c: AudioContext, freq: number, ms: number) {
  const n = Math.ceil((c.sampleRate * ms) / 1000);
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) {
    const t = i / c.sampleRate;
    const env = Math.exp(-t * 520); // fast decay: a click, not a beep
    d[i] = (Math.sin(2 * Math.PI * freq * t) * 0.7 + (Math.random() * 2 - 1) * 0.3) * env;
  }
  return buf;
}

function unlock() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === 'suspended') void ctx.resume();
    minor ??= makeClick(ctx, 2600, 14);
    major ??= makeClick(ctx, 1900, 20);
    // iOS needs something played inside the gesture to fully unlock output.
    const s = ctx.createBufferSource();
    s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    s.connect(ctx.destination);
    s.start();
  } catch { /* audio is a nicety; never break input */ }
}

if (typeof window !== 'undefined') {
  const events = ['pointerdown', 'touchstart', 'touchend', 'keydown'] as const;
  const once = () => {
    unlock();
    if (ctx?.state === 'running') events.forEach((e) => window.removeEventListener(e, once, true));
  };
  events.forEach((e) => window.addEventListener(e, once, { capture: true, passive: true }));
}

/** Picker click. `strong` for labelled (major) marks. Rate limited so fast flings stay crisp. */
export function playTick(strong = false) {
  if (!ctx || ctx.state !== 'running' || !minor || !major) return;
  const now = performance.now();
  if (now - lastAt < 32) return;
  lastAt = now;
  const src = ctx.createBufferSource();
  src.buffer = strong ? major : minor;
  const gain = ctx.createGain();
  gain.gain.value = strong ? 0.32 : 0.2;
  src.connect(gain).connect(ctx.destination);
  src.start();
}
