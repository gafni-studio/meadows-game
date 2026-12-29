/** Game rules that are easy to break silently: stats, slots, loot, recipes, passives. */
import { describe, it, expect } from 'vitest';
import { xpToNext, DB } from '../src/data/db';
import { AREAS, AREA_ALIAS } from '../src/world/areas';
import { splitCount, surfaceSpan, groundAt, zoneBounds, spawnHeight } from '../src/world/surface';
import * as P from '../src/systems/Player';
import * as Sk from '../src/systems/Skills';
import * as Bar from '../src/systems/Bar';
import * as Kb from '../src/systems/Keybinds';
import { rollDrops, MAX_STACK_PER_KILL } from '../src/systems/Loot';
import * as Pa from '../src/systems/Passives';
import { affinityOf, incomingDamage } from '../src/systems/Combat';
import { makeGear } from '../src/systems/Gear';
import { freshHero } from './helpers';
import { isTwoHanded, ATTACK_RATE } from '../src/systems/weaponClass';
import { nearestStop } from '../src/systems/travel';
import { ASSUME } from '../src/data/assumptions';
import { readFileSync } from 'node:fs';
import { writeSave, loadSave } from '../src/systems/Save';

describe('Hero stats', () => {
  it('HP is 100 + 7 per level + 2 per STR', () => {
    const { p } = freshHero();
    expect(P.maxHp(p)).toBe(100);
    p.level = 5; expect(P.maxHp(p)).toBe(128);
    p.level = 10; expect(P.maxHp(p)).toBe(163);
    p.level = 1; p.stats.STR = 3; expect(P.maxHp(p)).toBe(106);
  });
  it('XP: levels 1-3 unchanged, x2.5 from level 4 (v0.5.12)', () => {
    expect([1, 2, 3, 4, 5, 10].map(xpToNext)).toEqual([70, 173, 298, 600, 1000, 19000]);
    expect([7, 8, 9, 11, 12, 13, 14].map(xpToNext)).toEqual([4500, 7000, 12000, 29000, 43000, 62000, 88000]); // v0.5.63
    expect(xpToNext(15)).toBeGreaterThan(xpToNext(14)); expect(xpToNext(30)).toBeGreaterThan(xpToNext(15)); // v0.5.66: no drop after Lv 14
  });
  it('magic attack scales with INT, attack with STR, and never the other way (v0.2.9)', () => {
    const { p } = freshHero();
    const a0 = P.attack(p), m0 = P.magicAttack(p);
    p.stats.INT = 4;
    expect([P.attack(p), P.magicAttack(p)]).toEqual([a0, m0 + 2]);
    p.stats.INT = 0; p.stats.STR = 4;
    expect([P.attack(p), P.magicAttack(p)]).toEqual([a0 + 2, m0]);
  });
  it('a fresh Hero starts with the Club, 10 × 1.10', () => {
    const { p } = freshHero();
    const w = p.gearItems[p.equipment.weapon!];
    expect([w.itemId, w.weaponDamage, w.statMultiplier]).toEqual(['club', 10, 1.1]);
  });
  it('v0.4.9: a fresh Hero wears the five Starter pieces; an older save gets them once, only in empty slots', () => {
    const { p } = freshHero();
    const id = (q: P.PlayerData, s: P.EquipSlot) => q.gearItems[q.equipment[s]!]?.itemId;
    expect(P.EQUIP_SLOTS.filter((s) => s !== 'weapon').map((s) => id(p, s)))
      .toEqual(['starter_bandana', 'starter_vest', 'starter_pants', 'starter_gloves', 'starter_boots']);
    const old = P.newPlayer();
    old.starterGear = false;
    for (const s of ['head', 'torso', 'legs'] as const) delete old.equipment[s];
    const cap = makeGear('leather_cap', { mode: 'mid', magic: false });
    old.gearItems[cap.uid] = cap; old.equipment.head = cap.uid;
    P.giveStarterGear(old);
    expect([id(old, 'head'), id(old, 'torso'), id(old, 'legs')]).toEqual(['leather_cap', 'starter_vest', 'starter_pants']);
    P.unequip(old, 'torso'); P.giveStarterGear(old);
    expect(id(old, 'torso')).toBeUndefined();
  });
});

describe('equip slots (v0.2.7 / v0.2.9)', () => {
  it('v0.5.45: a new Hero starts with empty consumable slots; Jump is a rebindable key', () => {
    const { p } = freshHero();
    expect(Bar.barOf(p).slice(5)).toEqual([null, null]);
    expect(Kb.BIND_ROWS.some((r) => r.action === 'jump')).toBe(true);
    expect(Kb.keyNameOf({ code: 'Space' })).toBe('SPACE');
    expect(Kb.keyLabel(Kb.bindOf('jump'))).toBe('Space');
  });
  it('attacks 0-2, buffs 3-4, consumables 5-6; the wrong slot is refused with a hint', () => {
    const { p } = freshHero();
    expect(Bar.assignBar(p, 0, 'rage')).toMatch(/Buffs go in the buff slots/);
    expect(Bar.assignBar(p, 4, 'power_strike')).toMatch(/Attacks go in the attack slots/);
    expect(Bar.assignBar(p, 0, 'meadow_dew')).toMatch(/Potions go in the consumable slots/);
    expect(Bar.assignBar(p, 4, 'rage')).toBeNull();
    expect(Bar.assignBar(p, 3, 'mana_shield')).toBeNull();
    expect(Bar.assignBar(p, 3, 'power_strike')).toMatch(/Attacks go in/); // v0.5.26: slot 3 is a buff now
    expect(Bar.assignBar(p, 1, 'magic_bolt')).toBeNull();
  });
  it('a saved bar with skills in the wrong slots is sorted on load', () => {
    const { p } = freshHero();
    p.skillBar = ['rage', 'mana_shield', 'meadow_dew', 'power_strike', 'power_strike', 'magic_bolt', 'clear_dew', 'dig_in'];
    Bar.migrateBar(p);
    p.skillBar.forEach((id, i) => { if (id) expect(Bar.idGroup(id), `${id} in slot ${i}`).toBe(Bar.slotGroup(i)); });
  });
  it('an old six-slot bar becomes the grouped seven-slot bar', () => {
    const { p } = freshHero();
    p.skillBar = ['power_strike', 'rage', null, null, 'meadow_dew', 'clear_dew'];
    Bar.migrateBar(p);
    expect(p.skillBar).toEqual(['power_strike', null, null, 'rage', null, 'meadow_dew', 'clear_dew']);
  });
  it('v0.5.26: an eight-slot bar drops its 4th attack slot (that skill is unslotted)', () => {
    const { p } = freshHero();
    p.skillBar = ['power_strike', null, null, 'magic_bolt', 'rage', 'mana_shield', 'meadow_dew', 'clear_dew'];
    Bar.migrateBar(p);
    expect(p.skillBar).toEqual(['power_strike', null, null, 'rage', 'mana_shield', 'meadow_dew', 'clear_dew']);
  });
  it('v0.5.26: keybinds default to F / A S D / 1 2 / Q W / Shift; a taken key is swapped', () => {
    const b = Kb.getBinds();
    expect([b.attack, b.skill1, b.skill2, b.skill3, b.skill4, b.skill5, b.skill6, b.skill7, b.dash]).toEqual(['F', 'A', 'S', 'D', 'ONE', 'TWO', 'Q', 'W', 'SHIFT']);
    Kb.setBind('skill1', 'S');
    expect([Kb.bindOf('skill1'), Kb.bindOf('skill2')]).toEqual(['S', 'A']);
    Kb.resetBinds();
    expect(Kb.bindOf('skill1')).toBe('A');
    expect(Kb.keyNameOf({ code: 'KeyE' })).toBeNull(); // menu key
    expect(Kb.keyNameOf({ code: 'Digit3' })).toBe('THREE');
  });
});

