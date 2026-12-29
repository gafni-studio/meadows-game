import { describe, it, expect } from 'vitest';
import { makeGate } from '../src/frameCap';

/** Steps per second and the set of step intervals for `secs` of a display at `hz` (with +-0.6 ms timestamp jitter). */
function run(hz: number, idle: boolean | ((i: number) => boolean), secs = 4) {
  const gate = makeGate(), p = 1000 / hz, steps: number[] = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 1.2;
  for (let i = 0; i < hz * secs; i++) {
    const t = 1000 + i * p + rnd();
    if (gate(t, typeof idle === 'function' ? idle(i) : idle)) steps.push(t);
  }
  const late = steps.filter((t) => t > 2000); // after the first second (the display rate is learnt)
  const gaps = late.slice(1).map((t, i) => Math.round((t - late[i]) / p));
  return { fps: late.length / (secs - 1), gaps: new Set(gaps) };
}

describe('v0.5.86 frame cap', () => {
  it('never throttles a 60 Hz display, caps 120 Hz to an even 60', () => {
    const r60 = run(60, false);
    expect(Math.round(r60.fps)).toBe(60);
    expect(r60.gaps).toEqual(new Set([1]));
    const r = run(120, false);
    expect(Math.round(r.fps)).toBe(60);
    expect(r.gaps).toEqual(new Set([2]));
    expect(run(144, false).gaps).toEqual(new Set([2])); // 72 fps, no 2-3 judder
  });
  it('idles at 20 fps and wakes on the next frame', () => {
    expect(Math.round(run(120, true).fps)).toBe(20);
    expect(Math.round(run(60, true).fps)).toBe(20);
    const gate = makeGate(), p = 1000 / 120;
    let i = 0;
    for (; i < 240; i++) gate(i * p, true);
    gate(i++ * p, true); // ran or not, the next active frame two vsyncs on must run
    expect(gate(++i * p, false)).toBe(true);
  });
});
