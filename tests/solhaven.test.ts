/** v0.5.37: the Sunfield rename, Solhaven (Lv 10+ city), its sealed spokes, the five rigged NPCs and the city quests. */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { DB } from '../src/data/db';
import { AREAS } from '../src/world/areas';
import { groundAt } from '../src/world/surface';
import { NPC_RIGS } from '../src/anim/clipMap';
import { rigsForArea } from '../src/anim/areaRigs';
import { gateOpen, GATE_CLOSED_MSG, SPOKES, SOLHAVEN_LEVEL } from '../src/systems/solhaven';
import { nearestStop, destinations, TRAVEL_STOPS } from '../src/systems/travel';
import * as Q from '../src/systems/Quests';
import * as P from '../src/systems/Player';
import { freshHero, talk } from './helpers';
import { HUNT, HUNT_AREA } from '../src/systems/quests/maps';
import { GATHER_AREA, QUEST_DROPS } from '../src/systems/quests/items';
import * as F from '../src/systems/Forge';

const clipsOf = (rig: string): string[] => Object.keys(JSON.parse(readFileSync(`animations/${rig}.json`, 'utf8')).clips);

describe('v0.5.37 Sunfield', () => {
  it('shows Sunfield everywhere the player reads, keeps the area id', () => {
    expect(DB.areas.meadow_town.name).toBe('Sunfield');
    expect(AREAS.meadow_town).toBeTruthy();
    const text = ['quest_dialogue', 'skill_quests', 'npcs', 'map_layout'].map((f) => readFileSync(`data/${f}.json`, 'utf8')).join('\n');
    expect(text).not.toMatch(/Meadow Town/);
  });
});

describe('v0.5.37 Solhaven gate and city', () => {
  it('the gate opens at Level 10 and says so, warmly, below it', () => {
    expect([9, 10].map(gateOpen)).toEqual([false, true]);
    expect(SOLHAVEN_LEVEL).toBe(10);
    expect(GATE_CLOSED_MSG).toMatch(/Level 10/);
  });
  it('Dirt Cave leads east to Solhaven and back, through painted gates', () => {
    expect(DB.areas.dirt_banks_east.links.east).toBe('solhaven');
    expect(DB.areas.solhaven.links.west).toBe('dirt_banks_east');
    expect(AREAS.dirt_banks_east.portals.find((p) => p.dir === 'east')?.frame).toBe('solhaven_gate');
    expect(AREAS.solhaven.portals.find((p) => p.dir === 'west')?.frame).toBe('solhaven_gate');
    for (const f of ['hall', 'forge', 'apothecary', 'house_a', 'house_b', 'gate', 'fountain', 'lamp']) expect(existsSync(`public/art/solhaven/solhaven_${f}.png`), f).toBe(true);
  });
  it('is a big safe multi-tier town with a Stash, music and a fast travel stop', () => {
    const s = AREAS.solhaven;
    expect(s.widthTiles).toBeGreaterThanOrEqual(115);
    expect(s.widthTiles).toBeLessThanOrEqual(130);
    expect(s.widthTiles).toBeGreaterThan(AREAS.meadow_town.widthTiles * 2);
    expect([s.heightTiles, s.safe, s.town, s.chest != null]).toEqual([20, true, true, true]);
    expect(Math.max(...(s.blocks ?? []).map((b) => b.h))).toBeGreaterThanOrEqual(6); // three tiers: street, plaza (3), terrace (6)
    expect(TRAVEL_STOPS).toContain('solhaven');
    expect(readFileSync('src/systems/Sfx.ts', 'utf8')).toMatch(/solhaven: 'meadow_town'/);
  });
  it('NPCs, arches and the nook stand on solid ground; ladders reach the nook', () => {
    const s = AREAS.solhaven;
    const want: Record<string, number> = { kestrel: 0, torin: 0, orion: 6, lyra: 6, keeper_tomas: 0 }; // v0.5.100: Tomas by the east stairs
    for (const n of s.npcs) expect(groundAt(s, n.x), n.id).toBe(want[n.id]);
    for (const a of s.secrets!.filter((x) => x.prop === 'solhaven_gate')) expect(groundAt(s, a.x), a.id).toBe(a.y ?? 0);
    const nook = s.secrets!.find((x) => x.id === 'solhaven_nook')!;
    const plat = s.platforms.find((p) => p.y === nook.y && nook.x >= p.x && nook.x <= p.x + p.w);
    expect(plat).toBeTruthy();
    expect(s.climbs!.some((c) => c.y1 === nook.y && c.y0 === groundAt(s, c.x) && c.x >= plat!.x && c.x <= plat!.x + plat!.w)).toBe(true);
  });
  it("four arches: Pilgrim's Ascent is open (v0.5.44), the other three sealed with lore", () => {
    const arches = AREAS.solhaven.secrets!.filter((x) => x.prop === 'solhaven_gate');
    expect(arches.map((a) => a.label).sort()).toEqual(['Highland Sanctum', "Pilgrim's Ascent", 'Skybridge Terrace', 'Sunken Catacombs']);
    for (const a of arches) {
      if (a.id === 'spoke_east') { expect(a.to).toBe('pilgrims_road'); continue; }
      expect(a.to, a.id).toBeUndefined();
      expect(SPOKES[a.id].lore.length, a.id).toBeGreaterThan(20);
    }
  });
  it('a Lv 1-9 Hero never respawns or scrolls to Solhaven; a Lv 10 Hero from Dirt Cave does', () => {
    expect(nearestStop('dirt_banks_east', 9)).not.toBe('solhaven');
    expect(nearestStop('dirt_banks_east', 10)).toBe('solhaven');
    const { p } = freshHero();
    expect(destinations(p, 'meadow_town').some((d) => d.id === 'solhaven')).toBe(false); // not visited yet
  });
});

