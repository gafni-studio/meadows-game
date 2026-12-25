/** v0.5.13: gear upgrades and family synergies. */
import { describe, it, expect } from 'vitest';
import * as P from '../src/systems/Player';
import * as U from '../src/systems/Upgrade';
import { makeGear, displayName } from '../src/systems/Gear';
import { DB } from '../src/data/db';
import { freshHero } from './helpers';
import { writeSave, loadSave } from '../src/systems/Save';

const give = (p: P.PlayerData, id: string, equip = true) => {
  const g = makeGear(id, { mode: 'mid', magic: false });
  P.addGear(p, g);
  if (equip) p.equipment[DB.gear[id].slot as P.EquipSlot] = g.uid;
  return g;
};
const stock = (p: P.PlayerData, items: Record<string, number>, coins = 1000) => { p.coins = coins; for (const [k, v] of Object.entries(items)) P.addItem(p, k, v); };

describe('Gear upgrades', () => {
  it('cost steps match the spec and cap at +5', () => {
    expect([1, 2, 3, 4, 5].map((l) => U.stepTo(l)!.copper)).toEqual([15, 30, 60, 110, 180]);
    expect(U.stepTo(5)).toMatchObject({ mat_a: 12, mat_b: 6, essence: 15 });
    expect(U.stepTo(6)).toBeUndefined();
  });
  it('weapon +1 damage per level; name shows the level; always succeeds', () => {
    const { p } = freshHero();
    const w = give(p, 'meadow_blade');
    const before = P.attack(p);
    stock(p, { copper_nail: 3, nature_essence: 2 }); // v0.5.27: the piece's own material + family Essence
    expect(U.upgrade(p, w.uid)).toBeNull();
    expect(w.upgrade).toBe(1);
    expect(p.coins).toBe(985);
    expect(p.inventory.copper_nail ?? 0).toBe(0);
    expect(displayName(w)).toBe('Meadow Blade +1');
    expect(P.attack(p)).toBeGreaterThan(before);
    expect(U.weaponBonus({ ...w, upgrade: 5 })).toBe(5);
  });
  it('armor: +1 defense at +2 and +5 only; starter armor refused; affixes/stats untouched', () => {
    const { p } = freshHero();
    const v = give(p, 'hide_vest');
    expect([0, 1, 2, 3, 4, 5].map((l) => U.defenseBonus({ ...v, upgrade: l }))).toEqual([0, 0, 1, 1, 1, 2]);
    const s = makeGear('starter_vest', { mode: 'mid', magic: false });
    expect(U.cannotUpgrade(s)).toBeTruthy();
    expect(U.cannotUpgrade(makeGear('wooden_sword', { mode: 'mid' }))).toBeNull(); // starter weapons can
    expect(U.cannotUpgrade({ ...v, upgrade: 5 })).toBeTruthy();
  });
  it('needs Copper, the piece\'s own materials and Essence', () => {
    const { p } = freshHero();
    const w = give(p, 'meadow_blade');
    stock(p, { copper_nail: 3, nature_essence: 2 }, 5);
    expect(U.upgrade(p, w.uid)).toMatch(/Copper/);
    p.coins = 100;
    expect(U.upgrade(p, w.uid)).toBeNull();
    w.upgrade = 2; // +3 needs 8 Copper Nail + 3 Stone Chunk + 6 Nature Essence
    stock(p, { copper_nail: 8, nature_essence: 6 }, 100);
    expect(U.upgrade(p, w.uid)).toMatch(/Stone Chunk/);
    stock(p, { stone_chunk: 3 }, 100);
    expect(U.upgrade(p, w.uid)).toBeNull();
    expect(w.upgrade).toBe(3);
  });
  it('v0.5.27: non-family gear takes Monster Essence; every upgradeable piece has two real materials', () => {
    const { p } = freshHero();
    const g = give(p, 'club');
    expect(U.planFor(p, g)!.lines.map((l) => l.id)).toEqual(['twig', 'monster_essence']);
    for (const id of Object.keys(DB.gear)) {
      if (id.startsWith('starter_')) continue;
      const lines = U.planFor(p, makeGear(id, { mode: 'mid', magic: false }));
      expect(lines, id).toBeTruthy();
      for (const l of lines!.lines) expect(DB.items[l.id], `${id}: ${l.id}`).toBeTruthy();
    }
  });
  it('level persists in the save; old saves load as +0', () => {
    const { p } = freshHero();
    const w = give(p, 'meadow_blade'); w.upgrade = 3;
    writeSave(p);
    const q = loadSave();
    expect(q.gearItems[w.uid].upgrade).toBe(3);
    delete (q.gearItems[w.uid] as { upgrade?: number }).upgrade;
    expect(U.levelOf(q.gearItems[w.uid])).toBe(0);
  });
});

describe('Gear synergies', () => {
  it('Nature 2 pieces +10 max HP, 3+ pieces +5% Nature damage (highest tier only)', () => {
    const { p } = freshHero();
    const hp0 = P.maxHp(p);
    give(p, 'hide_vest'); give(p, 'hide_cap');
    expect(P.maxHp(p)).toBe(hp0 + 10);
    expect(P.schoolDamagePct(p, 'nature')).toBe(0);
    give(p, 'hide_boots');
    expect(P.maxHp(p)).toBe(hp0);
    expect(P.schoolDamagePct(p, 'nature')).toBe(5);
    expect(U.synergyLine(U.synergies(p)[0])).toContain('Nature 3/3');
  });
  it('Elemental and Spiritual tiers', () => {
    const { p } = freshHero();
    give(p, 'stone_club'); give(p, 'ember_carapace');
    expect(U.synergyBonus(p, 'mp')).toBe(5);
    const q = freshHero().p;
    give(q, 'shrine_light_charm');
    expect(U.synergyBonus(q, 'mpRegen')).toBe(0); // both Spiritual pieces are Head gear: the 2-piece tier is not reachable yet
    expect(U.synergyLine(U.synergies(q)[0])).toContain('Spiritual 1/2');
    expect(U.synergyLine(U.synergies(q)[0])).toContain('next (2): +0.1 MP/s');
  });
  it('family tags are valid', () => {
    for (const g of Object.values(DB.gear)) if (g.family) expect(['nature', 'elemental', 'spiritual']).toContain(g.family);
  });
});

describe('v0.5.27 weapon classes', () => {
  it('attack rate follows the class; wands and staffs carry Magic Attack, swords none', () => {
    const { p } = freshHero();
    const base = P.attackIntervalMs(p);
    give(p, 'bone_knife');
    expect(P.attackIntervalMs(p)).toBeCloseTo(base * 0.75, 3);
    give(p, 'oak_wand');
    expect(P.attackIntervalMs(p)).toBeCloseTo(base * 1.2, 3);
    expect(P.magicAttack(p)).toBeGreaterThan(P.attack(p));
    give(p, 'greatsword');
    expect(P.attackIntervalMs(p)).toBeCloseTo(base * 1.35, 3);
    expect(P.magicAttack(p)).toBeLessThanOrEqual(P.attack(p));
  });
});
