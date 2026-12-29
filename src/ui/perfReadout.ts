/**
 * v0.5.91 (issue #266): the in-game performance readout and the glue between Settings > Performance, the collector
 * (`systems/Perf.ts`) and the A/B switches. The readout is a small corner box, outside the scaled UI stage, refreshed twice a
 * second: fps, frame ms p50 / p95 and JS ms p50 / p95 per step (update + render submit). JS far below the frame time means the
 * time goes to the GPU, the compositor or the browser, not the game's code.
 * Nothing exists and nothing runs while it is off (the collector's hooks return at once).
 */
import { perfOn, setPerf, onPerfChange, perfWindow } from '../systems/Perf';
import { perfSettings, savePerfSettings, effectiveSwitches, activeSwitches, type PerfSettings } from '../perfSwitches';
import { setFrameCap } from '../frameCap';
import { setHalfRes } from '../renderScale';

const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
const FPS_OFF = params.get('fps') === '0';
const UPDATE_MS = 500;

/** The settings with `show` = whatever has the collector on right now (Settings, `?perf=1` or the console `perf on`). */
export const livePerfSettings = (): PerfSettings => ({ ...perfSettings(), show: perfOn() });

/** Apply the switches that are in effect (all defaults while the readout is off). */
function applySwitches(): void {
  const e = effectiveSwitches(livePerfSettings());
  setFrameCap(e.cap && !FPS_OFF);
  setHalfRes(e.half);
}

let box: HTMLDivElement | null = null;
let timer: ReturnType<typeof setInterval> | 0 = 0;
const f1 = (v: number) => v.toFixed(1);

function show(v: boolean): void {
  if (v && !box) {
    box = document.createElement('div');
    box.id = 'perf-readout';
    box.textContent = 'measuring…';
    document.body.appendChild(box);
    perfWindow(); // start a fresh window
    timer = setInterval(() => {
      if (!box) return;
      const w = perfWindow();
      const sw = activeSwitches(livePerfSettings());
      box.textContent = `${Math.round(w.fps)} fps · frame ${f1(w.p50)} / ${f1(w.p95)} ms · JS ${f1(w.js50)} / ${f1(w.js95)} ms${sw.length ? ` · ${sw.join(' ')}` : ''}`;
    }, UPDATE_MS);
  } else if (!v && box) {
    clearInterval(timer); timer = 0;
    box.remove(); box = null;
  }
}

/** Boot: turn the collector on if Settings remembered it, and keep the readout and switches in step with it. */
export function installPerfReadout(): void {
  onPerfChange((v) => { show(v); applySwitches(); });
  if (perfSettings().show) setPerf(true);
  show(perfOn());
  applySwitches();
}

/** Settings > Performance clicks. Returns a toast line, if any. */
export function perfSettingClick(what: string): string | void {
  const s = perfSettings();
  if (what === 'show') { const v = !perfOn(); savePerfSettings({ show: v }); setPerf(v); return; }
  if (what === 'cap') savePerfSettings({ cap: !s.cap });
  else if (what === 'half') savePerfSettings({ half: !s.half });
  else if (what === 'single') { savePerfSettings({ single: !s.single }); applySwitches(); return 'Takes effect after a reload'; }
  applySwitches();
}
