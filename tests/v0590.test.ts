/** v0.5.90 (issue #251): Searing Slash (single target, id kept), Soul Crush numbers, Spirit Attack 1.0 per SPI. */
import { describe, it, expect } from 'vitest';
import { DB } from '../src/data/db';
import { ASSUME } from '../src/data/assumptions';
import * as Sk from '../src/systems/Skills';
import * as P from '../src/systems/Player';
import { writeSave, loadSave } from '../src/systems/Save';
import { pickSearingTarget } from '../src/scenes/world/searingTarget';

describe('v0.5.90 balance', () => {
  it('Searing Slash hits one target: the nearest live enemy in front and in reach', () => {
    const m = (x: number, alive = true) => ({ x, y: 0, halfW: 10, alive });
    const near = m(60), far = m(100), behind = m(-50), out = m(200), dead = m(30, false);
    expect(pickSearingTarget([far, behind, near, out, dead], 0, 0, 1)).toBe(near);
    expect(pickSearingTarget([far, behind, near], 0, 0, -1)).toBe(behind);
    expect(pickSearingTarget([out, behind], 0, 0, 1)).toBeNull();
    const s = DB.skills.flame_cleave;
    expect([s.name, s.mp_cost, s.duration_s, ASSUME.cooldownMs.flame_cleave]).toEqual(['Searing Slash', 18, 3, 2600]);
    expect([1, 2, 3, 4, 5].map((r) => Sk.damageMul('flame_cleave', r))).toEqual([1.8, 1.9, 2, 2.1, 2.2]);
  });
  it('Soul Crush 221/229.5/238/246.5/255%, 2.88 s', () => {
    expect([1, 2, 3, 4, 5].map((r) => Sk.damageMul('soul_crush', r))).toEqual([2.21, 2.295, 2.38, 2.465, 2.55]);
    expect(ASSUME.cooldownMs.soul_crush).toBe(2880);
    expect(Sk.rankPreview('soul_crush', 1)).toBe('221% → 229.5% damage');
  });
  it('Spirit Attack = floor(attack x 0.6) + SPI', () => {
    const p = P.newPlayer();
    p.stats.SPI = 7;
    expect(P.spiritAttack(p)).toBe(Math.floor(P.attack(p) * 0.6) + 7);
  });
  it('an old save keeps its flame_cleave ranks and bar slot', () => {
    const p = P.newPlayer();
    p.skillRanks = { ...p.skillRanks, power_strike: 1, earthbreaker: 1, flame_cleave: 4 };
    p.skillBar = ['power_strike', 'flame_cleave', null, null, null, null, null];
    writeSave(p);
    const q = loadSave();
    expect(q.skillRanks.flame_cleave).toBe(4);
    expect(q.skillBar).toContain('flame_cleave');
  });
});