describe('Paths', () => {
  it('a skill needs the previous one; no level gate', () => {
    const { p } = freshHero();
    p.questLog = { ql_crack: { step: 4, done: true } };
    expect(Sk.unlockStatus(p, Sk.skill('root_lash')!).reason).toMatch(/Learn Thorn Volley first/); // v0.5.39: Root Lash is a Magician skill
    p.skillRanks.thorn_volley = 1;
    p.stats.INT = 5; // v0.5.84: Root Lash's attribute gate (early = 5)
    expect(Sk.unlockStatus(p, Sk.skill('root_lash')!).ok).toBe(true);
  });
  it('recipes are explicit per rank (no 1.6× scaling)', () => {
    expect(Sk.nextCost('power_strike', 2)).toEqual(expect.arrayContaining([{ itemId: 'monster_essence', qty: 32 }, { itemId: 'leather_scrap', qty: 10 }])); // v0.5.39 locked recipe
  });

});

describe('combat', () => {
  it('v0.5.33 affinity: plant/bug mobs weak to Elemental, elemental mobs immune to it but not weak to Nature, basic beasts neutral', () => {
    expect(affinityOf('field_mouse', 'elemental')).toBe('normal');
    for (const id of ['spark_bug', 'thornling', 'soul_silk_widow', 'old_stump']) expect(affinityOf(id, 'elemental')).toBe('weak');
    expect(affinityOf('earth_sprite', 'elemental')).toBe('immune');
    expect(affinityOf('cinderback', 'elemental')).toBe('immune');
    expect(affinityOf('earth_sprite', 'nature')).toBe('normal');
    expect(affinityOf('earth_sprite', 'basic')).toBe('normal');
  });
});

describe('loot', () => {
  it(`no kill ever drops more than ${MAX_STACK_PER_KILL} of one item except Copper`, () => {
    let maxCopper = 0;
    for (const mob of ['field_mouse', 'wool_sheep', 'crow', 'boar', 'angry_bull', 'burrow_mole', 'earth_sprite', 'ember_beetle', 'spark_bug', 'old_stump']) {
      for (let i = 0; i < 400; i++) {
        for (const d of rollDrops(mob)) {
          if (d.itemId === 'copper_coin') maxCopper = Math.max(maxCopper, d.qty);
          else expect(d.qty, `${mob} ${d.itemId}`).toBeLessThanOrEqual(MAX_STACK_PER_KILL);
        }
      }
    }
    expect(maxCopper).toBeGreaterThan(3); // Copper is exempt
  });
  it('v0.3.1 ranges: level 1-3 mobs never drop a stack of 3 except Feather; their scrolls are at least 12%', () => {
    for (const r of DB.drops.filter((d) => ['field_mouse', 'wool_sheep', 'crow'].includes(d.monster_id) && d.item_id !== 'copper_coin' && d.item_id !== 'feather')) {
      expect(r.max_qty, `${r.monster_id} ${r.item_id}`).toBeLessThanOrEqual(2);
      if (r.item_id === 'training_scroll') expect(r.drop_rate).toBeGreaterThanOrEqual(12);
    }
  });
});

