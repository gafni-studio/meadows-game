/** v0.5.13: gear upgrades and family synergies. */
import { describe, it, expect } from 'vitest';
import * as P from '../src/systems/Player';
import * as U from '../src/systems/Upgrade';
import * as R from '../src/systems/upgradeRecipe';
import { removeItem } from '../src/systems/Player';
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
  it('v0.5.94: Lv 1 steps keep the old Copper / Essence and cap at +5', () => {
    expect([1, 2, 3, 4, 5].map((l) => R.recipeFor('wooden_sword').steps[l - 1].copper)).toEqual([20, 45, 90, 160, 260]);
    expect(R.recipeFor('wooden_sword').steps[4].lines.at(-1)).toEqual(['monster_essence', 12]);
    expect(U.stepTo(6)).toBeUndefined();
  });
  it('weapon +1 damage per level; name shows the level; always succeeds; Silver counts', () => {
    const { p } = freshHero();
    const w = give(p, 'meadow_blade');
    const before = P.attack(p);
    const plan = U.planFor(p, w)!;
    stock(p, plan.take, 0);
    p.silver = 1; // v0.5.94: Silver in the wallet pays, as in shops
    expect(U.upgrade(p, w.uid)).toBeNull();
    expect(w.upgrade).toBe(1);
    expect(p.coins + (p.silver ?? 0) * 1000).toBe(1000 - plan.copper);
    for (const id of Object.keys(plan.take)) expect(p.inventory[id] ?? 0).toBe(0);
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
  it('needs Copper and every line of the recipe', () => {
    const { p } = freshHero();
    const w = give(p, 'stone_club');
    w.upgrade = 2;
    const plan = U.planFor(p, w)!;
    expect(plan.lines.length).toBe(4); // Lv 5 +3: two commons, an uncommon, Elemental Essence
    expect(plan.lines.at(-1)!.id).toBe('elemental_essence');
    stock(p, plan.take, 5);
    expect(U.upgrade(p, w.uid)).toMatch(/Copper/);
    removeItem(p, plan.lines[0].id, 1);
    p.coins = 1000;
    expect(U.upgrade(p, w.uid)).toMatch(/Need more/);
    stock(p, { [plan.lines[0].id]: 1 }, 1000);
    expect(U.upgrade(p, w.uid)).toBeNull();
    expect(w.upgrade).toBe(3);
  });
  it('v0.5.94: every upgradeable piece has a gear level and a stable recipe of real, droppable materials', () => {
    const pool = new Set(R.materialPool().map((m) => m.id));
    for (const [id, g] of Object.entries(DB.gear)) {
      expect(g.level, id).toBeGreaterThanOrEqual(1);
      if (U.cannotUpgrade(makeGear(id, { mode: 'mid', magic: false }))) continue;
      const r = R.recipeFor(id);
      const prev: Record<string, number> = {};
      for (const s of r.steps) for (const [m, n] of s.lines) {
        if (m !== r.essence) { expect(pool.has(m), `${id}: ${m}`).toBe(true); expect(R.sourceLevel(m), `${id}: ${m}`).toBeLessThanOrEqual(g.level + 1); }
        expect(n, `${id} +${s.to} ${m}`).toBeGreaterThanOrEqual(prev[m] ?? 1); // never decreases
        prev[m] = n;
      }
    }
    expect(pool.has('metal_scrap')).toBe(false); // no drop source
    expect(pool.has('training_scroll') || pool.has('hollow_antler')).toBe(false);
  });
  it('PR #270 review: Lv 1 at or above the old counts, common lines rise every step under the cap, armor uncommons vary', () => {
    const w = R.recipeFor('wooden_sword').steps;
    [3, 4, 6, 8, 10].forEach((n, i) => expect(w[i].lines[0][1]).toBeGreaterThanOrEqual(n));
    expect(w[4].lines[1][1]).toBeGreaterThanOrEqual(6);
    const unc = new Set<string>();
    for (const id of Object.keys(DB.gear)) {
      if (U.cannotUpgrade(makeGear(id, { mode: 'mid', magic: false }))) continue;
      const r = R.recipeFor(id);
      for (const m of [r.commonA, r.commonB]) if (m) {
        const ns = r.steps.map((s) => s.lines.find(([x]) => x === m)?.[1]).filter((n): n is number => n != null);
        ns.slice(1).forEach((n, i) => expect(n, `${id} ${m}`).toBeGreaterThan(ns[i]));
        expect(Math.max(...ns)).toBeLessThanOrEqual(50);
      }
      if (r.uncommon && R.isArmor(id)) unc.add(r.uncommon);
    }
    expect(unc.size).toBeGreaterThan(1);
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
    expect(P.attackIntervalMs(p)).toBeCloseTo(base * 1.6, 3);
    expect(P.magicAttack(p)).toBeLessThanOrEqual(P.attack(p));
  });
});
