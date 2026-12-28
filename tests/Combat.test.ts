/** v0.5.53: level-gap hit chance and ±10% defense per level. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { hitChance, levelDefense, computeHit, incomingDamage } from '../src/systems/Combat';
import { HIT, HIT_MONSTER } from '../src/data/assumptions';

afterEach(() => vi.restoreAllMocks());

describe('hit chance level gap', () => {
  it('player misses high-level mobs more, low-level mobs less', () => {
    const eq = hitChance(0, 0, 10, 10, HIT);
    expect(hitChance(0, 0, 10, 13, HIT)).toBeCloseTo(eq - 3 * HIT.perLevel);
    expect(hitChance(0, 0, 10, 7, HIT)).toBeGreaterThan(eq);
    expect(hitChance(0, 0, 10, 40, HIT)).toBe(HIT.min);
  });
  it('mobs miss lower-level players less and are steeper than before', () => {
    const eq = hitChance(0, 0, 10, 10, HIT_MONSTER);
    expect(hitChance(0, 0, 13, 10, HIT_MONSTER)).toBeGreaterThan(eq);
    expect(hitChance(0, 0, 7, 10, HIT_MONSTER)).toBeCloseTo(eq - 3 * HIT_MONSTER.perLevel);
    expect(HIT_MONSTER.perLevel).toBeGreaterThanOrEqual(5);
    expect(hitChance(0, 0, 1, 40, HIT_MONSTER)).toBe(HIT_MONSTER.min);
  });
});

describe('±10% defense per level', () => {
  it('defender above, equal, below the attacker', () => {
    expect(levelDefense(20, 5, 8)).toBeCloseTo(26);
    expect(levelDefense(20, 5, 5)).toBe(20);
    expect(levelDefense(20, 5, 2)).toBeCloseTo(14);
  });
  it('floors at 0 and caps at x3', () => {
    expect(levelDefense(20, 20, 5)).toBe(0);
    expect(levelDefense(20, 1, 50)).toBe(60);
  });
  it('player attacking a mob (computeHit)', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5); // roll 1.0, no crit
    const dmg = (mobLvl: number) => computeHit(100, 1, 30, 0, 0, 10, mobLvl).dmg;
    expect(dmg(10)).toBe(70);
    expect(dmg(12)).toBe(64); // def 36
    expect(dmg(8)).toBe(76);  // def 24
  });
  it('mob attacking the player (levelDefense into incomingDamage)', () => {
    const hit = (mobLvl: number) => incomingDamage(100, levelDefense(30, mobLvl, 10), 0);
    expect(hit(10)).toBe(70);
    expect(hit(12)).toBe(76); // player def 24
    expect(hit(8)).toBe(64);  // player def 36
  });
});