describe('the split Meadows and Whisperwood (v0.3.0)', () => {
  const HALVES: Record<string, string[]> = {
    sunny_pasture: ['wool_sheep', 'crow', 'boar'],
    meadow_west: ['field_mouse', 'wool_sheep', 'crow'],
    meadow_east: ['crow', 'wool_sheep', 'boar', 'angry_bull'],
    dirt_banks_west: ['burrow_mole', 'earth_sprite'],
    dirt_banks_east: ['ember_beetle', 'spark_bug', 'earth_sprite'],
    whisperwood: ['wisp', 'thornling', 'moss_lurker'], // v0.5.34: the Stag has its own room (stag_hollow); v0.5.63: the bog and toads moved to the Veil Glade
  };
  it('every half has its listed mobs and no others, each with a place to spawn', () => {
    for (const [id, mobs] of Object.entries(HALVES)) {
      expect(Object.keys(DB.areas[id].spawns).sort(), id).toEqual([...mobs].sort());
      for (const m of mobs) {
        expect(AREAS[id].spawnZones[m]?.length, `${id} ${m}`).toBeGreaterThan(0);
        expect(splitCount(AREAS[id].spawnZones[m], DB.areas[id].spawns[m]).reduce((a, b) => a + b, 0), `${id} ${m} count`).toBe(DB.areas[id].spawns[m]);
      }
    }
  });
  it('v0.4.2: kit platforms follow the 128 + 256n px width rule; kit areas are Meadow West, Town and East', () => {
    for (const id of ['meadow_west', 'meadow_east']) for (const p of AREAS[id].platforms) { const n = (p.w * 102.4 - 128) / 256; expect(Math.abs(n - Math.round(n)), `${id} ${p.x}`).toBeLessThan(1e-6); }
    expect(['meadow_west', 'meadow_town', 'meadow_east'].map((id) => AREAS[id].kit)).toEqual(['meadow_west', 'meadow_town', 'meadow_east']);
  });
  it('v0.5.6: Pasture ledges are 640 px and Pasture and Whisperwood use their own kits', () => {
    expect(AREAS.sunny_pasture.platforms.map((p) => p.w * 102.4)).toEqual([640, 640]);
    expect([AREAS.sunny_pasture.kit, AREAS.whisperwood.kit]).toEqual(['sunny_pasture', 'whisperwood']);
  });
  it('v0.5.5: both Dirt Banks halves use the dirt_banks kit; hops (<= 3 tiles) are the only short platforms', () => {
    expect(['dirt_banks_west', 'dirt_banks_east'].map((id) => AREAS[id].kit)).toEqual(['dirt_banks', 'dirt_banks']);
  });
  it('v0.5.5: every Banks West step up is within the jump apex (hop -> shelf stays jumpable)', () => {
    const apex = (370 * 370) / (2 * 1300);
    const ps = [...AREAS.dirt_banks_west.platforms].sort((a, b) => a.y - b.y);
    expect(ps[0].y * 32).toBeLessThan(apex); // ground -> hop
    expect((3 - 1.5) * 32).toBeLessThan(apex); // hop -> shelf
  });
  it('v0.3.1 order: Sunny Pasture, Meadow West, town, Meadow East (Whisperwood north), Banks West, Banks East', () => {
    expect(DB.areas.sunny_pasture.links).toEqual({ east: 'meadow_west' });
    expect(DB.areas.meadow_west.links).toMatchObject({ west: 'sunny_pasture', east: 'meadow_town' });
    expect(DB.areas.meadow_town.links).toMatchObject({ west: 'meadow_west', east: 'meadow_east' });
    expect(DB.areas.meadow_east.links).toMatchObject({ west: 'meadow_town', east: 'dirt_banks_west', north: 'whisperwood' });
    expect(DB.areas.dirt_banks_west.links).toMatchObject({ west: 'meadow_east', east: 'dirt_banks_east' });
    expect(DB.areas.whisperwood.links.south).toBe('meadow_east');
    for (const id of Object.keys(HALVES)) for (const pt of AREAS[id].portals) expect(DB.areas[id].links[pt.dir], `${id} ${pt.dir}`).toBeTruthy();
  });
  it('Sunny Pasture has no climbing, Meadow West ladders, Town none; every other half has reachable upper levels', () => {
    expect(AREAS.meadow_west.climbs!.map((c) => c.kind)).toContain('ladder'); // v0.5.36: ladders + a rope
    expect(AREAS.meadow_town.climbs ?? []).toEqual([]);
    expect(AREAS.meadow_town.platforms).toEqual([]);
    expect(AREAS.sunny_pasture.climbs ?? []).toEqual([]);
    for (const id of ['meadow_west', 'meadow_east', 'dirt_banks_west', 'dirt_banks_east', 'whisperwood']) {
      const g = AREAS[id];
      expect(g.climbs!.length, id).toBeGreaterThan(0);
      // every climb ends on something to stand on, at both ends
      for (const c of g.climbs!) {
        expect(surfaceSpan(g, c.x, c.y1) ?? g.platforms.find((p) => p.y === c.y1 && c.x >= p.x - 1 && c.x <= p.x + p.w + 1), `${id} climb at ${c.x} top`).toBeTruthy();
        expect(c.y0 === 0 || surfaceSpan(g, c.x, c.y0) || g.platforms.some((p) => p.y === c.y0 && c.x >= p.x && c.x <= p.x + p.w), `${id} climb at ${c.x} bottom`).toBeTruthy();
      }
    }
  });
  it('ledge spawns stand on a real ledge', () => {
    for (const [id, g] of Object.entries(AREAS)) for (const [m, zones] of Object.entries(g.spawnZones)) for (const z of zones) {
      if (z.y == null) continue;
      expect(surfaceSpan(g, (z.x[0] + z.x[1]) / 2, z.y), `${id} ${m} at ${z.x} y${z.y}`).toBeTruthy();
    }
  });
  it('ground spawns stand on the hill under them, not the base ground (v0.3.1 crow fix)', () => {
    const g = AREAS.meadow_east;
    const b = zoneBounds(g, { x: [57, 70] });
    expect(b.y).toBeUndefined();
    expect(spawnHeight(g, 60, b.y)).toBe(1.5);
    expect(spawnHeight(g, 60, 6)).toBe(6);
  });
  it('old saves in Dirt Banks land in the matching half', () => {
    expect(AREA_ALIAS).toEqual({ dirt_banks: 'dirt_banks_west', charred_glade: 'veil_glade', meadow_shrine: 'forest_shrine' });
    for (const [old, now] of Object.entries(AREA_ALIAS)) {
      const p = P.newPlayer();
      p.area = old;
      writeSave(p);
      expect(loadSave().area).toBe(now);
    }
  });
  it('a save stuck at intro step 7 with 0 unspent points loads as itself, not a new player', () => {
    const p = P.newPlayer();
    p.level = 3; p.coins = 77; p.unspent = 0; p.area = 'meadow_town';
    p.questFlags = { ...p.questFlags, intro_v031: true, intro_v0510: true };
    p.questLog = { ql_intro: { step: 7, done: false } };
    writeSave(p);
    const q = loadSave();
    expect(q.level).toBe(3);
    expect(q.coins).toBeGreaterThanOrEqual(77);
    expect(q.questLog!.ql_intro.step).toBe(8);
  });
  it('Whisperwood mobs: Thornling weak to Elemental, the Wisp to Nature, nothing immune', () => {
    expect(affinityOf('thornling', 'elemental')).toBe('weak');
    expect(affinityOf('wisp', 'nature')).toBe('weak');
    for (const id of ['wisp', 'thornling', 'moss_lurker', 'mire_toad', 'hollow_stag']) for (const s of ['basic', 'nature', 'elemental'] as const) expect(affinityOf(id, s)).not.toBe('immune');
  });
});

