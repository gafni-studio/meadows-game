/** v0.5.43: Whisperwood-onward junk, the Forest Shrine altar, the Whisperwood quests, the Solhaven bridge and four side quests. */
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { DB } from '../src/data/db';
import { AREAS } from '../src/world/areas';
import * as Q from '../src/systems/Quests';
import * as P from '../src/systems/Player';
import { freshHero, talk } from './helpers';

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
  it('they drop from the matching existing monsters at under 10% (v0.5.69)', () => {
    for (const [m, i] of [['thornling', 'split_chestnut_burr'], ['old_stump', 'split_chestnut_burr'], ['moss_wolf', 'clinging_seed_pods'], ['angry_bull', 'clinging_seed_pods'],
      ['mire_toad', 'banded_snail_shell'], ['soul_silk_widow', 'wrapped_silk_parcel'], ['frost_moth', 'wrapped_silk_parcel'], ['shrine_wisp', 'prayer_candle_stub'], ['wraith', 'cracked_burial_urn']]) {
      expect(rate(m, i), `${m} ${i}`).toBeGreaterThan(0);
      expect(rate(m, i), `${m} ${i}`).toBeLessThanOrEqual(10);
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
  it('The Cold Shrine: the altar and six Wraiths in either order, then the Keeper', () => {
    const { p } = freshHero();
    p.level = 8;
    p.questLog = { ql_shrine_word: { step: 3, done: true } };
    Q.offerAll(p, true);
    expect(Q.state(p, 'ql_cold_shrine').step).toBe(1);
    for (let i = 0; i < 6; i++) Q.onKill(p, 'wraith');
    expect(Q.state(p, 'ql_cold_shrine').step).toBe(1); // the altar is still uninspected
    Q.onInspect(p, 'cold_altar');
    expect(Q.state(p, 'ql_cold_shrine').step).toBe(2);
    talk(p, 'shrine_keeper');
    expect(Q.isDone(p, 'ql_cold_shrine')).toBe(true);
  });
  it('hunt hints name the preferred area, and the Keeper notes cleared wraiths', () => {
    const { p } = freshHero();
    p.level = 8;
    p.questLog = { ql_shrine_word: { step: 3, done: true } };
    Q.offerAll(p, true);
    expect(Q.currentObjectives(p).find((o) => o.line === 'ql_cold_shrine')?.hint).toBe('Hunt in Forest Shrine');
    for (let i = 0; i < 6; i++) Q.onKill(p, 'wraith');
    expect(Q.state(p, 'ql_cold_shrine').step).toBe(1);
    const said = talk(p, 'shrine_keeper');
    expect(said).not.toContain('altar first');
    expect(said).toContain('altar');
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
  it('the three Solhaven side quests open after the welcome and finish', () => {
    const { p } = freshHero();
    p.level = 10;
    p.questLog = { ql_sol_welcome: { step: 4, done: true } };
    Q.offerAll(p, true);
    for (const [line, npc] of [['ql_sol_cloaks', 'kestrel'], ['ql_sol_lamps', 'torin'], ['ql_sol_embers', 'lyra']]) {
      expect(Q.state(p, line).step, line).toBe(1);
      for (let i = 0; i < 4 && Q.state(p, line).step < 2; i++) talk(p, npc); // an NPC with several quests answers one per talk
      expect(Q.state(p, line).step, line).toBe(2);
    }
    const finish = (line: string, npc: string) => { for (let i = 0; i < 4 && !Q.isDone(p, line); i++) talk(p, npc); };
    P.addItem(p, 'clean_wool', 8); P.addItem(p, 'boar_pelt', 8); P.addItem(p, 'tough_hide', 2);
    finish('ql_sol_cloaks', 'kestrel');
    P.addItem(p, 'lamp_flint', 4); P.addItem(p, 'forge_stone', 8);
    finish('ql_sol_lamps', 'torin');
    for (let i = 0; i < 10; i++) Q.onKill(p, 'ember_beetle');
    finish('ql_sol_embers', 'lyra');
    for (const l of ['ql_sol_cloaks', 'ql_sol_lamps', 'ql_sol_embers']) expect(Q.isDone(p, l), l).toBe(true);
  });
});
