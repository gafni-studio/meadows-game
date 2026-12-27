/** v0.5.38: Pilgrim's Ascent: three zones, two rigged mobs, the quest arc, the forge and Pilgrim's gear. */
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { DB } from '../src/data/db';
import { AREAS } from '../src/world/areas';
import { groundAt, surfaceSpan, splitCount } from '../src/world/surface';
import { MOB_RIGS } from '../src/anim/clipMap';
import { rigsForArea } from '../src/anim/areaRigs';
import { dipLift } from '../src/entities/mobs/flight';
import { MOB_KIND } from '../src/data/assumptions';
import { TILE } from '../src/data/assumptions';
import * as Q from '../src/systems/Quests';
import * as P from '../src/systems/Player';
import * as Sk from '../src/systems/Skills';
import * as F from '../src/systems/Forge';
import { freshHero, talk } from './helpers';

const ZONES = ['pilgrims_road', 'sunlit_ridge', 'weeping_grotto'];

describe("v0.5.38 Pilgrim's Ascent zones", () => {
  it("Solhaven's east arch leads to the road; the road and ridge chain; the grotto hides behind the ridge's sun arch and returns", () => {
    const arch = AREAS.solhaven.secrets!.find((s) => s.id === 'spoke_east')!;
    expect(arch.to).toBe('pilgrims_road');
    expect(DB.areas.solhaven.links.east).toBe('pilgrims_road');
    expect(DB.areas.pilgrims_road.links).toEqual({ west: 'solhaven', east: 'sunlit_ridge' });
    expect(AREAS.pilgrims_road.portals.map((p) => p.dir).sort()).toEqual(['east', 'west']);
    expect(AREAS.sunlit_ridge.portals.map((p) => p.dir)).toEqual(['west']);
    const door = AREAS.sunlit_ridge.secrets!.find((s) => s.to === 'weeping_grotto')!;
    const back = AREAS.weeping_grotto.secrets!.find((s) => s.to === 'sunlit_ridge')!;
    expect(door.prop).toBe('sun_arch_ruin');
    expect([back.arriveX, back.arriveY]).toEqual([door.x, door.y]);
    expect(AREAS.weeping_grotto.portals).toEqual([]);
    expect(DB.areas.weeping_grotto.links).toEqual({});
  });
  it('kits: the road shares the Solhaven kit; the ridge and grotto have their own, every kit file exists', () => {
    expect(ZONES.map((z) => AREAS[z].kit)).toEqual(['solhaven', 'sunlit_ridge', 'weeping_grotto']);
    for (const f of ['ground_top', 'ground_fill', 'platform_mid', 'platform_under_mid', 'near']) for (const k of ['sunlit_ridge_kit', 'weeping_grotto_kit']) expect(existsSync(`public/art/${k}/${f}.png`), `${k} ${f}`).toBe(true);
    for (const f of ['pilgrims/pilgrim_waystone', 'pilgrims/sun_arch_ruin', 'pilgrims/grotto_lantern_pool']) expect(existsSync(`public/art/${f}.png`), f).toBe(true);
  });
  it('every ledge stands on a real surface, every ladder runs from a floor to a ledge, platforms follow 128 + 256n px', () => {
    for (const id of ZONES) {
      const g = AREAS[id];
      for (const p of g.platforms) { const n = (p.w * 102.4 - 128) / 256; expect(Math.abs(n - Math.round(n)), `${id} ${p.x}`).toBeLessThan(1e-6); }
      for (const c of g.climbs ?? []) {
        expect(g.platforms.some((p) => p.y === c.y1 && c.x >= p.x - 1 && c.x <= p.x + p.w + 1), `${id} ladder ${c.x} top`).toBe(true);
        expect(c.y0 === groundAt(g, c.x) || g.platforms.some((p) => p.y === c.y0 && c.x >= p.x && c.x <= p.x + p.w), `${id} ladder ${c.x} bottom`).toBe(true);
      }
      for (const s of g.secrets ?? []) expect(surfaceSpan(g, s.x, s.y ?? 0), `${id} ${s.id}`).toBeTruthy(); // flush on terrain
    }
  });
  it('listed mobs spawn, counts add up, ledge zones sit on ledges', () => {
    for (const id of ZONES) {
      for (const [m, n] of Object.entries(DB.areas[id].spawns)) {
        const zones = AREAS[id].spawnZones[m];
        expect(zones?.length, `${id} ${m}`).toBeGreaterThan(0);
        expect(splitCount(zones, n).reduce((a, b) => a + b, 0), `${id} ${m}`).toBe(n);
        for (const z of zones) if (z.y != null) expect(surfaceSpan(AREAS[id], (z.x[0] + z.x[1]) / 2, z.y), `${id} ${m} ${z.x}`).toBeTruthy();
      }
    }
    expect(Object.keys(DB.areas.pilgrims_road.spawns)).toEqual(['sun_ram']);
    expect(Object.keys(DB.areas.sunlit_ridge.spawns).sort()).toEqual(['lantern_moth', 'sun_ram']);
    expect(Object.keys(DB.areas.weeping_grotto.spawns)).toEqual(['lantern_moth']);
  });
});