describe('v0.5.0 movement', () => {
  it('the jump still clears the highest single hop (a 2-tile ledge) but is lower than before', async () => {
    const { ASSUME, TILE } = await import('../src/data/assumptions');
    const apex = (ASSUME.jumpVelocity ** 2) / (2 * ASSUME.gravity);
    let rise = 0;
    for (const a of Object.values(AREAS)) for (const p of a.platforms) {
      // standing height under the ledge's left edge: the ledge is jumped onto from the ground or a block below it
      const under = (a.blocks ?? []).filter((b) => p.x >= b.x && p.x < b.x + b.w).reduce((m, b) => Math.max(m, b.h), 0);
      if ((a.climbs ?? []).some((c) => c.x >= p.x && c.x <= p.x + p.w)) continue; // a ladder serves it: not a jump-only hop
      if (p.y - under <= 2.01) rise = Math.max(rise, p.y - under);
    }
    expect(apex).toBeGreaterThan(rise * TILE + 3);
    expect(apex).toBeLessThan(435 ** 2 / (2 * ASSUME.gravity));
    // v0.5.2: every ladder-free hop is at most 1.5 tiles, and the jump is ~25% lower than v0.5.0's (apex 425^2 / 2g)
    expect(rise).toBeLessThanOrEqual(1.5);
    expect(apex).toBeLessThan(0.78 * (425 ** 2 / (2 * ASSUME.gravity)));
    expect(ASSUME.playerSpeed).toBeCloseTo(148 * 0.75, 0);
  });
});

describe('v0.5.2 hero motion and labels', () => {
  it('only Sunfield and Solhaven are towns (walk 78 px/s); the skill sheets hit on frame 3', async () => {
    const { ASSUME } = await import('../src/data/assumptions');
    const { SHEETS } = await import('../src/systems/fxChibi');
    expect(Object.entries(AREAS).filter(([, a]) => a.town).map(([k]) => k)).toEqual(['meadow_town', 'solhaven']);
    expect(ASSUME.townSpeed).toBe(78);
    expect(SHEETS.earthbreaker_v2.frames).toBe(8);
    expect(2 * SHEETS.root_lash_v2.frameMs).toBe(110);
  });
});

import { registerKill, bonusPct, resetStreak, STREAK } from '../src/systems/Streak';
describe('kill streak (v0.5.10)', () => {
  it('starts at 3 kills inside the window, caps, and resets after a gap', () => {
    resetStreak();
    expect([registerKill(1000), registerKill(2000), registerKill(3000)].map(bonusPct)).toEqual([0, 0, STREAK.pctPerKill]);
    let n = 0; for (let t = 4000; t < 20000; t += 1000) n = registerKill(t);
    expect(bonusPct(n)).toBe(STREAK.capPct);
    expect(registerKill(20000 + STREAK.windowMs + 1)).toBe(1);
  });
});

describe('v0.5.53 Hunter tree (was Meditation and Hunting)', () => {
  const hero = () => { const p = P.newPlayer(); p.passiveRanks = {}; return p; };
  it('Hunter nodes train instantly (v0.5.65: no timer)', () => {
    const p = hero();
    p.passiveUnlock = { hunting: true };
    p.coins = 9999;
    for (const [id, n] of Object.entries({ stone: 99, wood: 99, nature_essence: 99, elemental_essence: 99, fur: 99, feather: 99, fiber: 99, soul_shard: 99, spirit_essence: 999, dust: 999, metal_scrap: 99, bone: 99, sharp_tooth: 99, rune_stone: 99 })) p.inventory[id] = n;
    p.passiveRanks = { hunters_luck: 1 }; // v0.5.89: the root comes first
    expect(Pa.startUpgrade(p, 'nature_eff_drops')).toBeNull();
    expect(Pa.rankOf(p, 'nature_eff_drops')).toBe(1);
    expect(p.huntUpgrade).toBeUndefined();
    p.passiveRanks.elemental_eff_drops = 1;
    expect(Pa.startUpgrade(p, 'spiritual_eff_drops')).toBeNull();
    expect(Pa.liveNodes().map((n) => n.id)).toEqual(['hunters_luck', 'nature_eff_drops', 'elemental_eff_drops', 'spiritual_eff_drops', 'light_footed', 'spot_weakness', 'hunters_spirit']); // v0.5.84, v0.5.89
  });
  it("v0.5.89: Hunter's Luck is the root; a node needs the previous one on its path, learned ranks keep working", () => {
    const p = hero();
    p.passiveUnlock = { hunting: true };
    expect(Pa.lockReason(p, 'hunters_luck')).toBeNull();
    expect(Pa.lockReason(p, 'nature_eff_drops')).toBe("Learn Hunter's Luck first");
    expect(Pa.lockReason(p, 'light_footed')).toBe("Learn Hunter's Luck first");
    p.passiveRanks = { hunters_luck: 1 };
    expect(Pa.lockReason(p, 'nature_eff_drops')).toBeNull();
    expect(Pa.lockReason(p, 'elemental_eff_drops')).toMatch(/^Learn Nature/);
    // an old save trained Spiritual Tracking without Elemental Tracking: it keeps its ranks and works, only training waits
    const old = hero();
    old.passiveUnlock = { hunting: true };
    old.passiveRanks = { spiritual_eff_drops: 3 };
    Pa.migratePassives(old);
    expect(Pa.rankOf(old, 'spiritual_eff_drops')).toBe(3);
    expect(Pa.activeRank(old, 'spiritual_eff_drops')).toBe(3);
    expect(Pa.startUpgrade(old, 'spiritual_eff_drops')).toMatch(/first$/);
  });
  it('locks: the Hunter tree needs ql_hunt_3; the bonuses are +4% and +2% per rank', () => {
    const p = hero();
    expect(Pa.nodeUnlocked(p, 'hunters_luck')).toBe(false);
    p.questLog = { ql_mist: { step: 3, done: true } };
    expect(Pa.nodeUnlocked(p, 'hunters_luck')).toBe(false); // v0.5.29: Wren's hunt, not ql_mist, opens Hunting
    p.questLog.ql_hunt_3 = { step: 2, done: true };
    expect(Pa.nodeUnlocked(p, 'hunters_luck')).toBe(true);
    expect(Pa.nodeUnlocked(p, 'nature_prod')).toBe(false); // Meditation is gone
    p.passiveRanks = { nature_eff_drops: 10, hunters_luck: 10 };
    expect(Pa.dropMulFor(p, 'nature_essence')).toBeCloseTo(1.4);
    expect(Pa.dropMulFor(p, 'elemental_essence')).toBe(1);
    expect(Pa.luckChance(p)).toBeCloseTo(0.2);
  });
  it('old saves: Meditation ranks and clock are dropped, a running Meditation upgrade is refunded, Hunting keeps its ranks', () => {
    const p = hero();
    p.passiveRanks = { nature_prod: 2, elemental_prod: 1, elemental_eff_drops: 1 };
    p.passiveFrac = { nature_prod: 0.5 };
    p.passiveUpgrade = { nodeId: 'nature_prod', targetRank: 3, startedAt: 0, doneAt: 1 };
    const stone = p.inventory.stone ?? 0;
    Pa.migratePassives(p);
    expect(p.passiveRanks).toEqual({ elemental_eff_drops: 1 });
    expect(p.passiveUpgrade).toBeUndefined();
    expect(p.inventory.stone ?? 0).toBeGreaterThanOrEqual(stone);
    expect(p.passiveUnlock).toEqual({ hunting: true });
    Pa.migratePassives(p); // idempotent
    expect(p.passiveRanks).toEqual({ elemental_eff_drops: 1 });
    const q = hero();
    q.passiveUpgrade = { nodeId: 'nature_eff_drops', targetRank: 1, startedAt: 0, doneAt: 1 };
    Pa.migratePassives(q);
    expect(q.huntUpgrade?.nodeId).toBe('nature_eff_drops');
    expect(q.passiveUpgrade).toBeUndefined();
  });
  it("Hunter's Luck at rank 10 gives about 20% bonus rolls", () => {
    const p = hero();
    p.passiveRanks = { hunters_luck: 10 };
    let bonus = 0;
    for (let i = 0; i < 2000; i++) if (rollDrops('field_mouse', 1, p).some((d) => d.bonus)) bonus++;
    expect(bonus).toBeGreaterThan(2000 * 0.1);
    expect(bonus).toBeLessThan(2000 * 0.3);
  });
});

