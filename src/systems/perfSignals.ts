/**
 * v0.5.95 (issue #272): extra perf-report signals that tell the causes of a long frame apart. Every counter covers the time
 * since the previous game frame, i.e. the previous frame's render plus everything the browser did in the gap:
 * - `draws`: WebGL draw calls; `tex` / `texMpx`: texture uploads (texImage2D / texSubImage2D) and their megapixels,
 * - `dom`: DOM mutation records on the page (the readout box itself excluded),
 * - `heapMB` / `gcMB`: JS heap in use (Chrome's `performance.memory`, coarse) and how much it fell (a garbage collection),
 * - long animation frames (Chrome's LoAF API: main-thread busy for 50 ms+, split into script / style + layout) and long tasks,
 * - `inputAgo`: ms since the last key / pointer input (pacing that changes with input points at the browser or the OS).
 * A long frame with none of these is the GPU, the compositor or display pacing, not the page.
 * Nothing is wrapped, observed or read while the collector is off: `setSignals(false)` removes every hook.
 */

export interface FrameSignals { draws: number; tex: number; texMpx: number; dom: number; heapMB?: number; gcMB?: number; inputAgo: number }
export interface LoafNote { at: number; ms: number; blockMs: number; scriptMs: number; layoutMs: number; src?: string }
export interface SignalSummary {
  drawsP50: number; drawsP95: number; drawsMax: number;
  texUploads: number; texMpx: number; domMutations: number;
  heapStartMB?: number; heapEndMB?: number; heapMaxMB?: number; gcDrops: number; gcFreedMB: number;
  loafs: number; longTasks: number;
}

type GL = WebGLRenderingContext | WebGL2RenderingContext;
const GL_DRAW = ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'] as const;
const GL_TEX = ['texImage2D', 'texSubImage2D', 'compressedTexImage2D'] as const;

let active = false, gl: GL | null = null, wrapped = false;
let draws = 0, tex = 0, texPx = 0, dom = 0, lastHeap = -1, lastInput = 0;
// whole-run totals
let drawList: number[] = [], texTotal = 0, texPxTotal = 0, domTotal = 0, gcDrops = 0, gcFreed = 0, longTasks = 0, loafCount = 0;
let heapStart = -1, heapMax = 0;
const loafs: LoafNote[] = [];
let mo: MutationObserver | null = null, po: PerformanceObserver | null = null, lt: PerformanceObserver | null = null;

const mem = (): number => {
  const m = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  return m ? m.usedJSHeapSize / 1048576 : -1;
};
const onInput = (): void => { lastInput = performance.now(); };
const round = (v: number, k = 10) => Math.round(v * k) / k;

/** The game's WebGL context (main.ts); hooked only while the signals are on. */
export function setSignalsGl(g: GL | null): void {
  unwrap(); gl = g;
  if (active) wrap();
}

function wrap(): void {
  if (!gl || wrapped) return;
  const o = gl as unknown as Record<string, (...a: unknown[]) => unknown>;
  for (const k of GL_DRAW) { const f = o[k]; if (typeof f === 'function') o[k] = function (this: unknown, ...a: unknown[]) { draws++; return f.apply(this, a); }; }
  for (const k of GL_TEX) {
    const f = o[k];
    if (typeof f !== 'function') continue;
    o[k] = function (this: unknown, ...a: unknown[]) {
      tex++;
      // (target, level, internalformat, width, height, ...) or (..., source) where the source knows its size
      const last = a[a.length - 1] as { width?: number; height?: number } | null;
      if (last && typeof last === 'object' && typeof last.width === 'number' && typeof last.height === 'number') texPx += last.width * last.height;
      else if (typeof a[3] === 'number' && typeof a[4] === 'number') texPx += (a[3] as number) * (a[4] as number);
      return f.apply(this, a);
    };
  }
  wrapped = true;
}
/** Own properties shadowed the prototype methods; deleting them restores the originals exactly. */
function unwrap(): void {
  if (!gl || !wrapped) return;
  const o = gl as unknown as Record<string, unknown>;
  for (const k of [...GL_DRAW, ...GL_TEX]) delete o[k];
  wrapped = false;
}

