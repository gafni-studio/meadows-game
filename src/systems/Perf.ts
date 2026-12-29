/**
 * v0.5.21a: opt-in playthrough perf collector. Off by default; `?perf=1` or the console `perf on` turns it on.
 * Records frame times in a ring buffer and the last 30 long frames with a little context. Nothing runs while off.
 *
 * v0.5.91 (issue #266): also on from Settings > Show performance (the readout, `ui/perfReadout.ts`). The game loop wrapper
 * (`frameCap.ts`) feeds raw rAF times, so frame times are no longer Phaser's 100 ms-clamped delta, the refresh rate is the
 * display's (before the cap) and each step's JS time (update + render submit) is known. The report adds the environment
 * (`setPerfEnv`), idle / unfocused time and per-zone fps.
 *
 * v0.5.95 (issue #272): each long frame carries `sig` (draw calls, texture uploads, DOM mutations, heap and GC drop, ms since
 * input; `perfSignals.ts`), the long animation frames that overlap it (`loaf`: main-thread script / layout) and `with`, the
 * signals it coincided with ('none' = nothing on the page: GPU, compositor or display pacing). `signals` / `longWith` sum the run.
 */

import { setSignals, takeSignals, resetSignals, loafsIn, signalSummary, type FrameSignals, type LoafNote, type SignalSummary } from './perfSignals';

/** Vite's build-time release number (declared here too: the Studio's typecheck also compiles this file). */
declare const __APP_VERSION__: string | undefined;

export interface LongFrame {
  t: number; dt: number; area: string; moving: boolean; climbing: boolean; combat: boolean; mobs: number; prompt?: boolean; events?: string[];
  sig?: FrameSignals; loaf?: LoafNote[]; with?: string[];
}

/** v0.5.22: events noted since the previous frame (autosave, area change, texture added, audio element created, ...). */
let frameEvents: string[] = [];
export function perfEvent(name: string): void {
  if (!on) return;
  if (frameEvents.length < 12) frameEvents.push(name);
}
/** Histogram buckets of frame dt (ms), for pacing: [<=6, <=9, <=12, <=18, <=25, <=33, <=50, >50]. */
const BUCKETS = [6, 9, 12, 18, 25, 33, 50, Infinity];
export interface ZoneStat { frames: number; fps: number; worst: number }
export interface PerfSummary {
  version?: string; refreshHz: number; rafHz: number; histogram: Record<string, number>;
  frames: number; seconds: number; avgFps: number;
  p50: number; p95: number; p99: number; max: number;
  jsP50: number; jsP95: number; jsMax: number;
  over33: number; over50: number;
  /** seconds the loop ran idle-throttled, unfocused, or not at all (tab hidden / rAF stopped for over a second) */
  idleS: number; unfocusedS: number; pausedS: number;
  zones: Record<string, ZoneStat>;
  env?: Record<string, unknown>;
  signals?: SignalSummary; longWith?: Record<string, number>;
  lastLong: LongFrame[];
}

const MAX_FRAMES = 36000; // ~10 min at 60 fps
const MAX_LONG = 30;
let on = typeof location !== 'undefined' && /[?&]perf=1\b/.test(location.search);
const dts = new Float32Array(MAX_FRAMES);
const jss = new Float32Array(MAX_FRAMES); // JS ms of the step that drew each frame (0 = not measured)
let n = 0, head = 0, total = 0, over33 = 0, over50 = 0, startedAt = 0;
let longs: LongFrame[] = [];
let zones = new Map<string, { frames: number; ms: number; worst: number }>();
/** Raw rAF intervals (every callback, before the frame cap) for the display rate. */
const rafs: number[] = [];
let lastRaf = -1, idleMs = 0, unfocusedMs = 0, pausedMs = 0;
/** Loop wrapper state: raw time since the previous game step, the step's start, whether the world recorded a frame in it. */
let lastStep = -1, rawDt = 0, stepAt = 0, framed = false;
/** The readout's half-second window. */
let win: number[] = [], winJs: number[] = [];
let env: (() => Record<string, unknown>) | null = null;
const listeners: ((v: boolean) => void)[] = [];
if (on) setSignals(true);

export const perfOn = (): boolean => on;
export function setPerf(v: boolean): void {
  if (v === on) return;
  on = v;
  if (v && !startedAt) startedAt = performance.now();
  lastRaf = -1; lastStep = -1;
  setSignals(v);
  for (const f of listeners) f(v);
}
/** Called whenever the collector turns on or off (the readout shows with it). */
export const onPerfChange = (f: (v: boolean) => void): void => { listeners.push(f); };
/** Environment facts for the report (GPU, buffer size, switches...), read when a report is made. */
export const setPerfEnv = (f: () => Record<string, unknown>): void => { env = f; };
export function resetPerf(): void {
  n = 0; head = 0; total = 0; over33 = 0; over50 = 0; longs = []; frameEvents = []; startedAt = on ? performance.now() : 0;
  zones = new Map(); rafs.length = 0; idleMs = 0; unfocusedMs = 0; pausedMs = 0; win = []; winJs = [];
  resetSignals();
}