describe('v0.5.12 Unique gear', () => {
  const uniques = Object.values(DB.gear).filter((g) => g.unique);
  it('ten uniques, each with an item, an existing icon and one drop row', async () => {
    const { iconUrl } = await import('../src/art/sprites');
    expect(uniques.length).toBe(17); // v0.5.34: + Antler Crown, Staghorn Blade; v0.5.36: + three secret-quest rewards; v0.5.101: + Wayfarer's Coat; v0.5.104: + Beacon Charm
    for (const g of uniques) {
      expect(DB.items[g.item_id]).toBeTruthy();
      expect(iconUrl(g.item_id)).toMatch(/^data:image\/png/);
      const quest = ['lantern_circlet', 'glowlight_mantle', 'wardens_grip', 'wayfarers_coat', 'beacon_charm'].includes(g.item_id); // v0.5.36: quest rewards, no drop row
      expect(DB.drops.filter((d) => d.item_id === g.item_id).length).toBe(quest ? 0 : 1);
    }
  });
  it('uniques never roll magic, even when forced', () => {
    expect(makeGear('antler_greatclub', { magic: true }).magic).toBe(false);
    for (let i = 0; i < 300; i++) expect(makeGear('mole_claw_knife').magic).toBe(false);
  });
  it('bonuses reach crit, max HP, DEF, MP regen and school damage', () => {
    const p = P.newPlayer();
    const base = { crit: P.critChance(p), hp: P.maxHp(p), def: P.defense(p), reg: P.mpRegenPerSec(p) };
    const put = (id: string) => { const g = makeGear(id); p.gearItems[g.uid] = g; p.equipment[DB.gear[id].slot as P.EquipSlot] = g.uid; };
    put('mole_claw_knife'); put('mire_hide_boots'); put('ember_carapace'); put('wisp_thread_cowl');
    expect(P.critChance(p)).toBeCloseTo(base.crit + 3);
    expect(P.maxHp(p)).toBe(base.hp + 20 + 10); // v0.5.13: +10 from the 2-piece Nature synergy (knife + boots)
    expect(P.defense(p)).toBe(base.def + 3 + DB.gear.ember_carapace.defense + DB.gear.mire_hide_boots.defense + DB.gear.wisp_thread_cowl.defense);
    expect(P.mpRegenPerSec(p)).toBeCloseTo(base.reg + 0.4);
    expect(P.schoolDamagePct(p, 'elemental')).toBe(8);
    expect(P.schoolDamagePct(p, 'nature')).toBe(0);
  });
});

describe('v0.5.14 tuning and console', async () => {

  const { whatDrops, itemsInfo } = await import('../src/systems/consoleInfo');
  const rate = (m: string, i: string) => DB.drops.find((d) => d.monster_id === m && d.item_id === i)?.drop_rate;
  it('Field Mouse hp 25, fur 20%; Wool Sheep wool 50% and no fur', () => {
    expect(DB.monsters.field_mouse.hp).toBe(22); // v0.5.53: -12%
    expect(rate('field_mouse', 'fur')).toBe(20);
    expect(rate('wool_sheep', 'wool')).toBe(50);
    expect(rate('wool_sheep', 'fur')).toBeUndefined();
  });
  it('whatdrops lists a monster by partial name; items lists categories and names', () => {
    expect(whatDrops('mouse')).toMatch(/Fur\s+20%/);
    expect(whatDrops('zzz')).toMatch(/No monster/);
    expect(itemsInfo('')).toMatch(/material/);
    expect(itemsInfo('material')).toMatch(/Wood/);
  });
});

