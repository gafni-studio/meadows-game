/**
 * v0.5.91 (issue #266): Settings > Performance. "Show performance" (the corner readout + collector) and three A/B switches
 * that only count while it is on, so a forgotten switch can never change the game for someone who is not testing:
 * - `cap`: the v0.5.86 frame cap + idle throttle (default on),
 * - `half`: half-resolution back buffer (default off),
 * - `single`: single-texture batching (Phaser `maxTextures: 1`, default off; read at boot, so it needs a reload).
 * Stored under their own localStorage key, so a New game keeps them.
 */
export interface PerfSettings { show: boolean; cap: boolean; half: boolean; single: boolean }

const KEY = 'meadows.perf';
export const PERF_DEFAULTS: PerfSettings = { show: false, cap: true, half: false, single: false };

/** Pure: stored text -> settings (anything unreadable is the defaults). */
export function parsePerfSettings(raw: string | null): PerfSettings {
  try {
    const o = raw ? JSON.parse(raw) as Partial<PerfSettings> : {};
    return { show: o.show === true, cap: o.cap !== false, half: o.half === true, single: o.single === true };
  } catch { return { ...PERF_DEFAULTS }; }
}

/** Pure: what is in effect. With the readout off every switch is at its default. */
export function effectiveSwitches(s: PerfSettings): Omit<PerfSettings, 'show'> {
  return s.show ? { cap: s.cap, half: s.half, single: s.single } : { cap: true, half: false, single: false };
}

/** Pure: the switches that differ from today's defaults, for the report and the readout. */
export function activeSwitches(s: PerfSettings): string[] {
  const e = effectiveSwitches(s), out: string[] = [];
  if (!e.cap) out.push('no-cap');
  if (e.half) out.push('half-res');
  if (e.single) out.push('single-texture');
  return out;
}

let cur: PerfSettings = (() => { try { return parsePerfSettings(localStorage.getItem(KEY)); } catch { return { ...PERF_DEFAULTS }; } })();
export const perfSettings = (): PerfSettings => cur;
export function savePerfSettings(patch: Partial<PerfSettings>): PerfSettings {
  cur = { ...cur, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch { /* storage blocked: keep going */ }
  return cur;
}
