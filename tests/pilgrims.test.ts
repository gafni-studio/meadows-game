/** v0.5.44: Pilgrim's Ascent: three zones, two rigged mobs, the quest arc, the forge and Pilgrim's gear. */
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { DB } from '../src/data/db';
import { AREAS } from '../src/world/areas';
import { groundAt, surfaceSpan, splitCount } from '../src/world/surface';
import { MOB_RIGS } from '../src/anim/clipMap';
import { rigsForArea } from '../src/anim/areaRigs';
import { MOB_KIND } from '../src/data/assumptions';
import * as Q from '../src/systems/Quests';
import * as P from '../src/systems/Player';
import * as F from '../src/systems/Forge';
import { freshHero, talk } from './helpers';

const ZONES = ['pilgrims_road', 'sunlit_ridge', 'weeping_grotto'];

describe("v0.5.44 Pilgrim's Ascent zones", () => {
  it("Solhaven's east arch leads to the road; the road and ridge chain; the grotto hides behind the ridge's sun arch and returns", () => {
    const arch = AREAS.solhaven.secrets!.find((s) => s.id === 'spoke_east')!;
    expect(arch.to).toBe('pilgrims_road');
    expect(DB.areas.solhaven.links.east).toBe('pilgrims_road');
    expect(DB.areas.pilgrims_road.links).toEqual({ west: 'solhaven', east: 'sunlit_ridge' });
    expect(AREAS.pilgrims_road.portals.map((p) => p.dir).sort()).toEqual(['east', 'west']);
    expect(AREAS.sunlit_ridge.portals.map((p) => p.dir)).toEqual(['west', 'east']); // v0.5.104: + the east exit to Windcrest Ruins
    expect(DB.areas.sunlit_ridge.links).toEqual({ west: 'pilgrims_road', east: 'windcrest_ruins' });
    const door = AREAS.sunlit_ridge.secrets!.find((s) => s.to === 'weeping_grotto')!;
    const back = AREAS.weeping_grotto.secrets!.find((s) => s.to === 'sunlit_ridge')!;
    expect(door.prop).toBe('sun_arch_ruin');
    expect([back.arriveX, back.arriveY]).toEqual([door.x, door.y]);
    expect(AREAS.weeping_grotto.portals).toEqual([]);
    expect(DB.areas.weeping_grotto.links).toEqual({});
  });
  it('kits: road and ridge share the Solhaven kit (v0.5.102), the grotto has its own; the ridge kit files stay in the repo', () => {
    expect(ZONES.map((z) => AREAS[z].kit)).toEqual(['solhaven', 'solhaven', 'weeping_grotto']);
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
    expect(Object.keys(DB.areas.sunlit_ridge.spawns).sort()).toEqual(['ridge_hawk', 'sun_ram']);
    expect(Object.keys(DB.areas.weeping_grotto.spawns)).toEqual(['ridge_hawk']);
  });
});

describe("v0.5.44 mobs and drops", () => {
  it('both are rigs, follow the level curve, drop one essence family, Training Scrolls and their junk', () => {
    for (const [id, lv, junk] of [['sun_ram', 11, 'curled_horn_flake'], ['ridge_hawk', 12, 'speckled_eggshell']] as const) {
      const m = DB.monsters[id];
      expect(MOB_RIGS[id].rig).toBe(id);
      expect(existsSync(`rigs/${id}/atlas.png`) && existsSync(`animations/${id}.json`)).toBe(true);
      expect(m.level).toBe(lv);
      expect(m.hp).toBeGreaterThanOrEqual(Math.floor((40 + 12 * lv) * 0.85)); // v0.5.53: HP -12% across the roster
      expect(m.attack).toBeGreaterThanOrEqual(6 + 4 * lv);
      const drops = DB.drops.filter((d) => d.monster_id === id);
      expect(drops.some((d) => d.item_id === 'training_scroll')).toBe(true);
      expect(drops.some((d) => d.item_id === junk), junk).toBe(true);
      expect(drops.filter((d) => d.item_id.endsWith('_essence')).map((d) => d.item_id)).toEqual(['monster_essence']);
    }
    expect(DB.monsters.sun_ram.name).toBe('Crag Ram');
    expect(DB.monsters.ridge_hawk.name).toBe('Ridge Hawk');
    expect(rigsForArea('sunlit_ridge')).toEqual(expect.arrayContaining(['sun_ram', 'ridge_hawk']));
    expect(DB.monsters.lantern_moth).toBeUndefined();
  });
  it('the hawk is a flyer (its dip is the shared flyer loop)', () => {
    expect(MOB_KIND.ridge_hawk.fly).toBe(true);
  });
});