describe("v0.5.38 mobs and drops", () => {
  it('both are rigs, follow the level curve, one essence family each, with generic materials and one rare each', () => {
    for (const [id, lv] of [['sun_ram', 11], ['lantern_moth', 12]] as const) {
      const m = DB.monsters[id];
      expect(MOB_RIGS[id].rig).toBe(id);
      expect(existsSync(`rigs/${id}/atlas.png`) && existsSync(`animations/${id}.json`)).toBe(true);
      expect(m.level).toBe(lv);
      expect(m.hp).toBeGreaterThanOrEqual(40 + 12 * lv);
      expect(m.attack).toBeGreaterThanOrEqual(6 + 4 * lv);
      const drops = DB.drops.filter((d) => d.monster_id === id);
      expect(drops.find((d) => d.item_id === (id === 'sun_ram' ? 'earth_crystal' : 'holy_essence'))!.drop_rate).toBeLessThanOrEqual(10);
      expect(drops.some((d) => d.item_id === 'training_scroll')).toBe(true);
      expect(drops.filter((d) => d.item_id.endsWith('_essence') && d.item_id !== 'holy_essence').map((d) => d.item_id)).toEqual([id === 'sun_ram' ? 'monster_essence' : 'spirit_essence']);
    }
    expect(rigsForArea('sunlit_ridge')).toEqual(expect.arrayContaining(['sun_ram', 'lantern_moth']));
  });
  it('the moth dips toward the ground and back, never out of reach', () => {
    expect(MOB_KIND.lantern_moth.fly && MOB_KIND.lantern_moth.dip).toBeTruthy();
    const dip = MOB_KIND.lantern_moth.dip!;
    const lifts = Array.from({ length: 200 }, (_, i) => dipLift(dip, i * 50));
    expect(Math.min(...lifts)).toBeLessThan(2);
    expect(Math.max(...lifts)).toBeGreaterThan(dip.tiles * TILE * 0.95);
    expect(Math.max(...lifts) + 0.35 * TILE).toBeLessThan(60); // high point still within the Hero's reach
  });
});