describe('Incoming damage by level difference (v0.5.21)', () => {
  it('keeps flat defense subtraction unchanged at equal or higher mob level', () => {
    expect(incomingDamage(20, 8, 0, 5, 5)).toBe(12);
    expect(incomingDamage(20, 25, 0, 5, 5)).toBe(1);
    expect(incomingDamage(20, 8, 0, 6, 5)).toBe(12);
  });
  it('1-2 levels below: raises minimum damage floor to 35-40% of mob attack', () => {
    expect(incomingDamage(20, 30, 0, 4, 5)).toBe(8);  // 1 below -> 40% floor
    expect(incomingDamage(20, 30, 0, 3, 5)).toBe(7);  // 2 below -> 35% floor
    expect(incomingDamage(20, 5, 0, 4, 5)).toBe(15);  // flat subtraction still wins when above floor
  });
  it('tapers down and returns to the 1-damage floor at 5+ levels below', () => {
    expect(incomingDamage(20, 30, 0, 2, 5)).toBe(5);  // 3 below -> 25%
    expect(incomingDamage(20, 30, 0, 1, 5)).toBe(3);  // 4 below -> 15%
    expect(incomingDamage(20, 30, 0, 1, 6)).toBe(1);  // 5+ below -> 1-damage floor
  });
});

describe('v0.5.21c economy', () => {
  it('skill training never costs copper_coin', () => {
    for (const id of Object.keys(DB.skills)) for (let r = 1; r <= 10; r++) expect(Sk.nextCost(id, r).some((c) => c.itemId === 'copper_coin')).toBe(false);
  });
  it('v0.5.94: gear sells for half its gear-level value; upgrade, magic and unique premiums scale with level', async () => {
    const { vendorBuyPrice, gearValue } = await import('../src/data/db');
    const V = await import('../src/data/gearValue');
    const base = vendorBuyPrice('meadow_blade')!;
    const mk = (o: object) => ({ upgrade: 0, magic: false, affixes: [] as unknown[], ...o });
    expect(base).toBe(Math.floor(gearValue('meadow_blade')! / 2));
    expect(vendorBuyPrice('meadow_blade', mk({ upgrade: 3 }))).toBe(base + 3 * V.upgradeBonus(3));
    expect(V.upgradeBonus(1)).toBeLessThan(20); // below the Copper the step cost
    expect(vendorBuyPrice('meadow_blade', mk({ magic: true, affixes: [1, 2] }))).toBe(base + V.magicPremium(3, 2));
    expect(vendorBuyPrice('moss_woven_mantle', mk({}))).toBe(Math.floor(gearValue('moss_woven_mantle')! / 2) + V.uniquePremium(7));
    expect(vendorBuyPrice('starter_vest')).toBe(1); // token price
  });
  it('PR #270 review: forged gear never sells for more than its forge Copper; shop prices are clean numbers', async () => {
    const { vendorBuyPrice, gearValue, forgeCopper } = await import('../src/data/db');
    const { RECIPES } = await import('../src/systems/Forge');
    for (const r of RECIPES) {
      expect(vendorBuyPrice(r.itemId), r.itemId).toBeLessThanOrEqual(Math.floor(r.copper / 2));
      expect(vendorBuyPrice(r.itemId, { upgrade: 0, magic: true, affixes: [1, 2] }), r.itemId).toBeLessThanOrEqual(r.copper);
      expect(forgeCopper(r.itemId)).toBe(r.copper);
    }
    for (const id of Object.keys(DB.gear)) { const v = gearValue(id)!; if (v > 2) expect(v % 5, id).toBe(0); }
  });
  it('v0.5.75: Rage is +15/20/24/27/30% attack and a fixed -10% defense', () => {
    expect(Sk.RAGE_ATK_PCT).toEqual([10, 12, 14, 16, 18]);
    expect(Sk.RAGE_DEF_PCT).toBe(10);
  });
});

describe('v0.5.29 Whisperwood Camp, Briar Trail, Shrine Camp', () => {
  it('the camps are reached on foot in a chain, and the camps are safe', async () => {
    const { destinations } = await import('../src/systems/travel');
    expect(DB.areas.whisperwood.links.east).toBe('whisperwood_camp');
    expect(DB.areas.whisperwood_camp.links).toMatchObject({ west: 'whisperwood', east: 'briar_trail' });
    expect(DB.areas.briar_trail.links).toMatchObject({ west: 'whisperwood_camp', east: 'stag_hollow' });
    expect(DB.areas.shrine_camp.links).toEqual({ west: 'veil_glade', east: 'forest_shrine' }); // v0.5.63
    expect(AREAS.whisperwood_camp.safe && AREAS.shrine_camp.safe && !AREAS.briar_trail.safe).toBe(true);
    for (const id of ['whisperwood', 'whisperwood_camp', 'briar_trail', 'shrine_camp']) for (const pt of AREAS[id].portals) expect(DB.areas[id].links[pt.dir], `${id} ${pt.dir}`).toBeTruthy();
    expect(AREAS.whisperwood_camp.npcs.map((n) => n.id).sort()).toEqual(['bramble', 'wren']);
    expect(AREAS.whisperwood.npcs).toEqual([]);
    expect(Object.keys(DB.areas.briar_trail.spawns).sort()).toEqual(['briar_boar', 'soul_silk_widow', 'wraith']); // v0.5.63
    for (const m of Object.keys(DB.areas.briar_trail.spawns)) expect(AREAS.briar_trail.spawnZones[m]?.length, m).toBeGreaterThan(0);
    // fast travel: only to places already visited
    const p = P.newPlayer();
    expect(destinations(p, 'meadow_town').map((d) => d.id)).toEqual([]);
    p.questFlags.visited_shrine_camp = true;
    expect(destinations(p, 'meadow_town').map((d) => d.id)).toEqual(['shrine_camp']);
    expect(destinations(p, 'shrine_camp').map((d) => d.id)).toEqual(['meadow_town']);
  });
  it('Bramble sells the Leather set at about 200c; Mara never does; any vendor buys it back at half (issue #237)', async () => {
    const { shopPrice, vendorBuyPrice } = await import('../src/data/db');
    for (const id of ['leather_cap', 'leather_vest', 'leather_pants', 'leather_gloves', 'leather_boots']) {
      expect(shopPrice(id, 'bramble'), id).toBe({ leather_vest: 380, leather_pants: 280, leather_cap: 220 }[id] ?? 200); // v0.5.94: gear-level value
      expect(shopPrice(id), id).toBeNull();
      expect(vendorBuyPrice(id), id).toBe(shopPrice(id, 'bramble')! / 2);
    }
  });
  it('the new mobs follow the level curve', () => {
    for (const [id, lv] of [['moss_wolf', 7], ['soul_silk_widow', 8], ['briar_boar', 9], ['wraith', 10]] as const) {
      const m = DB.monsters[id];
      expect(m.level).toBe(lv);
      expect(m.hp).toBeGreaterThanOrEqual(Math.floor((40 + 12 * lv) * 0.85)); // v0.5.53: HP -12% across the roster
      expect(m.attack).toBeGreaterThanOrEqual(6 + 4 * lv);
    }
  });
});