describe('v0.5.37 rigged NPCs', () => {
  it('all five are rigged with idle and talk; the Solhaven area loads exactly them', () => {
    for (const id of ['shrine_keeper', 'orion', 'torin', 'lyra', 'kestrel']) {
      expect(NPC_RIGS[id], id).toBeTruthy();
      expect(clipsOf(id), id).toEqual(expect.arrayContaining(['idle', 'talk']));
      expect(existsSync(`rigs/${id}/atlas.png`), id).toBe(true);
    }
    expect(rigsForArea('solhaven')).toEqual(expect.arrayContaining(['orion', 'torin', 'lyra', 'kestrel']));
    expect(rigsForArea('shrine_camp')).toContain('shrine_keeper');
    for (const id of Object.keys(DB.npcs)) expect(NPC_RIGS[id], `${id} has no static sprite fallback`).toBeTruthy();
  });
  it("Lyra sells potions and Town Scrolls", () => {
    const sells = DB.shop.filter((r) => r.vendor === 'lyra' && r.role === 'sell').map((r) => r.item_id);
    expect(sells).toEqual(expect.arrayContaining(['spring_draught', 'mint_draught', 'town_scroll']));
  });
});

describe('v0.5.37 Solhaven quests', () => {
  it('nothing starts before the Hero has walked into Solhaven at Lv 10', () => {
    const { p } = freshHero();
    p.level = 10;
    Q.offerAll(p, true);
    expect(Q.state(p, 'ql_sol_welcome').step).toBe(0);
    p.questFlags = { ...p.questFlags, visited_solhaven: true };
    p.level = 9;
    Q.offerAll(p, true);
    expect(Q.state(p, 'ql_sol_welcome').step).toBe(0);
  });
  it('the welcome tour, then Torin, Lyra and Kestrel each have a quest the Hero can finish', () => {
    const { p } = freshHero();
    p.level = 10;
    p.questFlags = { ...p.questFlags, visited_solhaven: true };
    Q.offerAll(p, true);
    expect(Q.markerFor(p, 'orion')).toBe('!');
    for (const npc of ['orion', 'lyra', 'kestrel', 'orion']) talk(p, npc);
    expect(Q.isDone(p, 'ql_sol_welcome')).toBe(true);
    Q.offerAll(p, true);
    for (const l of ['ql_sol_reagent', 'ql_sol_cloaks']) expect(Q.state(p, l).step, l).toBe(1); // v0.5.101: Torin's quest waits for Lv 11
    expect(Q.state(p, 'ql_pa_hides').step).toBe(0);
    talk(p, 'lyra'); P.addItem(p, 'burr_sprig', 15);
    expect(Q.markerFor(p, 'lyra')).toBe('?');
    talk(p, 'lyra');
    expect(Q.isDone(p, 'ql_sol_reagent')).toBe(true);
    expect(p.inventory.town_scroll).toBe(3);
  });
  it('the rooftop nook is a hidden discovery: inspect starts it, an offering finishes it', () => {
    const { p } = freshHero();
    p.level = 10;
    expect(Q.journal(p).some((j) => j.line === 'ql_sol_nook')).toBe(false);
    Q.onInspect(p, 'solhaven_nook');
    expect(Q.state(p, 'ql_sol_nook').step).toBe(1);
    P.addItem(p, 'burr_sprig', 3); // v0.5.92: burrs from the Pilgrim's Road rams
    Q.onInspect(p, 'solhaven_nook');
    expect(Q.isDone(p, 'ql_sol_nook')).toBe(true);
  });
});

