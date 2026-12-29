/**
 * v0.5.86: frame cap and idle throttle (issue #229: the game kept a 120 Hz Mac's GPU busy at 120 fps, focused or not).
 *
 * Phaser's own `fps.limit` adds up raw deltas and steps only once they reach 1000/limit ms; rAF timestamps on a 60 Hz display
 * land just under 16.67 ms about half the time, so a 60 fps limit drops a 60 Hz display to 30-40 fps with judder (#163).
 * This gate decides per rAF callback instead, with half a display frame of slack, and only caps displays faster than ~105 Hz:
 * 120 Hz -> every 2nd frame (60), 144 Hz -> every 2nd (72), 240 Hz -> every 4th (60); 60-100 Hz displays run every frame.
 * Always a whole number of display frames per step, so the cadence stays even.
 * A skipped callback does no work at all; Phaser's next step sees the whole elapsed time as its delta, so motion stays even.
 *
 * Idle (tab hidden, or the window / itch.io frame unfocused with no pointer or key input over the game for 2 s) runs at 20 fps
 * and pauses CSS animations. Any focus, pointer or key event wakes it on the very next display frame.
 *
 * v0.5.91 (issue #266): the wrapper is always installed: it feeds the perf collector (raw rAF times, JS ms per step) and the
 * cap can be switched off at runtime (Settings > Performance > Frame cap; `?fps=0` starts it off). A held key or mouse button
 * keeps the loop awake even with no key repeat, so the idle throttle can never engage while playing.
 */
import { perfRaf, perfBegin, perfEnd } from './systems/Perf';

/** Displays faster than this (period below 1000/105 ms) are capped to CAP_FPS. */
const CAP_ABOVE_MS = 1000 / 105;
export const CAP_FPS = 60;
export const IDLE_FPS = 20;
/** Input over the game keeps an unfocused window awake this long (ms). */
const AWAKE_MS = 2000;

/** Pure: per-rAF gate. `t` is the rAF timestamp (ms); returns true when this callback should run a game step. */
export function makeGate(): (t: number, idle: boolean) => boolean {
  const ring: number[] = [];
  let prev = -1, last = -Infinity, period = 0;
  return (t, idle) => {
    if (prev >= 0) {
      const d = t - prev;
      if (d > 0.5 && d < 50) {
        ring.push(d);
        if (ring.length > 60) ring.shift();
        // lower quartile: a slow frame that misses a vsync must not make a 120 Hz display look like 60 Hz
        const s = [...ring].sort((a, b) => a - b);
        period = s[Math.floor((s.length - 1) / 4)];
      }
    }
    prev = t;
    const target = idle ? 1000 / IDLE_FPS : period > 0 && period < CAP_ABOVE_MS ? 1000 / CAP_FPS : 0;
    // a whole number of display frames per step, so the cadence is even (144 Hz: every 2nd frame, 72 fps; never 2-3-2-3)
    const every = period > 0 ? Math.max(1, Math.floor(target / period + 0.1)) * period : target;
    if (!target || t - last >= every - period / 2 || t < last) { last = t; return true; }
    return false;
  };
}

interface Loop { raf: { start: (cb: (t: number) => void, forceSetTimeOut: boolean, delay: number) => void; callback: (t: number) => void; isRunning: boolean } }

let capOn = typeof location === 'undefined' || new URLSearchParams(location.search).get('fps') !== '0';
export const frameCapOn = (): boolean => capOn;
/** v0.5.91: A/B switch. Off = no 60 fps cap and no idle throttle (as `?fps=0`). */
export function setFrameCap(v: boolean): void {
  capOn = v;
  if (!v && typeof document !== 'undefined') document.documentElement.classList.remove('idle');
}

/** Wrap Phaser's rAF callback with the gate and the perf hooks (call right after `new Phaser.Game`, before the loop starts). */
export function installFrameCap(game: { loop: Loop }): void {
  if (typeof window === 'undefined') return;
  const gate = makeGate();
  let lastInput = performance.now(), idleNow = false;
  const held = new Set<string>();
  const wake = () => { lastInput = performance.now(); };
  for (const ev of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'focus']) window.addEventListener(ev, wake, { capture: true, passive: true });
  window.addEventListener('keydown', (e) => { held.add(e.code || e.key); }, { capture: true, passive: true });
  window.addEventListener('keyup', (e) => { held.delete(e.code || e.key); }, { capture: true, passive: true });
  window.addEventListener('pointerdown', () => { held.add('pointer'); }, { capture: true, passive: true });
  window.addEventListener('pointerup', () => { held.delete('pointer'); }, { capture: true, passive: true });
  window.addEventListener('blur', () => { held.clear(); }); // keyup never comes once focus is gone
  let unfocused = false;
  const isIdle = (): boolean => {
    let idle = document.hidden;
    unfocused = idle;
    if (!idle) {
      try { unfocused = !document.hasFocus(); } catch { unfocused = false; }
      if (held.size) lastInput = performance.now();
      idle = capOn && unfocused && performance.now() - lastInput > AWAKE_MS;
    }
    idle = idle && capOn;
    if (idle !== idleNow) { idleNow = idle; document.documentElement.classList.toggle('idle', idle); } // cozy.css pauses CSS animations
    return idle;
  };
  const wrap = (cb: (t: number) => void) => (t: number) => {
    const idle = isIdle();
    perfRaf(t, idle, unfocused);
    if (capOn && !gate(t, idle)) return;
    perfBegin(t);
    cb(t);
    perfEnd();
  };
  const raf = game.loop.raf;
  const start = raf.start.bind(raf);
  raf.start = (cb, forceSetTimeOut, delay) => start(wrap(cb), forceSetTimeOut, delay);
  if (raf.isRunning) raf.callback = wrap(raf.callback);
}