const dropTable: { monster_id: string; item_id: string; drop_rate: number }[] = JSON.parse(readFileSync('data/drop_tables.json', 'utf8')).rows;
const shopRows: { item_id: string; vendor?: string }[] = JSON.parse(readFileSync('data/npc_shop.json', 'utf8')).rows;
describe('v0.5.33', () => {
  const FAM = ['monster_essence', 'nature_essence', 'elemental_essence', 'spirit_essence'];
  it('every mob drops exactly one essence family; Cave Bug has no shards', () => {
    const by: Record<string, Set<string>> = {};
    for (const r of dropTable) if (FAM.includes(r.item_id)) (by[r.monster_id] ??= new Set()).add(r.item_id);
    for (const [m, s] of Object.entries(by)) expect(s.size, m).toBe(1);
    expect([...by.spark_bug]).toEqual(['nature_essence']);
    expect(dropTable.filter((r) => r.monster_id === 'spark_bug' && r.item_id.endsWith('_shard')).map((r) => [r.item_id, r.drop_rate])).toEqual([['lightning_shard', 4.5]]); // v0.5.54: 4.5% (was a 1% teaser)
    expect(DB.monsters.spark_bug.name).toBe('Cave Bug');
  });
  it('stone rates, Cinderback, Searing Slash numbers', () => {
    const rate = (m: string, i: string) => dropTable.find((r) => r.monster_id === m && r.item_id === i)?.drop_rate;
    expect(rate('earth_sprite', 'stone')).toBe(40);
    expect(rate('burrow_mole', 'stone')).toBe(30);
    expect([DB.monsters.cinderback.level, DB.monsters.cinderback.hp, DB.monsters.cinderback.attack]).toEqual([6, 422, 68]);
    expect([DB.skills.flame_cleave.damage_multiplier, DB.skills.flame_cleave.mp_cost, ASSUME.cooldownMs.flame_cleave]).toEqual([1.8, 18, 2600]);
  });
  it('Double Axe is a drop, not in Mara\'s shop; Town Scroll at both vendors', () => {
    expect(shopRows.some((r: { item_id: string }) => r.item_id === 'double_axe')).toBe(false);
    expect(dropTable.some((r) => r.item_id === 'double_axe')).toBe(true);
    for (const v of [undefined, 'bramble']) expect(shopRows.some((r: { item_id: string; vendor?: string }) => r.item_id === 'town_scroll' && r.vendor === v)).toBe(true);
  });
  it('two-handers: slower, smash only, slower skills; nearest stop; bag cap', () => {
    expect(isTwoHanded('greatsword') && isTwoHanded('double_axe') && !isTwoHanded('steel_sword')).toBe(true);
    expect(ATTACK_RATE.greatsword).toBeGreaterThanOrEqual(1.55);
    expect(nearestStop('briar_trail')).toBe('whisperwood_camp');
    expect(nearestStop('meadow_west')).toBe('meadow_town');
    const p = P.newPlayer();
    for (let i = 0; i < 40; i++) p.inventory[`x${i}`] = 1;
    expect(P.canCarry(p, 'x3')).toBe(true);
    expect(P.canCarry(p, 'new_item')).toBe(false);
    expect(P.canCarry(p, 'copper_coin')).toBe(true);
  });
});

describe('v0.5.34', () => {
  it('the four fire / ash mobs are gone; the forest roster is all rigs', async () => {
    const { MOB_RIGS, NPC_RIGS } = await import('../src/anim/clipMap');
    for (const id of ['ember_hound', 'ash_golem', 'bark_crawler', 'cinder_wisp']) expect(DB.monsters[id], id).toBeUndefined();
    for (const id of ['moss_wolf', 'briar_boar', 'soul_silk_widow', 'wraith']) expect(MOB_RIGS[id], id).toBeTruthy();
    expect(NPC_RIGS.bramble.height).toBe(150);
    for (const a of ['briar_trail', 'veil_glade']) for (const m of Object.keys(DB.areas[a].spawns)) expect(AREAS[a].spawnZones[m]?.length, `${a} ${m}`).toBeGreaterThan(0);
    expect(Object.keys(DB.areas.veil_glade.spawns).sort()).toEqual(['mire_toad', 'moss_wolf', 'shrine_wisp']); // v0.5.63; v0.5.74: Shrine Wisps
    expect(AREAS.charred_glade).toBeUndefined();
  });
  it('Hollow Stag: own room off the camp, 10 min respawn, guaranteed Spirit Essence + 25-99 Copper, no second essence', () => {
    expect(DB.monsters.hollow_stag.respawn_s).toBe(600);
    expect(DB.areas.briar_trail.links.east).toBe('stag_hollow'); // v0.5.63
    expect(AREAS.stag_hollow.bossShrine?.boss).toBe('hollow_stag');
    expect(AREAS.stag_hollow.spawnZones.hollow_stag?.length).toBeGreaterThan(0);
    const t = dropTable.filter((r) => r.monster_id === 'hollow_stag') as (typeof dropTable[number] & { min_qty: number; max_qty: number })[];
    const cu = t.find((r) => r.item_id === 'copper_coin')!;
    expect([cu.drop_rate, cu.min_qty, cu.max_qty]).toEqual([100, 25, 99]);
    expect(t.find((r) => r.item_id === 'spirit_essence')!.drop_rate).toBe(100);
    expect(t.some((r) => r.item_id === 'nature_essence')).toBe(false);
    for (const id of ['antler_crown', 'staghorn_blade']) expect(DB.gear[id].unique, id).toBe(true);
    for (const id of ['magic_sword', 'quarterstaff']) { expect(DB.gear[id].weapon_damage, id).toBeGreaterThan(0); expect(DB.gear[id].magic_attack, id).toBeGreaterThan(0); }
  });
  it('camp fixes: a Stash, Whisperwood spawns spread over five thornling and four toad zones', () => {
    expect(AREAS.whisperwood_camp.chest).toBeTruthy();
    expect(AREAS.whisperwood.spawnZones.thornling.length).toBe(6); // v0.5.69 // v0.5.63: entrance, 2 on the upper tier, east end
    expect(AREAS.whisperwood.spawnZones.mire_toad).toBeUndefined();
    expect(AREAS.whisperwood.water).toBeUndefined();
  });
  it('Spirit skills: Soul Drain, Soul Crush, Spirit Flow (no Spirit Bolt / Soul Ritual)', () => {
    for (const id of ['soul_drain', 'soul_crush', 'spirit_flow']) { expect(DB.skills[id].branch, id).toBe('spiritual'); expect(DB.skills[id].scaling_stat, id).toBe('SPI'); }
    expect(DB.skills.spirit_flow.type).toBe('buff');
    expect(DB.skills.spirit_flow.duration_s).toBe(60);
    expect(DB.skills.spirit_bolt).toBeUndefined();
    expect(DB.skills.soul_ritual).toBeUndefined();
    const p = P.newPlayer();
    const base = P.spiritAttack(p);
    p.stats.SPI += 6;
    expect(P.spiritAttack(p)).toBe(base + 6); // v0.5.90: 1.0 per SPI (issue #240 had floor(SPI / 2))
    expect(Sk.spiritFlow(1)).toEqual({ regenMul: 1.5, dmgPct: 15 }); // v0.5.84: no MP per kill
    expect(Sk.spiritFlow(5)).toEqual({ regenMul: 1.9, dmgPct: 20 });
  });
});