/** Loop wrapper: every rAF callback, run or skipped by the cap. `idle` = throttled, `unfocused` = the page has no focus. */
export function perfRaf(t: number, idle: boolean, unfocused: boolean): void {
  if (!on) return;
  if (lastRaf >= 0) {
    const d = t - lastRaf;
    if (d > 1000) pausedMs += d;
    else if (d > 0) {
      rafs.push(d); if (rafs.length > 240) rafs.shift();
      if (idle) idleMs += d;
      if (unfocused) unfocusedMs += d;
    }
  }
  lastRaf = t;
}
/** Loop wrapper: a game step starts at rAF time `t`. */
export function perfBegin(t: number): void {
  if (!on) return;
  rawDt = lastStep >= 0 && t > lastStep ? t - lastStep : 0;
  lastStep = t; framed = false;
  stepAt = performance.now();
}
/** Loop wrapper: the step ended; its JS time goes with the frame the world recorded in it. */
export function perfEnd(): void {
  if (!on || !stepAt) return;
  const js = performance.now() - stepAt;
  stepAt = 0;
  if (!framed) return;
  jss[(head + MAX_FRAMES - 1) % MAX_FRAMES] = js;
  if (winJs.length < 600) winJs.push(js);
}

export interface PerfWindow { fps: number; p50: number; p95: number; js50: number; js95: number }
/** The readout: stats since the previous call (about half a second), then a fresh window. */
export function perfWindow(): PerfWindow {
  const w = Float32Array.from(win).sort(), j = Float32Array.from(winJs).sort();
  const sum = w.reduce((a, b) => a + b, 0);
  win = []; winJs = [];
  return { fps: sum > 0 ? (w.length * 1000) / sum : 0, p50: percentile(w, 0.5), p95: percentile(w, 0.95), js50: percentile(j, 0.5), js95: percentile(j, 0.95) };
}

/** Pure: percentile (0..1) of an ascending-sorted list, nearest rank. */
export function percentile(sorted: ArrayLike<number>, q: number): number {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))];
}

/**
 * Called once per frame by the world scene while on (`dt` in ms; `ctx` is only read for long frames). v0.5.91: when the loop
 * wrapper runs, its raw rAF interval replaces `dt` (Phaser's delta is clamped at 100 ms). `area` feeds the per-zone stats.
 */
export function perfFrame(dt: number, ctx: () => Omit<LongFrame, 't' | 'dt'>, area?: string): void {
  if (rawDt > 0) { dt = rawDt; rawDt = 0; }
  if (!on || !(dt > 0)) { frameEvents = []; return; }
  if (!startedAt) startedAt = performance.now();
  dts[head] = dt; jss[head] = 0;
  head = (head + 1) % MAX_FRAMES;
  if (n < MAX_FRAMES) n++;
  total += dt; framed = true;
  if (win.length < 600) win.push(dt);
  if (area) {
    let z = zones.get(area);
    if (!z) zones.set(area, z = { frames: 0, ms: 0, worst: 0 });
    z.frames++; z.ms += dt; if (dt > z.worst) z.worst = dt;
  }
  const sig = takeSignals();
  if (dt > 33) {
    over33++;
    if (dt > 50) over50++;
    longs.push({ t: Math.round(performance.now() - startedAt), dt: Math.round(dt * 10) / 10, ...ctx(), ...(frameEvents.length ? { events: frameEvents } : {}), sig });
    if (longs.length > MAX_LONG) longs.shift();
  }
  frameEvents = [];
}

