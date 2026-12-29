/**
 * v0.5.95 (issue #272): extra perf report signals, so a stall that is not game JS can be told apart next time:
 *  - per frame: WebGL draw calls, texture uploads (count + pixels), DOM mutations, JS heap drops (GC-like, Chrome only);
 *  - zone entry timing: ms per setup phase (old zone torn down, new zone loaded, built, held black) and the frame times of
 *    the first 3 s after each entry, per zone.
 * Everything here is installed only while the collector is on (`perfSignals(true)` from `setPerf`): no GL wrappers, no
 * MutationObserver and no heap reads while the readout is off.
 */

export interface FrameSignals { draws: number; uploads: number; upMpx: number; dom: number; heapDropMB: number }
export interface EntryStat {
  area: string; from: string; atS: number;
  /** ms: travel -> preload (old zone shut down), preload -> create (loading), create, create end -> fade-in (black hold) */
  phases: Record<string, number>;
  /** the first `ENTRY_MS` after the fade-in starts */
  frames: number; fps: number; p50: number; p95: number; max: number; over33: number;
  uploads: number; upMpx: number; warmStrips: number;
  /** frames over 25 ms in the window: [ms after fade-in, frame ms] */
  long: [number, number][];
}

const ENTRY_MS = 3000;
const MAX_ENTRIES = 12;

let active = false;
let gl: WebGLRenderingContext | null = null;
let orig: Partial<Record<'texImage2D' | 'texSubImage2D' | 'drawElements' | 'drawArrays', unknown>> = {};
let mo: MutationObserver | null = null;
// this frame / the whole run
let draws = 0, uploads = 0, upPx = 0, dom = 0;
let tDrawsMax = 0, tDraws = 0, tFrames = 0, tUploads = 0, tUpPx = 0, tDom = 0, gcDrops = 0, gcMB = 0;
let heapLast = 0, heapMin = Infinity, heapMax = 0, heapStart = 0;

type Mem = { usedJSHeapSize?: number };
const heapMB = (): number => {
  const m = (performance as unknown as { memory?: Mem }).memory;
  return m?.usedJSHeapSize ? m.usedJSHeapSize / 1048576 : 0;
};

/** Pixels in a texImage2D / texSubImage2D call (the DOM-source form takes the size from the source). */
function pxOf(sub: boolean, a: unknown[]): number {
  const dims = (o: unknown) => { const s = o as { width?: number; height?: number } | null; return (s?.width ?? 0) * (s?.height ?? 0); };
  if (sub) return a.length >= 9 ? Number(a[4]) * Number(a[5]) : dims(a[6]);
  return a.length >= 9 ? (a[8] == null ? 0 : Number(a[3]) * Number(a[4])) : dims(a[5]); // an empty allocation sends no pixels
}

function wrap(): void {
  if (!gl || orig.texImage2D) return;
  const g = gl as unknown as Record<string, (...a: unknown[]) => unknown>;
  for (const name of ['texImage2D', 'texSubImage2D'] as const) {
    const o = g[name]; orig[name] = o;
    const sub = name === 'texSubImage2D';
    g[name] = function (this: unknown, ...a: unknown[]) { uploads++; upPx += pxOf(sub, a); return o.apply(this, a); };
  }
  for (const name of ['drawElements', 'drawArrays'] as const) {
    const o = g[name]; orig[name] = o;
    g[name] = function (this: unknown, ...a: unknown[]) { draws++; return o.apply(this, a); };
  }
}
function unwrap(): void {
  if (!gl) return;
  const g = gl as unknown as Record<string, unknown>;
  for (const [k, f] of Object.entries(orig)) g[k] = f;
  orig = {};
}

/** main.ts: the game's WebGL context (wrapped only while the collector is on). */
export function perfGl(g: WebGLRenderingContext | null): void { gl = g; if (active) wrap(); }

/** Perf.ts: the collector turned on / off. */
export function perfSignals(on: boolean): void {
  if (on === active) return;
  active = on;
  if (on) {
    wrap();
    if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined' && document.body) {
      mo = new MutationObserver((r) => { dom += r.length; });
      mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    }
    heapLast = heapMB(); if (!heapStart) heapStart = heapLast;
  } else {
    unwrap();
    mo?.disconnect(); mo = null;
  }
}

export function resetSignals(): void {
  draws = uploads = upPx = dom = 0;
  tDrawsMax = tDraws = tFrames = tUploads = tUpPx = tDom = gcDrops = gcMB = 0;
  heapMin = Infinity; heapMax = 0; heapStart = heapLast = active ? heapMB() : 0;
  entries = []; entry = null;
}

