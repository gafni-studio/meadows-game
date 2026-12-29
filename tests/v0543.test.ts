/** v0.5.43: Whisperwood-onward junk, the Forest Shrine altar, the Whisperwood quests, the Solhaven bridge and four side quests. */
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { DB } from '../src/data/db';
import { AREAS } from '../src/world/areas';
import * as Q from '../src/systems/Quests';
import * as P from '../src/systems/Player';
import { freshHero, talk } from './helpers';
import { wraithsHaunt } from '../src/scenes/world/coldAltar';
import { questDropsFor } from '../src/systems/quests/items';

const JUNK = ['split_chestnut_burr', 'clinging_seed_pods', 'banded_snail_shell', 'wrapped_silk_parcel', 'prayer_candle_stub',
  'curled_horn_flake', 'speckled_eggshell', 'patched_goblin_pouch', 'cracked_burial_urn', 'glazed_pottery_shard'];
const rate = (m: string, i: string) => DB.drops.find((d) => d.monster_id === m && d.item_id === i)?.drop_rate ?? 0;

describe('v0.5.43 junk drops', () => {
  it('the ten junk items are sell-only with a 64px chibi icon and a price', () => {
    for (const id of JUNK) {
      const it = DB.items[id];
      expect(it?.sellable_only, id).toBe(true);
      expect(it.sell_price, id).toBeGreaterThanOrEqual(12);
      expect(existsSync(`src/art/icons-chibi/${id}.png`), id).toBe(true);
    }
    expect(DB.items.split_chestnut_burr.sell_price).toBe(12);
    expect(DB.items.glazed_pottery_shard.sell_price).toBe(34);
  });
  it('they drop from the matching existing monsters at under 10% (v0.5.69; Shrine Wisp candle 25%, v0.5.76)', () => {
    for (const [m, i] of [['thornling', 'split_chestnut_burr'], ['old_stump', 'split_chestnut_burr'], ['moss_wolf', 'clinging_seed_pods'], ['angry_bull', 'clinging_seed_pods'],
      ['mire_toad', 'banded_snail_shell'], ['soul_silk_widow', 'wrapped_silk_parcel'], ['frost_moth', 'wrapped_silk_parcel'], ['shrine_wisp', 'prayer_candle_stub'], ['wraith', 'cracked_burial_urn']]) {
      expect(rate(m, i), `${m} ${i}`).toBeGreaterThan(0);
      // v0.5.76: the Shrine Wisp's Prayer Candle feeds two quests (5 + 1), so it drops at 20-25%
      expect(rate(m, i), `${m} ${i}`).toBeLessThanOrEqual(m === 'shrine_wisp' ? 25 : 10);
    }
  });
  it('Mire Toads drop Fiber often enough that The Drowned Hollow never stalls', () => {
    expect(rate('mire_toad', 'fiber')).toBeGreaterThanOrEqual(25);
  });
});

