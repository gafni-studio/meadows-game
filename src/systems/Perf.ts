/**
 * v0.5.21a: opt-in playthrough perf collector. Off by default; `?perf=1` or the console `perf on` turns it on.
 * Records frame times in a ring buffer and the last 30 long frames with a little context. Nothing runs while off.
 */

export interface LongFrame { t: number; dt: number; area: string; moving: boolean; climbing: boolean; combat: boolean; mobs: number }
export interface PerfSummary {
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
  n = 0; head = 0; total = 0; over33 = 0; over50 = 0; longs = []; startedAt = on ? performance.now() : 0;
}

/** Pure: percentile (0..1) of an ascending-sorted list, nearest rank. */
export function percentile(sorted: ArrayLike<number>, q: number): number {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))];
}

/** Called once per frame by the world scene while on (`dt` in ms; `ctx` is only read for long frames). */
export function perfFrame(dt: number, ctx: () => Omit<LongFrame, 't' | 'dt'>): void {
  if (!on || !(dt > 0)) return;
  if (!startedAt) startedAt = performance.now();
  dts[head] = dt;
  head = (head + 1) % MAX_FRAMES;
  if (n < MAX_FRAMES) n++;
  total += dt;
  if (dt > 33) {
    over33++;
    if (dt > 50) over50++;
    longs.push({ t: Math.round(performance.now() - startedAt), dt: Math.round(dt * 10) / 10, ...ctx() });
    if (longs.length > MAX_LONG) longs.shift();
  }
}

export function perfSummary(): PerfSummary {
  const sorted = Array.from(dts.subarray(0, n)).sort((a, b) => a - b);
  const sum = sorted.reduce((s, v) => s + v, 0);
  const r = (v: number) => Math.round(v * 10) / 10;
  return {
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