/** Perf.ts, once per recorded frame: this frame's signals (since the previous call); also feeds the zone-entry window. */
export function frameSignals(dt: number): FrameSignals {
  let drop = 0;
  const h = heapMB();
  if (h > 0) {
    if (heapLast > 0 && heapLast - h > 1) { drop = heapLast - h; gcDrops++; gcMB += drop; }
    heapLast = h; if (h < heapMin) heapMin = h; if (h > heapMax) heapMax = h;
  }
  const s: FrameSignals = { draws, uploads, upMpx: Math.round(upPx / 1e4) / 100, dom, heapDropMB: Math.round(drop * 10) / 10 };
  tFrames++; tDraws += draws; if (draws > tDrawsMax) tDrawsMax = draws;
  tUploads += uploads; tUpPx += upPx; tDom += dom;
  entryFrame(dt, s, upPx);
  draws = uploads = upPx = dom = 0;
  return s;
}

export function signalsSummary(): Record<string, number> {
  const r = (v: number) => Math.round(v * 10) / 10;
  return {
    drawsAvg: tFrames ? r(tDraws / tFrames) : 0, drawsMax: tDrawsMax, uploads: tUploads, uploadMpx: r(tUpPx / 1e6), domMutations: tDom,
    ...(heapMax > 0 ? { heapStartMB: r(heapStart), heapMinMB: r(heapMin), heapMaxMB: r(heapMax), heapNowMB: r(heapLast), gcDrops, gcMB: r(gcMB) } : {}),
  };
}

// ---- zone entry ----
interface Open { area: string; from: string; t0: number; last: number; phases: Record<string, number>; revealAt: number; dts: number[]; long: [number, number][]; uploads: number; upPx: number; warm: number }
let entry: Open | null = null;
let entries: EntryStat[] = [];
let startedAt = 0;

/** WorldScene: a zone change starts (`travel`, or the first area at boot when `from` is empty). */
export function entryStart(from: string, to: string): void {
  if (!active) return;
  if (entry) closeEntry();
  const now = performance.now();
  if (!startedAt) startedAt = now;
  entry = { area: to, from, t0: now, last: now, phases: {}, revealAt: 0, dts: [], long: [], uploads: 0, upPx: 0, warm: 0 };
}
/** WorldScene: the setup phase `name` just ended (`teardown`, `load`, `create`, `hold`); `hold` starts the 3 s window. */
export function entryPhase(name: string, area?: string): void {
  if (!active) return;
  if (area && (!entry || (entry.revealAt && name === 'teardown'))) entryStart('', area); // boot, respawn, or turned on mid-way
  if (!entry || entry.revealAt) return;
  const now = performance.now();
  entry.phases[name] = Math.round(now - entry.last);
  entry.last = now;
  if (name === 'hold') entry.revealAt = now;
}
/** A warm-up strip went to the GPU (counted in the entry window). */
export function entryWarm(): void { if (entry?.revealAt) entry.warm++; }

function entryFrame(dt: number, s: FrameSignals, px: number): void {
  if (!entry?.revealAt) return;
  const since = performance.now() - entry.revealAt;
  entry.dts.push(dt); entry.uploads += s.uploads; entry.upPx += px;
  if (dt > 25 && entry.long.length < 40) entry.long.push([Math.round(since), Math.round(dt * 10) / 10]);
  if (since >= ENTRY_MS) closeEntry();
}
function closeEntry(): void {
  const e = entry; entry = null;
  if (!e || !e.revealAt) return;
  const d = Float32Array.from(e.dts).sort();
  const pick = (q: number) => (d.length ? d[Math.min(d.length - 1, Math.max(0, Math.ceil(q * d.length) - 1))] : 0);
  const sum = d.reduce((a, b) => a + b, 0), r = (v: number) => Math.round(v * 10) / 10;
  entries.push({
    area: e.area, from: e.from, atS: r((e.t0 - startedAt) / 1000), phases: e.phases,
    frames: d.length, fps: sum > 0 ? r((d.length * 1000) / sum) : 0, p50: r(pick(0.5)), p95: r(pick(0.95)), max: r(d[d.length - 1] ?? 0),
    over33: e.dts.filter((v) => v > 33).length, uploads: e.uploads, upMpx: r(e.upPx / 1e6), warmStrips: e.warm, long: e.long,
  });
  if (entries.length > MAX_ENTRIES) entries.shift();
}

/** The last zone entries, oldest first (an entry still inside its 3 s window is not listed yet). */
export const entrySummary = (): EntryStat[] => [...entries];