export function perfSummary(): PerfSummary {
  const sorted = Array.from(dts.subarray(0, n)).sort((a, b) => a - b);
  const sum = sorted.reduce((s, v) => s + v, 0);
  const r = (v: number) => Math.round(v * 10) / 10;
  const histogram: Record<string, number> = {};
  let lo = 0;
  for (const b of BUCKETS) { histogram[b === Infinity ? `>${lo}` : `${lo}-${b}`] = 0; lo = b; }
  for (const v of sorted) { lo = 0; for (const b of BUCKETS) { if (v <= b) { histogram[b === Infinity ? `>${lo}` : `${lo}-${b}`]++; break; } lo = b; } }
  // refresh estimate: the most common short frame interval (game frames, i.e. after the cap)
  const short = sorted.filter((v) => v < 20);
  const refreshHz = short.length ? Math.round(1000 / short[Math.floor(short.length / 2)]) : 0;
  // v0.5.91: the display's own rate, from every rAF callback before the cap (median interval)
  const raw = Float32Array.from(rafs).sort();
  const rafHz = raw.length ? Math.round(1000 / percentile(raw, 0.5)) : 0;
  const js = Float32Array.from(jss.subarray(0, n).filter((v) => v > 0)).sort();
  const z: Record<string, ZoneStat> = {};
  for (const [k, v] of zones) z[k] = { frames: v.frames, fps: v.ms > 0 ? r((v.frames * 1000) / v.ms) : 0, worst: r(v.worst) };
  const s = (ms: number) => Math.round(ms / 100) / 10;
  // v0.5.95: what each long frame coincided with (LoAF entries arrive after their frame, so they are matched here)
  const longWith: Record<string, number> = { tex: 0, dom: 0, gc: 0, loaf: 0, none: 0 };
  const lastLong = longs.map((l): LongFrame => {
    const at = startedAt + l.t, loaf = loafsIn(at - l.dt, at), w = longTags(l.sig, loaf);
    for (const k of w) longWith[k]++;
    return { ...l, ...(loaf.length ? { loaf } : {}), with: w };
  });
  let e: Record<string, unknown> | undefined;
  try { e = env?.(); } catch { e = undefined; }
  return {
    version: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : undefined, refreshHz, rafHz, histogram,
    frames: n, seconds: s(total), avgFps: sum > 0 ? r((n * 1000) / sum) : 0,
    p50: r(percentile(sorted, 0.5)), p95: r(percentile(sorted, 0.95)), p99: r(percentile(sorted, 0.99)), max: r(sorted[sorted.length - 1] ?? 0),
    jsP50: r(percentile(js, 0.5)), jsP95: r(percentile(js, 0.95)), jsMax: r(js[js.length - 1] ?? 0),
    over33, over50, idleS: s(idleMs), unfocusedS: s(unfocusedMs), pausedS: s(pausedMs), zones: z, ...(e ? { env: e } : {}),
    signals: signalSummary(percentile), longWith, lastLong,
  };
}

/** Pure: the signals a long frame coincided with; 'none' = nothing on the page (GPU, compositor or display pacing). */
export function longTags(sig: FrameSignals | undefined, loaf: LoafNote[]): string[] {
  const w: string[] = [];
  if (sig?.tex) w.push('tex');
  if (sig?.dom) w.push('dom');
  if (sig?.gcMB) w.push('gc');
  if (loaf.length) w.push('loaf');
  return w.length ? w : ['none'];
}

/** v0.5.91: the summary on the clipboard, or shown selected for Cmd/Ctrl+C where the clipboard is blocked (itch.io iframe). */
export function perfCopy(): string {
  const json = JSON.stringify(perfSummary(), null, 2);
  const fallback = () => perfSelectText(json);
  try {
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(json).catch(fallback);
    else fallback();
  } catch { fallback(); }
  return json;
}

export function perfText(s: PerfSummary = perfSummary()): string {
  if (!s.frames) return `perf is ${on ? 'on, no frames yet' : 'off (perf on to start)'}`;
  return `${s.frames} frames / ${s.seconds}s · avg ${s.avgFps} fps · frame ms p50 ${s.p50}  p95 ${s.p95}  p99 ${s.p99}  max ${s.max}`
    + `\nJS ms p50 ${s.jsP50}  p95 ${s.jsP95} · display ${s.rafHz} Hz · idle ${s.idleS}s, unfocused ${s.unfocusedS}s`
    + `\nlong frames: ${s.over33} over 33 ms, ${s.over50} over 50 ms${s.lastLong.length ? ` (last ${s.lastLong.length} in "perf copy")` : ''}`
    + (s.signals ? `\ndraws p50 ${s.signals.drawsP50} max ${s.signals.drawsMax} · tex uploads ${s.signals.texUploads} · DOM ${s.signals.domMutations} · GC drops ${s.signals.gcDrops} · LoAF ${s.signals.loafs}` : '');
}

/** v0.5.22: the full report as JSON, including every recorded frame dt (rounded to 0.1 ms), oldest first. */
export function perfJson(): string {
  const all: number[] = [];
  const start = n < MAX_FRAMES ? 0 : head;
  for (let i = 0; i < n; i++) all.push(Math.round(dts[(start + i) % MAX_FRAMES] * 10) / 10);
  return JSON.stringify({ ...perfSummary(), userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '', dpr: typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : 1, frameDts: all });
}

/** Download the report as a file (works where the clipboard is blocked). */
export function perfSave(): string {
  const name = `meadows-perf-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json`;
  const blob = new Blob([perfJson()], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  return name;
}

/** Show the text in a selected textarea so it can be copied by hand (Cmd/Ctrl+C). */
export function perfSelectText(text: string): void {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  Object.assign(ta.style, { position: 'fixed', left: '8px', bottom: '8px', width: '60vw', height: '30vh', zIndex: '99999', fontSize: '11px' });
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  ta.addEventListener('keydown', (e) => { if (e.key === 'Escape') ta.remove(); e.stopPropagation(); });
  ta.addEventListener('blur', () => setTimeout(() => ta.remove(), 200));
}
