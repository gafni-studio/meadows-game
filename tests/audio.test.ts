import { describe, it, expect } from 'vitest';
import { parseSettings, fadeStep, tooSoon, DEFAULTS, FADE_MS } from '../src/systems/Sfx';

describe('v0.5.20 audio rules', () => {
  it('settings default to music 0.35 / sfx 0.6 and survive junk', () => {
    expect(parseSettings(null)).toEqual(DEFAULTS);
    expect(parseSettings('{oops')).toEqual(DEFAULTS);
    expect(parseSettings('{"muted":true,"music":0.1,"sfx":9}')).toEqual({ muted: true, music: 0.1, sfx: 1 });
  });
  it('a crossfade takes 1.5 s and a track brought back mid-fade resumes from its level', () => {
    expect(fadeStep(0, 1, FADE_MS)).toBe(1);
    expect(fadeStep(1, 0, FADE_MS / 2)).toBeCloseTo(0.5);
    expect(fadeStep(0.5, 1, FADE_MS / 2)).toBe(1);
  });
  it('the same SFX is capped at one per 50 ms', () => {
    expect(tooSoon(undefined, 10)).toBe(false);
    expect(tooSoon(100, 130)).toBe(true);
    expect(tooSoon(100, 150)).toBe(false);
  });
});