describe('v0.5.43 quests', () => {
  it('the Forest Shrine has the altar to inspect', () => {
    expect(AREAS.forest_shrine.secrets?.some((s) => s.id === 'cold_altar' && s.prop === 'forest_shrine_altar')).toBe(true);
    expect(existsSync('public/art/decor/forest_shrine_altar.png')).toBe(true);
  });
  it('The Cold Altar: inspect, gather, relight (3 Wraiths), then the Keeper (v0.5.74)', () => {
    const { p } = freshHero();
    p.level = 7;
    p.questFlags.visited_shrine_camp = true;
    Q.offerAll(p, true);
    expect(Q.state(p, 'ql_cold_shrine').step).toBe(1);
    expect(wraithsHaunt(p)).toBe(false);
    talk(p, 'shrine_keeper'); // 1 -> 2
    Q.onInspect(p, 'cold_altar'); // 2 -> 3
    talk(p, 'shrine_keeper'); // 3 -> 4
    expect(Q.state(p, 'ql_cold_shrine').step).toBe(4);
    Q.onInspect(p, 'cold_altar');
    expect(Q.state(p, 'ql_cold_shrine').step).toBe(4); // nothing to light it with yet
    P.addItem(p, 'shrine_wax_seal', 3); P.addItem(p, 'prayer_candle_stub', 1);
    Q.tick(p); // 4 -> 5
    expect(Q.state(p, 'ql_cold_shrine').step).toBe(5);
    talk(p, 'shrine_keeper');
    expect(Q.state(p, 'ql_cold_shrine').step).toBe(5); // the Keeper does not take them: the altar does
    Q.onInspect(p, 'cold_altar'); // 5 -> 6, wraiths may haunt
    expect(Q.state(p, 'ql_cold_shrine').step).toBe(6);
    expect(p.inventory.shrine_wax_seal ?? 0).toBe(0);
    expect(wraithsHaunt(p)).toBe(true);
    for (let i = 0; i < 3; i++) Q.onKill(p, 'wraith');
    expect(Q.state(p, 'ql_cold_shrine').step).toBe(7);
    talk(p, 'shrine_keeper');
    expect(Q.isDone(p, 'ql_cold_shrine')).toBe(true);
  });
  it('Frost Moths drop Shrine Wax Seals only on The Cold Altar steps 4-5', () => {
    const { p } = freshHero();
    p.questLog = { ql_cold_shrine: { step: 3, done: false } };
    expect(questDropsFor(p, 'frost_moth').some((d) => d[0] === 'shrine_wax_seal')).toBe(false);
    p.questLog = { ql_cold_shrine: { step: 4, done: false } };
    expect(questDropsFor(p, 'frost_moth').some((d) => d[0] === 'shrine_wax_seal')).toBe(true);
  });
  it('Silk on the Briar: six widows and two parcels, then Bramble', () => {
    const { p } = freshHero();
    p.level = 8;
    p.questLog = { ql_branches: { step: 2, done: true } };
    Q.offerAll(p, true);
    talk(p, 'bramble');
    for (let i = 0; i < 6; i++) Q.onKill(p, 'soul_silk_widow');
    P.addItem(p, 'wrapped_silk_parcel', 2);
    talk(p, 'bramble');
    expect(Q.isDone(p, 'ql_silk_veil')).toBe(true);
  });
  it('Carry the Warning East: the Keeper, then Elder Orion', () => {
    const { p } = freshHero();
    p.level = 10;
    p.questLog = { ql_cold_shrine: { step: 2, done: true } };
    Q.offerAll(p, true);
    talk(p, 'shrine_keeper');
    talk(p, 'orion');
    expect(Q.isDone(p, 'ql_warning_east')).toBe(true);
  });
  it('the three Solhaven side quests open at their area levels and finish (v0.5.91: local rams and hawks)', () => {
    const { p } = freshHero();
    p.level = 10;
    p.questLog = { ql_sol_welcome: { step: 4, done: true } };
    Q.offerAll(p, true);
    expect(Q.state(p, 'ql_sol_cloaks').step).toBe(1);
    for (const l of ['ql_sol_lamps', 'ql_sol_embers']) expect(Q.state(p, l).step, l).toBe(0); // Cairn Ridge quests wait for Lv 11
    p.level = 11;
    p.questLog = { ...p.questLog, ql_pa_hides: { step: 2, done: true }, ql_pa_hawks: { step: 2, done: true } };
    Q.offerAll(p, true);
    for (const [line, npc] of [['ql_sol_cloaks', 'kestrel'], ['ql_sol_lamps', 'torin'], ['ql_sol_embers', 'lyra']]) {
      expect(Q.state(p, line).step, line).toBe(1);
      for (let i = 0; i < 4 && Q.state(p, line).step < 2; i++) talk(p, npc); // an NPC with several quests answers one per talk
      expect(Q.state(p, line).step, line).toBe(2);
    }
    const finish = (line: string, npc: string) => { for (let i = 0; i < 4 && !Q.isDone(p, line); i++) talk(p, npc); };
    P.addItem(p, 'clean_wool', 8);
    finish('ql_sol_cloaks', 'kestrel');
    P.addItem(p, 'supple_ramhide', 4);
    finish('ql_sol_lamps', 'torin');
    for (let i = 0; i < 6; i++) Q.onKill(p, 'sun_ram');
    for (let i = 0; i < 8; i++) Q.onKill(p, 'ridge_hawk');
    finish('ql_sol_embers', 'lyra');
    for (const l of ['ql_sol_cloaks', 'ql_sol_lamps', 'ql_sol_embers']) expect(Q.isDone(p, l), l).toBe(true);
  });
});