describe('v0.5.92 Solhaven quests are local', () => {
  const SOL = ['ql_sol_reagent:2', 'ql_sol_cloaks:2', 'ql_pa_hides:2', 'ql_pa_hawks:2', 'ql_sol_nook:1']; // v0.5.101: nine became four
  it('every Solhaven target lives in the area the tracker points at, and every gather item drops there', () => {
    for (const key of SOL) {
      const hunt = HUNT[key];
      if (hunt) for (const m of Object.keys(hunt)) expect(AREAS[HUNT_AREA[key]]?.spawnZones[m], `${key} ${m}`).toBeTruthy();
      for (const [item, area] of GATHER_AREA[key] ?? []) {
        expect(DB.items[item], item).toBeTruthy();
        const [line, st] = key.split(':');
        const d = QUEST_DROPS.find((q) => q.line === line && q.item === item && q.steps[0] <= Number(st));
        expect(d && Object.keys(d.mobs).every((m) => AREAS[area].spawnZones[m]), `${key} ${item}`).toBe(true);
      }
      expect(!!hunt || !!GATHER_AREA[key], key).toBe(true);
    }
    expect(JSON.stringify(QUEST_DROPS.filter((d) => d.mobs.ridge_hawk && d.item !== 'grotto_wick'))).toBe('[]'); // no hide from hawks
  });
  it('an accepted step beats a new offer: Orion takes the warning before he offers the welcome, and knows the Hero after', () => {
    const { p } = freshHero();
    p.level = 10;
    p.questFlags = { ...p.questFlags, visited_solhaven: true };
    p.questLog = { ...p.questLog, ql_cold_shrine: { step: 7, done: true } };
    Q.offerAll(p, true);
    talk(p, 'shrine_keeper');
    expect(Q.state(p, 'ql_sol_welcome').step).toBe(1); // offered first by row order before #255
    expect(talk(p, 'orion')).toMatch(/I am Orion.*It is what I feared/);
    expect(Q.isDone(p, 'ql_warning_east')).toBe(true);
    expect(talk(p, 'orion')).not.toMatch(/I am Orion/);
    expect(Q.state(p, 'ql_sol_welcome').step).toBe(2);
  });
  it('old saves (v0.5.92 + v0.5.101): a cut quest in progress disappears, a changed one is offered again, finished ones and the forge stay', () => {
    const { p } = freshHero();
    p.level = 11;
    delete p.questFlags.solhaven_v0591; delete p.questFlags.ridge_v0596; // an old save never had the flags
    p.questLog = { ...p.questLog, ql_sol_welcome: { step: 4, done: true }, ql_sol_bounty: { step: 2, done: false, kills: { briar_boar: 3 } }, ql_sol_forge: { step: 2, done: true }, ql_pa_hides: { step: 2, done: true }, ql_sol_embers: { step: 2, done: false }, ql_sol_cloaks: { step: 2, done: false }, ql_sol_nook: { step: 1, done: false } };
    p.pins = ['ql_sol_embers', 'ql_sol_cloaks']; p.pinSeen = ['ql_sol_embers', 'ql_sol_cloaks'];
    Q.migrateQuests(p);
    for (const l of ['ql_sol_bounty', 'ql_sol_embers']) expect(Q.state(p, l).step, l).toBe(0); // cut: gone, no tracker or journal row
    expect(Q.journal(p).some((j) => ['ql_sol_bounty', 'ql_sol_embers', 'ql_sol_forge'].includes(j.line))).toBe(false);
    expect(p.pins).toEqual([]);
    expect(Q.state(p, 'ql_sol_cloaks')).toMatchObject({ step: 1, done: false, pending: true }); // changed: offered again
    expect(Q.isDone(p, 'ql_pa_hides') && F.forgeOpen(p)).toBe(true); // the forge stays open
    expect(Q.state(p, 'ql_sol_nook').step).toBe(0);
  });
  it('a new character keeps its Solhaven progress on reload', () => {
    const { p } = freshHero();
    p.level = 11;
    p.questLog = { ...p.questLog, ql_sol_welcome: { step: 4, done: true }, ql_pa_hawks: { step: 2, done: false, kills: { ridge_hawk: 3 } } };
    Q.migrateQuests(p);
    expect(Q.state(p, 'ql_pa_hawks')).toMatchObject({ step: 2, kills: { ridge_hawk: 3 } });
  });
});
