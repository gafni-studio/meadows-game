import { describe, it, expect } from 'vitest';
import { COMBAT, nextChainStep, chainRecoveryMs, aimDeg, bufferable, classicCombat } from '../src/systems/combatFeel';
import controls from '../data/controls.json';

describe('v0.5.18 combat feel', () => {
  it('basic attack chains slash, slash, finisher, then restarts; a pause resets it', () => {
    expect(nextChainStep(-1, 99999, 830)).toBe(0);
    expect(nextChainStep(0, 520, 830)).toBe(1);
    expect(nextChainStep(1, 520, 830)).toBe(2);
    expect(nextChainStep(2, 830, 830)).toBe(0);
    expect(nextChainStep(1, 830 * COMBAT.chainKeepMul + 1, 830)).toBe(0);
  });
  it('hits 1 and 2 link at ~520 ms, the finisher recovers at the normal interval', () => {
    expect(chainRecoveryMs(0, 830)).toBe(520);
    expect(chainRecoveryMs(1, 830)).toBe(520);
    expect(chainRecoveryMs(2, 830)).toBe(830);
    expect(COMBAT.finisherKb).toBe(1.8);
  });
  it('Up / Down aim bolts 38 degrees; Down on the ground crouches instead', () => {
    expect(aimDeg(true, false, true)).toBe(-38);
    expect(aimDeg(false, true, false)).toBe(38);
    expect(aimDeg(false, true, true)).toBe(0);
    expect(aimDeg(true, true, false)).toBe(0);
  });
  it('a skill press within 150 ms of ready is kept, an earlier one is not', () => {
    expect(bufferable(150)).toBe(true);
    expect(bufferable(151)).toBe(false);
    expect(bufferable(0)).toBe(false);
  });
  it('keys: Z and F attack, Shift dashes, Up never jumps, no Ctrl / Alt', () => {
    const keys = (a: string) => controls.rows.find((r) => r.action === a)?.keys ?? '';
    expect(keys('basic_attack')).toMatch(/F \/ Z/);
    expect(keys('dash')).toBe('Shift');
    expect(keys('jump')).toBe('Space');
    expect(controls.rows.map((r) => String(r.keys)).join(' ')).not.toMatch(/Ctrl|Alt/);
    expect(COMBAT.dash).toMatchObject({ speed: 330, ms: 170, iframesMs: 220, cooldownMs: 550 });
    expect(classicCombat()).toBe(false);
  });
});