describe('v0.5.36 hidden zones', () => {
  it('Hollow Oak and Ruined Arch open hidden zones that return to them; no portal rings, no links', () => {
    for (const [from, hid, back] of [['meadow_east', 'sunlit_hollow', 'hollow_oak'], ['briar_trail', 'canopy_sanctum', 'ruined_arch']] as const) {
      const entry = AREAS[from].secrets!.find((s) => s.to === hid)!;
      expect(entry.prop, from).toBe(back);
      const exit = AREAS[hid].secrets!.find((s) => s.to === from)!;
      expect(exit.prop, hid).toBe(back);
      expect(AREAS[hid].portals).toEqual([]);
      expect(DB.areas[hid].links).toEqual({});
      for (const s of [entry, exit]) { // the return lands within reach of the landmark, on a surface
        const g = AREAS[s.to!], x = s.arriveX!;
        expect(surfaceSpan(g, x, s.arriveY ?? groundAt(g, x)) ?? g.platforms.find((p) => p.y === s.arriveY && x >= p.x && x <= p.x + p.w), `${s.id} arrives`).toBeTruthy();
      }
      for (const s of AREAS[hid].secrets!) expect(surfaceSpan(AREAS[hid], s.x, s.y ?? groundAt(AREAS[hid], s.x)) ?? AREAS[hid].platforms.find((p) => p.y === s.y && s.x >= p.x && s.x <= p.x + p.w), s.id).toBeTruthy();
    }
    expect(AREAS.canopy_sanctum.secrets!.some((s) => s.prop === 'lantern_shrine' && !s.to)).toBe(true);
  });
  it('hidden zones list their mobs, each with a place to spawn; the rare Golden Sheep is one', () => {
    for (const id of ['sunlit_hollow', 'canopy_sanctum']) for (const m of Object.keys(DB.areas[id].spawns)) expect(AREAS[id].spawnZones[m]?.length, `${id} ${m}`).toBeGreaterThan(0);
    expect(DB.areas.sunlit_hollow.spawns.golden_sheep).toBe(1);
    expect(DB.monsters.golden_sheep.respawn_s).toBe(300);
    expect(DB.monsters.golden_sheep.hp).toBeGreaterThan(DB.monsters.wool_shoulder.hp); // v0.5.49
  });
  it('Meadow West and Briar Trail are multi-tier now', () => {
    for (const id of ['meadow_west', 'briar_trail']) {
      expect(AREAS[id].blocks!.length, id).toBeGreaterThan(2);
      expect(new Set([...AREAS[id].platforms.map((p) => p.y), ...AREAS[id].blocks!.map((b) => b.h)]).size, id).toBeGreaterThan(3); // distinct heights
    }
  });
});

describe('v0.5.39 Forest Shrine', () => {
  it('v0.5.63: Veil Glade <-> Shrine Camp <-> Forest Shrine, Briar Trail <-> Stag Hollow; the Forest Shrine has Frost Moth + 2 Wraiths, no Old Stump', () => {
    expect(DB.areas.veil_glade.links.east).toBe('shrine_camp');
    expect(DB.areas.forest_shrine.links).toEqual({ west: 'shrine_camp' });
    expect(DB.areas.stag_hollow.links).toEqual({ west: 'briar_trail' });
    expect(AREAS.veil_glade.water?.[0].lift).toBeLessThan(28);
    expect(DB.areas.meadow_shrine).toBeUndefined();
    expect(DB.areas.forest_shrine.name).toBe('Forest Shrine');
    expect(Object.keys(DB.areas.forest_shrine.spawns).sort()).toEqual(['frost_moth', 'wraith']);
    expect(DB.areas.forest_shrine.spawns.wraith).toBe(2);
    for (const id of ['veil_glade', 'shrine_camp', 'forest_shrine', 'briar_trail', 'stag_hollow', 'whisperwood_camp']) for (const pt of AREAS[id].portals) expect(DB.areas[id].links[pt.dir], `${id} ${pt.dir}`).toBeTruthy();
    for (const id of ['veil_glade', 'forest_shrine', 'briar_trail', 'canopy_sanctum']) for (const m of Object.keys(DB.areas[id].spawns)) expect(splitCount(AREAS[id].spawnZones[m], DB.areas[id].spawns[m]).reduce((a, b) => a + b, 0), `${id} ${m}`).toBe(DB.areas[id].spawns[m]);
  });
});