describe("v0.5.38 quests, forge and skill costs", () => {
  const welcomed = () => {
    const { p } = freshHero();
    p.level = 11;
    for (const l of ['ql_sol_welcome', 'ql_sol_bounty', 'ql_sol_forge', 'ql_sol_reagent']) p.questLog = { ...p.questLog, [l]: { step: 9, done: true } };
    return p;
  };
  it('the arc runs Kestrel, then Torin and Lyra', () => {
    const p = welcomed();
    Q.offerAll(p, true);
    expect(Q.state(p, 'ql_pa_road').step).toBe(1);
    for (const l of ['ql_pa_shards', 'ql_pa_moths']) expect(Q.state(p, l).step, l).toBe(0);
    talk(p, 'kestrel');
    for (let i = 0; i < 8; i++) Q.onKill(p, 'sun_ram');
    talk(p, 'kestrel');
    expect(Q.isDone(p, 'ql_pa_road')).toBe(true);
    Q.offerAll(p, true);
    talk(p, 'torin'); P.addItem(p, 'stone', 12); P.addItem(p, 'wool', 12); talk(p, 'torin');
    expect(Q.isDone(p, 'ql_pa_shards')).toBe(true);
    talk(p, 'lyra');
    for (let i = 0; i < 8; i++) Q.onKill(p, 'lantern_moth');
    talk(p, 'lyra');
    expect(Q.isDone(p, 'ql_pa_moths')).toBe(true);
    expect(Sk.skill('sunburst_cleave')).toBeUndefined();
  });
  it('the Lantern Pool is a hidden Lv 11+ discovery: inspect, then an offering, pays the Grotto Relic', () => {
    const { p } = freshHero();
    p.level = 10;
    Q.onInspect(p, 'grotto_pool');
    expect(Q.state(p, 'ql_pa_relic').step).toBe(0);
    p.level = 11;
    Q.onInspect(p, 'grotto_pool');
    expect(Q.state(p, 'ql_pa_relic').step).toBe(1);
    P.addItem(p, 'holy_essence', 1);
    Q.onInspect(p, 'grotto_pool');
    expect(Q.isDone(p, 'ql_pa_relic')).toBe(true);
    expect(p.inventory.grotto_relic).toBe(1);
  });
  it('skill recipes grow smoothly: Essence 5 per rank, Scroll 1-10 on basic skills, rares only from rank 5', () => {
    const cost = (id: string, r: number, item: string) => Sk.nextCost(id, r).find((c) => c.itemId === item)?.qty ?? 0;
    for (let r = 1; r <= 10; r++) {
      expect(cost('power_strike', r, 'monster_essence')).toBe(5 * r);
      expect(cost('power_strike', r, 'training_scroll')).toBe(r);
      expect(cost('earthbreaker', r, 'nature_essence')).toBe(5 * r);
      if (r < 5) expect(['earth_crystal', 'soul_shard', 'holy_essence'].some((m) => cost('earthbreaker', r, m) + cost('soul_drain', r, m) > 0)).toBe(false);
    }
    expect(Sk.nextCost('power_strike', 10).reduce((n, c) => n + (c.itemId === 'training_scroll' ? c.qty : 0), 0)).toBe(10);
  });
  it('Torin forges the forged gear only after Stone for the Forge, for materials and copper, at its level', () => {
    const p = welcomed();
    expect(F.RECIPES.map((r) => r.itemId)).toEqual(['sunstone_blade', 'sunstone_vest', 'amber_charm']);
    for (const r of F.RECIPES) expect(DB.gear[r.itemId], r.itemId).toBeTruthy();
    expect(F.craft(p, 'forge_sunstone_blade')).toMatch(/not shown/);
    p.questLog = { ...p.questLog, ql_pa_shards: { step: 2, done: true } };
    expect(F.craft(p, 'forge_sunstone_blade')).toMatch(/Copper/);
    p.coins = 500;
    for (const [m, n] of F.RECIPES[0].mats) P.addItem(p, m, n);
    expect(F.craft(p, 'forge_sunstone_blade')).toBeNull();
    expect(Object.values(p.gearItems).some((g) => g.itemId === 'sunstone_blade')).toBe(true);
    expect(p.coins).toBe(500 - F.RECIPES[0].copper);
    expect(p.inventory.earth_crystal ?? 0).toBe(0);
    p.level = 11;
    expect(F.craft(p, 'forge_amber_charm')).toMatch(/level 12/);
  });
  it('The forged gear sits above the Lv 9-10 gear, conservatively', () => {
    expect(DB.gear.sunstone_blade.weapon_damage).toBeGreaterThan(DB.gear.steel_sword.weapon_damage);
    expect(DB.gear.sunstone_blade.weapon_damage).toBeLessThanOrEqual(DB.gear.staghorn_blade.weapon_damage + 2);
    expect(DB.gear.sunstone_vest.defense).toBeGreaterThan(DB.gear.moss_woven_mantle.defense);
    expect(DB.gear.sunstone_vest.defense).toBeLessThanOrEqual(7);
  });
});
