/**
 * v0.5.21a: opt-in playthrough perf collector. Off by default; `?perf=1` or the console `perf on` turns it on.
 * Records frame times in a ring buffer and the last 30 long frames with a little context. Nothing runs while off.
 */

export interface LongFrame { t: number; dt: number; area: string; moving: boolean; climbing: boolean; combat: boolean; mobs: number; events?: string[] }

/** v0.5.22: events noted since the previous frame (autosave, area change, texture added, audio element created, ...). */
let frameEvents: string[] = [];
export function perfEvent(name: string): void {
  if (!on) return;
  if (frameEvents.length < 12) frameEvents.push(name);
}
/** Histogram buckets of frame dt (ms), for pacing: [<=6, <=9, <=12, <=18, <=25, <=33, <=50, >50]. */
const BUCKETS = [6, 9, 12, 18, 25, 33, 50, Infinity];
export interface PerfSummary {
  version?: string; refreshHz: number; histogram: Record<string, number>;
  frames: number; seconds: number; avgFps: number;
  p50: number; p95: number; p99: number; max: number;
  over33: number; over50: number; lastLong: LongFrame[];
}

const MAX_FRAMES = 36000; // ~10 min at 60 fps
const MAX_LONG = 30;
let on = typeof location !== 'undefined' && /[?&]perf=1\b/.test(location.search);
let dts = new Float32Array(MAX_FRAMES);
let n = 0, head = 0, total = 0, over33 = 0, over50 = 0, startedAt = 0;
let longs: LongFrame[] = [];

export const perfOn = (): boolean => on;
export function setPerf(v: boolean): void { on = v; if (v && !startedAt) startedAt = performance.now(); }
export function resetPerf(): void {
  n = 0; head = 0; total = 0; over33 = 0; over50 = 0; longs = []; frameEvents = []; startedAt = on ? performance.now() : 0;
}

/** Pure: percentile (0..1) of an ascending-sorted list, nearest rank. */
export function percentile(sorted: ArrayLike<number>, q: number): number {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))];
}

/** Called once per frame by the world scene while on (`dt` in ms; `ctx` is only read for long frames). */
export function perfFrame(dt: number, ctx: () => Omit<LongFrame, 't' | 'dt'>): void {
  if (!on || !(dt > 0)) { frameEvents = []; return; }
  if (!startedAt) startedAt = performance.now();
  dts[head] = dt;
  head = (head + 1) % MAX_FRAMES;
  if (n < MAX_FRAMES) n++;
  total += dt;
  if (dt > 33) {
    over33++;
    if (dt > 50) over50++;
    longs.push({ t: Math.round(performance.now() - startedAt), dt: Math.round(dt * 10) / 10, ...ctx(), ...(frameEvents.length ? { events: frameEvents } : {}) });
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
  // refresh estimate: the most common short frame interval
  const short = sorted.filter((v) => v < 20);
  const refreshHz = short.length ? Math.round(1000 / short[Math.floor(short.length / 2)]) : 0;
  return {
    version: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : undefined, refreshHz, histogram,
    frames: n, seconds: Math.round(total / 100) / 10, avgFps: sum > 0 ? r((n * 1000) / sum) : 0,
    p50: r(percentile(sorted, 0.5)), p95: r(percentile(sorted, 0.95)), p99: r(percentile(sorted, 0.99)), max: r(sorted[sorted.length - 1] ?? 0),
    over33, over50, lastLong: [...longs],
  };
}

export function perfText(s: PerfSummary = perfSummary()): string {
  if (!s.frames) return `perf is ${on ? 'on, no frames yet' : 'off (perf on to start)'}`;
  return `${s.frames} frames / ${s.seconds}s · avg ${s.avgFps} fps · frame ms p50 ${s.p50}  p95 ${s.p95}  p99 ${s.p99}  max ${s.max}`
    + `\nlong frames: ${s.over33} over 33 ms, ${s.over50} over 50 ms${s.lastLong.length ? ` (last ${s.lastLong.length} in "perf copy")` : ''}`;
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