export function setSignals(v: boolean): void {
  if (v === active) return;
  active = v;
  if (typeof window === 'undefined') return;
  if (v) {
    wrap();
    lastHeap = -1; lastInput = performance.now();
    for (const ev of ['keydown', 'pointerdown', 'pointermove', 'wheel']) window.addEventListener(ev, onInput, { capture: true, passive: true });
    if (typeof MutationObserver === 'function' && document.body) {
      mo = new MutationObserver((list) => {
        for (const r of list) { const t = r.target as Element; if (!(t.nodeType === 1 ? t : t.parentElement)?.closest?.('#perf-readout')) dom++; }
      });
      mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    }
    try {
      po = new PerformanceObserver((l) => {
        for (const e of l.getEntries() as unknown as LoafEntry[]) {
          let script = 0, src: string | undefined, top = 0;
          for (const s of e.scripts ?? []) { script += s.duration; if (s.duration > top) { top = s.duration; src = `${s.invoker ?? ''} ${(s.sourceURL ?? '').split('/').pop() ?? ''}`.trim(); } }
          const layout = e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0;
          loafCount++;
          loafs.push({ at: e.startTime, ms: round(e.duration), blockMs: round(e.blockingDuration ?? 0), scriptMs: round(script), layoutMs: round(layout), ...(src ? { src } : {}) });
          if (loafs.length > 200) loafs.shift();
        }
      });
      po.observe({ type: 'long-animation-frame', buffered: false } as PerformanceObserverInit);
    } catch { po = null; } // not Chrome 123+
    try {
      lt = new PerformanceObserver((l) => { longTasks += l.getEntries().length; });
      lt.observe({ type: 'longtask', buffered: false } as PerformanceObserverInit);
    } catch { lt = null; }
  } else {
    unwrap();
    for (const ev of ['keydown', 'pointerdown', 'pointermove', 'wheel']) window.removeEventListener(ev, onInput, { capture: true });
    mo?.disconnect(); mo = null; po?.disconnect(); po = null; lt?.disconnect(); lt = null;
  }
}
interface LoafEntry { startTime: number; duration: number; blockingDuration?: number; styleAndLayoutStart?: number; scripts?: { duration: number; invoker?: string; sourceURL?: string }[] }

export function resetSignals(): void {
  draws = 0; tex = 0; texPx = 0; dom = 0; lastHeap = -1;
  drawList = []; texTotal = 0; texPxTotal = 0; domTotal = 0; gcDrops = 0; gcFreed = 0; longTasks = 0; loafCount = 0; heapStart = -1; heapMax = 0; loafs.length = 0;
}

/** Once per game frame (while on): the counters since the previous frame, then zero them. */
export function takeSignals(): FrameSignals {
  const h = mem();
  const s: FrameSignals = { draws, tex, texMpx: round(texPx / 1e6, 100), dom, inputAgo: Math.round(performance.now() - lastInput) };
  if (h >= 0) {
    s.heapMB = round(h);
    if (heapStart < 0) heapStart = h;
    if (h > heapMax) heapMax = h;
    if (lastHeap >= 0 && lastHeap - h > 0.5) { s.gcMB = round(lastHeap - h); gcDrops++; gcFreed += lastHeap - h; }
    lastHeap = h;
  }
  if (drawList.length < 36000) drawList.push(draws);
  texTotal += tex; texPxTotal += texPx; domTotal += dom;
  draws = 0; tex = 0; texPx = 0; dom = 0;
  return s;
}

/** The long animation frames that overlap [from, to] (performance.now ms). */
export const loafsIn = (from: number, to: number): LoafNote[] => loafs.filter((l) => l.at < to && l.at + l.ms > from);

export function signalSummary(percentile: (s: ArrayLike<number>, q: number) => number): SignalSummary {
  const d = Float32Array.from(drawList).sort(), h = mem();
  return {
    drawsP50: percentile(d, 0.5), drawsP95: percentile(d, 0.95), drawsMax: d[d.length - 1] ?? 0,
    texUploads: texTotal, texMpx: round(texPxTotal / 1e6), domMutations: domTotal,
    ...(heapStart >= 0 ? { heapStartMB: round(heapStart), heapEndMB: round(h), heapMaxMB: round(heapMax) } : {}),
    gcDrops, gcFreedMB: round(gcFreed), loafs: loafCount, longTasks,
  };
}