describe("v0.5.44 quests and forge", () => {
  const welcomed = () => {
    const { p } = freshHero();
    p.level = 11;
    for (const l of ['ql_sol_welcome', 'ql_sol_reagent', 'ql_sol_cloaks']) // the side quests come first on each NPC
      p.questLog = { ...p.questLog, [l]: { step: 9, done: true } };
    return p;
  };
  it('v0.5.101: Torin and Lyra open at Lv 11 after the welcome; Hides for the Forge clears the ridge, finds the cart, opens the forge', () => {
    const p = welcomed();
    p.level = 10;
    Q.offerAll(p, true);
    for (const l of ['ql_pa_hides', 'ql_pa_hawks']) expect(Q.state(p, l).step, l).toBe(0);
    p.level = 11;
    Q.offerAll(p, true);
    talk(p, 'torin');
    expect(Q.state(p, 'ql_pa_hides').step).toBe(2);
    for (let i = 0; i < 25; i++) { Q.onKill(p, 'sun_ram'); Q.onKill(p, 'ridge_hawk'); }
    expect(Q.state(p, 'ql_pa_hides').step).toBe(3); // the hunt moves on by itself
    expect(Q.currentObjectives(p).find((o) => o.line === 'ql_pa_hides')?.hint).toBe('On Cairn Ridge');
    talk(p, 'torin'); // only "not yet"
    expect(Q.state(p, 'ql_pa_hides').step).toBe(3);
    Q.onInspect(p, 'supply_cart');
    expect(Q.markerFor(p, 'torin')).toBe('?');
    talk(p, 'torin');
    expect(Q.isDone(p, 'ql_pa_hides') && F.forgeOpen(p) && F.freeForge(p)).toBe(true);
    expect(p.inventory.metal_scrap).toBe(4);
    talk(p, 'lyra');
    for (let i = 0; i < 20; i++) Q.onKill(p, 'ridge_hawk');
    talk(p, 'lyra');
    expect(Q.isDone(p, 'ql_pa_hawks')).toBe(true);
  });
  it('the Lantern Pool is a hidden Lv 11+ discovery: inspect, then an offering, pays the Grotto Relic', () => {
    const { p } = freshHero();
    p.level = 10;
    Q.onInspect(p, 'grotto_pool');
    expect(Q.state(p, 'ql_pa_relic').step).toBe(0);
    p.level = 11;
    Q.onInspect(p, 'grotto_pool');
    expect(Q.state(p, 'ql_pa_relic').step).toBe(1);
    P.addItem(p, 'grotto_wick', 1);
    Q.onInspect(p, 'grotto_pool');
    expect(Q.isDone(p, 'ql_pa_relic')).toBe(true);
    expect(p.inventory.grotto_relic).toBe(1);
  });
  it('Torin forges the gear only after Hides for the Forge, for materials and copper, at its level', () => {
    const p = welcomed();
    expect(F.RECIPES.map((r) => r.itemId)).toEqual(['sunstone_blade', 'ramshorn_staff', 'sunstone_vest', 'amber_charm']);
    for (const r of F.RECIPES) { expect(DB.gear[r.itemId], r.itemId).toBeTruthy(); for (const [m] of r.mats) expect(DB.items[m], m).toBeTruthy(); }
    expect(F.craft(p, 'forge_sunstone_blade')).toMatch(/not shown/);
    p.questLog = { ...p.questLog, ql_pa_hides: { step: 2, done: true } };
    expect(F.craft(p, 'forge_sunstone_blade')).toMatch(/Copper/);
    p.coins = 500;
    for (const [m, n] of F.RECIPES[0].mats) P.addItem(p, m, n);
    expect(F.craft(p, 'forge_sunstone_blade')).toBeNull();
    expect(Object.values(p.gearItems).some((g) => g.itemId === 'sunstone_blade')).toBe(true);
    expect(p.coins).toBe(500 - F.RECIPES[0].copper);
    p.level = 11;
    expect(F.craft(p, 'forge_amber_charm')).toMatch(/level 12/);
    F.grantFreeForge(p); p.coins = 0; // v0.5.101: the first piece after Hides for the Forge is free, once
    expect(F.craft(p, 'forge_amber_charm')).toMatch(/level 12/);
    expect(F.craft(p, 'forge_ramshorn_staff')).toBeNull();
    expect(F.freeForge(p)).toBe(false);
    expect(F.craft(p, 'forge_ramshorn_staff')).toMatch(/Copper/);
  });
  it('The forged gear sits above the Lv 9-10 gear, conservatively', () => {
    expect(DB.gear.sunstone_blade.weapon_damage).toBeGreaterThan(DB.gear.steel_sword.weapon_damage);
    expect(DB.gear.sunstone_blade.weapon_damage).toBeLessThanOrEqual(DB.gear.staghorn_blade.weapon_damage + 2);
    expect(DB.gear.sunstone_vest.defense).toBeGreaterThan(DB.gear.moss_woven_mantle.defense);
    expect(DB.gear.sunstone_vest.defense).toBeLessThanOrEqual(7);
    expect(DB.gear.ramshorn_staff.magic_attack ?? 0).toBeGreaterThan(DB.gear.briar_staff.magic_attack ?? 0); // v0.5.101
  });
});
