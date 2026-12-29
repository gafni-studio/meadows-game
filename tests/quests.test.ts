/**
 * Quest flows, simulated in Node: the same functions the game calls, without a browser.
 * A new quest or step should get one short case here.
 */
import { describe, it, expect } from 'vitest';
import * as Q from '../src/systems/Quests';
import * as P from '../src/systems/Player';
import { freshHero, talk, step, MATERIALS, bagOf } from './helpers';
import { tab, DB } from '../src/data/db';
import { makeGear } from '../src/systems/Gear';
import { COLLECT } from '../src/systems/quests/maps';
import { questWants } from '../src/systems/quests/wants';
import { questDropsFor } from '../src/systems/quests/items';

/** Play Welcome to Sunfield to the end the way a player would. */
function playIntro(p: P.PlayerData) {
  talk(p, 'pell');
  talk(p, 'mara');
  Q.onAction(p, 'buy', 'strawberry');
  talk(p, 'mara');
  Q.onAction(p, 'eat_berry', 5);
  talk(p, 'calden'); // v0.5.27: step 6 is Calden, not Ila
  Q.onAction(p, 'spend_point');
  talk(p, 'calden');
}

function playWarrior(p: P.PlayerData) {
  talk(p, 'calden');
  for (let i = 0; i < 3; i++) Q.onDummyHit(p);
  talk(p, 'calden');
  for (let i = 0; i < 5; i++) Q.onKill(p, 'field_mouse');
  P.addItem(p, 'mouse_pelt', 10);
  talk(p, 'calden');
}

describe('a fresh Hero', () => {
  it('sees only Welcome to Sunfield, with Pell marked', () => {
    const { p } = freshHero();
    expect(Object.keys(p.questLog!)).toEqual(['ql_intro']);
    expect(Q.markerFor(p, 'pell')).toBe('!');
    expect(Q.journal(p).map((e) => e.line)).toEqual(['ql_intro']);
  });

  it('walks the intro chain: tiny gifts, no materials, ends with its XP and the completion', () => {
    const { p, rewards } = freshHero();
    const before = bagOf(p);
    playIntro(p);
    expect(step(p, 'ql_intro').done).toBe(true);
    for (const m of MATERIALS) expect(p.inventory[m] ?? 0, m).toBe(before[m] ?? 0);
    const gifts = rewards.filter((r) => !r.final).map((r) => r.rows.join());
    expect(gifts).toEqual(['5 Copper', '2× Blueberry', '5× Meadow Dew', '5× Clear Dew', '2× Strawberry']); // v0.5.10: eight steps
    const done = rewards.find((r) => r.final)!;
    expect(done.name).toBe('Welcome to Sunfield');
    expect(done.rows).toEqual(['30 XP']);
    expect(Q.isActive(p, 'ql_warrior')).toBe(true);
  });

  it('v0.3.1: Mara slaps for 18 HP after the strawberry (never lethal); the chain never mentions the chest', () => {
    const { p } = freshHero();
    talk(p, 'pell');
    talk(p, 'mara');
    const hp = p.hp;
    Q.onAction(p, 'buy', 'strawberry');
    expect(p.hp).toBe(hp); // v0.5.24: no slap on the purchase, it lands with her line
    Q.talk(p, 'mara')!.onPage!(0);
    expect(p.hp).toBe(hp - Q.MARA_SLAP);
    expect(Q.MARA_SLAP).toBe(18);
    const low = freshHero().p;
    talk(low, 'pell'); talk(low, 'mara');
    low.hp = 5;
    Q.onAction(low, 'buy', 'strawberry');
    Q.talk(low, 'mara')!.onPage!(0);
    expect(low.hp).toBe(1);
    for (const r of tab<{ line_id: string; objective: string }>('skill_quests').filter((q) => q.line_id === 'ql_intro')) expect(r.objective).not.toMatch(/chest/i);
  });

  it('an old save partway through the intro moves past the removed chest steps', () => {
    const { p } = freshHero();
    p.questLog = { ql_intro: { step: 9, done: false } };
    p.questFlags = {};
    Q.migrateQuests(p);
    expect(step(p, 'ql_intro').step).toBe(7); // 9 -> 8 (v0.3.1) -> 7 (v0.5.10)
  });

  it('v0.5.10: an old save at the removed Tamsin step lands on the point step', () => {
    const { p } = freshHero();
    p.questLog = { ql_intro: { step: 8, done: false } };
    p.questFlags = { intro_v031: true };
    Q.migrateQuests(p);
    expect(step(p, 'ql_intro').step).toBe(7);
  });

  it('cannot skip ahead: an action out of turn does nothing', () => {
    const { p } = freshHero();
    Q.onAction(p, 'buy', 'strawberry');
    Q.onAction(p, 'spend_point');
    expect(step(p, 'ql_intro').step).toBe(1);
  });
});

describe('Path of the Warrior and Path of the Magician', () => {
  it('Warrior: post, mice, Twig; reveals the tree and opens Power Strike training (not granted)', () => {
    const { p, rewards } = freshHero();
    playIntro(p);
    expect(Q.pathRevealed(p, 'warrior')).toBe(false);
    talk(p, 'calden');
    expect(step(p, 'ql_warrior').step).toBe(2);
    for (let i = 0; i < 3; i++) Q.onDummyHit(p);
    talk(p, 'calden');
    for (let i = 0; i < 5; i++) Q.onKill(p, 'field_mouse');
    expect(step(p, 'ql_warrior').step).toBe(5);
    expect(Q.markerFor(p, 'calden')).toBe(null); // no Twig yet
    P.addItem(p, 'mouse_pelt', 10);
    expect(Q.markerFor(p, 'calden')).toBe('?');
    talk(p, 'calden');
    expect(step(p, 'ql_warrior').done).toBe(true);
    expect(p.inventory.fur ?? 0).toBe(0);
    expect(p.skillRanks.power_strike ?? 0).toBe(0);
    expect(Q.pathRevealed(p, 'warrior')).toBe(true);
    expect(rewards.at(-1)!.rows).toEqual(['75 XP', '30 Copper', 'Warrior Path revealed', 'Power Strike training is now open']);
  });

  it('Magician: appears once Power Strike is trained; wool and feathers; reveals the Magician tree', () => {
    const { p, rewards } = freshHero();
    playIntro(p);
    playWarrior(p);
    Q.tick(p);
    expect(Q.isActive(p, 'ql_magician')).toBe(false);
    p.skillRanks.power_strike = 1;
    Q.tick(p);
    expect(Q.markerFor(p, 'tamsin')).toBe('!');
    talk(p, 'tamsin');
    P.addItem(p, 'clean_wool', 6); P.addItem(p, 'crow_quill', 4);
    Q.tick(p);
    expect(Q.markerFor(p, 'tamsin')).toBe('?');
    talk(p, 'tamsin');
    expect(Q.pathRevealed(p, 'magician')).toBe(true);
    expect(rewards.at(-1)!.rows).toEqual(['60 XP', '30 Copper', '5× Clear Dew', 'Magician Path revealed', 'Magic Bolt training is now open']);
  });
});

describe('quests appear gradually (v0.2.9)', () => {
  const at = (p: P.PlayerData, level: number) => { p.level = level; Q.offerAll(p, true); return Object.entries(p.questLog!).filter(([, s]) => !s.done).map(([l]) => l).sort(); };
  it('by level and by the quests before them', () => {
    const { p } = freshHero();
    playIntro(p);
    playWarrior(p);
    expect(at(p, 2)).toEqual([]);
    expect(at(p, 3)).toEqual(['ql_dirt_path', 'ql_warm_coat']);
    expect(at(p, 4)).toEqual(['ql_dirt_path', 'ql_warm_coat']); // v0.5.48: Rage waits for Power Strike rank 1
    p.skillRanks.power_strike = 1;
    expect(at(p, 4)).toEqual(['ql_blood', 'ql_dirt_path', 'ql_magician', 'ql_warm_coat']);
    Q.markDone(p, 'ql_dirt_path');
    expect(at(p, 4)).not.toContain('ql_quiet_work'); // v0.5.27: Ila's lessons start at level 5
    expect(at(p, 4)).not.toContain('ql_dirt_keeps');
    expect(at(p, 5)).toEqual(expect.arrayContaining(['ql_dirt_keeps', 'ql_quiet_work']));
    expect(Q.markerFor(p, 'calden')).toBe('!'); // The Cracked Stone, by talk
    expect(Q.journal(p).find((e) => e.line === 'ql_crack')?.status).toBe('available');
    expect(Q.journal(p).some((e) => e.line === 'ql_hot')).toBe(false);
  });
});

describe('talk-started quests', () => {
  it('The Cracked Stone: Calden starts it; the stone turns it in at level 5 (v0.5.28: no STR gate)', () => {
    const { p } = freshHero();
    p.questLog = { ql_intro: { step: 11, done: true }, ql_warrior: { step: 5, done: true }, ql_dirt_path: { step: 4, done: true } };
    p.level = 5;
    talk(p, 'calden');
    expect(step(p, 'ql_crack').step).toBe(1);
    expect(Q.markerFor(p, 'calden')).toBe(null);
    P.addItem(p, 'cracked_bank_stone', 1);
    p.stats.STR = 1;
    expect(Q.markerFor(p, 'calden')).toBe('?'); // level 5 is enough, whatever the STR
    talk(p, 'calden');
    expect(step(p, 'ql_crack').step).toBe(2);
    expect(p.inventory.cracked_bank_stone ?? 0).toBe(0);
  });
});

describe('Roots That Grow: the 10-for-1 swap', () => {
  it('one swap at Ila\'s bench finishes the practice step; only common materials swap', async () => {
    const Ex = await import('../src/systems/Exchange');
    const { p } = freshHero();
    p.questLog = { ql_intro: { step: 11, done: true }, ql_warrior: { step: 5, done: true }, ql_dirt_path: { step: 4, done: true } };
    p.level = 5;
    Q.offerAll(p, true);
    const before = bagOf(p);
    talk(p, 'ila');
    expect(bagOf(p)).toEqual(before);
    expect(Q.state(p, 'ql_quiet_work').step).toBe(2);
    expect(Ex.swap(p, 'wool', 'stone')).toMatch(/Need 10/);
    p.inventory.wool = 10; p.inventory.earth_shard = 10;
    expect(Ex.swap(p, 'earth_shard', 'stone')).toMatch(/common/); // uncommon: refused
    expect(Ex.swap(p, 'wool', 'wool')).toMatch(/different/);
    expect(Ex.swap(p, 'wool', 'stone')).toBeNull();
    expect(p.inventory.wool ?? 0).toBe(0);
    expect(p.inventory.stone).toBe(1);
    expect(Q.markerFor(p, 'ila')).toBe('?');
  });
});

describe('old saves', () => {
  it('finished old quests become the new Path quests; skills stay', () => {
    const { p } = freshHero();
    p.questLog = { ql_weight: { step: 3, done: true }, ql_paths: { step: 4, done: true }, ql_magic: { step: 4, done: true } } as P.PlayerData['questLog'];
    p.skillRanks = { power_strike: 2, magic_bolt: 1 };
    p.level = 6;
    Q.migrateQuests(p);
    for (const l of ['ql_intro', 'ql_warrior', 'ql_magician']) expect(step(p, l).done, l).toBe(true);
    expect(Object.keys(p.questLog!)).not.toContain('ql_weight');
    expect(p.skillRanks.power_strike).toBe(2);
  });
});

describe('the Whisperwood chain (v0.3.0)', () => {
  it('Pell opens the road at level 6; Wren gives the rest by level; no dialogue gives materials', () => {
    const { p, rewards } = freshHero();
    p.questLog = { ql_intro: { step: 11, done: true }, ql_warrior: { step: 5, done: true }, ql_dirt_path: { step: 4, done: true } };
    p.level = 5;
    Q.offerAll(p, true);
    expect(step(p, 'ql_mist').step).toBe(0);
    p.level = 6;
    Q.offerAll(p, true);
    expect(Q.markerFor(p, 'pell')).toBe('!');
    expect(Q.roadOpen(p)).toBe(false);
    const before = bagOf(p);
    talk(p, 'pell'); // What the Banks Hide opens first (also level 5)
    expect(Q.roadOpen(p)).toBe(false);
    talk(p, 'pell'); // its "not yet" does not block the road
    expect(Q.roadOpen(p)).toBe(true);
    Q.checkPlace(p, 'whisperwood_camp', 4); // v0.5.29: Wren stands in the camp past the bog
    expect(Q.markerFor(p, 'wren')).toBe('?');
    talk(p, 'wren');
    expect(Q.isDone(p, 'ql_mist')).toBe(true);
    expect(rewards.at(-1)!.rows).toEqual(['90 XP', '40 Copper']);

    // Lanterns That Wander: 6 Wisps and 4 Dust, consumed at the turn-in
    expect(Q.markerFor(p, 'wren')).toBe('!');
    talk(p, 'wren');
    for (let i = 0; i < 6; i++) Q.onKill(p, 'wisp');
    expect(Q.markerFor(p, 'wren')).toBe(null); // hunt done, dust missing
    P.addItem(p, 'wisp_glimmer', 5);
    expect(Q.markerFor(p, 'wren')).toBe('?');
    talk(p, 'wren');
    expect(Q.isDone(p, 'ql_lanterns')).toBe(true);
    expect(p.inventory.wisp_glimmer).toBe(1);

    // What Waits in the Branches only at level 7
    p.level = 6; Q.offerAll(p, true);
    expect(step(p, 'ql_branches').step).toBe(0);
    p.level = 7; Q.offerAll(p, true);
    talk(p, 'wren');
    for (let i = 0; i < 5; i++) Q.onKill(p, 'moss_lurker');
    for (let i = 0; i < 3; i++) Q.onKill(p, 'thornling');
    P.addItem(p, 'canopy_tendril', 4);
    talk(p, 'wren');
    expect(Q.isDone(p, 'ql_branches')).toBe(true);

    // The Drowned Hollow: glands, then the tracks, then back to Wren
    p.level = 8; Q.offerAll(p, true);
    talk(p, 'wren');
    P.addItem(p, 'bog_reed', 3);
    Q.tick(p);
    expect(step(p, 'ql_hollow').step).toBe(3);
    Q.checkPlace(p, 'whisperwood', 120);
    expect(step(p, 'ql_hollow').step).toBe(3);
    Q.checkPlace(p, 'stag_hollow', 6);
    expect(Q.markerFor(p, 'wren')).toBe('?');
    talk(p, 'wren');
    expect(Q.isDone(p, 'ql_hollow')).toBe(true);
    expect(p.inventory.bog_reed ?? 0).toBe(0);

    // Antlers in the Mist: the first Stag kill always gives the antler
    p.level = 10; Q.offerAll(p, true); // v0.5.65: Lv 10
    talk(p, 'wren');
    const dropped = Q.onKill(p, 'hollow_stag');
    expect(dropped).toEqual(['stag_tine']); // v0.5.53: lands on the ground, picked up with E
    P.addItem(p, 'stag_tine', 1);
    expect(p.inventory.stag_tine).toBe(1);
    talk(p, 'wren');
    expect(Q.isDone(p, 'ql_antlers')).toBe(true);
    expect(rewards.at(-1)!.rows).toEqual(['1500 XP', '100 Copper', '5× Nature Essence']); // v0.5.65
    const gained = Object.keys(p.inventory).filter((id) => (p.inventory[id] ?? 0) > (before[id] ?? 0));
    expect(gained.filter((id) => !['wisp_glimmer', 'nature_essence', 'meadow_dew', 'spring_draught'].includes(id))).toEqual([]);
  });
});

describe('v0.3.1 objectives and the farm list', () => {
  it('Path of the Warrior shows one line with Mouse Pelts and Field Mouse counts, gold-ready once both are full', () => {
    const { p } = freshHero();
    playIntro(p);
    talk(p, 'calden');
    for (let i = 0; i < 3; i++) Q.onDummyHit(p);
    talk(p, 'calden');
    const o = Q.currentObjectives(p).find((x) => x.line === 'ql_warrior')!;
    expect(o.objective).toBe('Defeat mice and gather 10 Mouse Pelts outside the west gate.');
    expect(o.counts.map((c) => `${c.label}: ${c.have}/${c.need}`)).toEqual(['Mouse Pelt: 0/10', 'Field Mouse: 0/5']);
    expect(o.ready).toBe(false);
  });
  it('a farm entry lists the next rank recipe and goes away once that rank is trained', async () => {
    const Farm = await import('../src/systems/Farm');
    const { p } = freshHero();
    expect(Farm.toggle(p, 'power_strike')).toBe(true);
    const e = Farm.entries(p)[0];
    expect(e.rank).toBe(1);
    expect(e.counts.length).toBeGreaterThan(0);
    expect(Farm.toggle(p, 'power_strike')).toBe(false);
    Farm.toggle(p, 'power_strike');
    p.skillRanks.power_strike = 1;
    expect(Farm.entries(p)).toEqual([]);
  });
});

describe('v0.5.3 pelt errand (v0.5.53: Mouse Pelts)', () => {
  it('each Field Mouse drops a Mouse Pelt while the step is active and the bag has fewer than 10', () => {
    const { p } = freshHero();
    playIntro(p);
    talk(p, 'calden');
    for (let i = 0; i < 3; i++) Q.onDummyHit(p);
    talk(p, 'calden'); // step 4: mice and pelts
    expect(questDropsFor(p, 'field_mouse')[0][0]).toBe('mouse_pelt');
    expect(questDropsFor(p, 'wool_sheep')).toEqual([]);
    expect(questWants(p, 'mouse_pelt')).toBe(true);
    expect(questWants(p, 'clean_wool')).toBe(false);
    P.addItem(p, 'mouse_pelt', 10);
    expect(questDropsFor(p, 'field_mouse')).toEqual([]);
  });
  it('no pelt drops before or after the step', () => {
    const { p } = freshHero();
    expect(questDropsFor(p, 'field_mouse')).toEqual([]);
    expect(questWants(p, 'mouse_pelt')).toBe(false);
  });
});

describe('v0.5.14 playtest fixes', () => {
  it('practice post: hits under 15 are nullified and do not count', () => {
    const { p } = freshHero();
    playIntro(p);
    talk(p, 'calden');
    expect(Q.onDummyHit(p, 14)).toBe(false);
    expect(step(p, 'ql_warrior').dummyHits ?? 0).toBe(0);
    for (let i = 0; i < 3; i++) expect(Q.onDummyHit(p, 15)).toBe(true);
    expect(step(p, 'ql_warrior').step).toBe(3);
  });
  it('intro step 7 completes when a point was already spent, and frees a stuck save', () => {
    const { p } = freshHero();
    P.spendPoint(p, 'STR'); P.spendPoint(p, 'STR'); P.spendPoint(p, 'STR'); // all 3 start points, before step 7
    talk(p, 'pell'); talk(p, 'mara');
    Q.onAction(p, 'buy', 'strawberry');
    talk(p, 'mara');
    Q.onAction(p, 'eat_berry', 5);
    talk(p, 'calden');
    expect(Q.isDone(p, 'ql_intro') || step(p, 'ql_intro').step > 7).toBe(true);
    const q = freshHero().p;
    q.questFlags.intro_v031 = true; q.questFlags.intro_v0510 = true;
    q.questLog!.ql_intro = { step: 7, done: false };
    P.spendPoint(q, 'AGI');
    Q.migrateQuests(q);
    expect(step(q, 'ql_intro').step).toBe(8);
  });
  it('Wool Before Winter needs 12 Clean Wool (a quest-only item, not Wool); the shop marks quest items', () => {
    expect(COLLECT['ql_warm_coat:2']).toEqual({ clean_wool: 12 });
    const { p } = freshHero();
    expect(Q.questNeedsItem(p, 'fur')).toBe(false);
  });
});

describe('v0.5.29 Hunting chain and the Shrine Camp', () => {
  it('Wren hunts: 30 Wisps, 20 Thornlings, 10 Moss Lurkers; Hunting opens only after step 3 (old saves keep it)', async () => {
    const Pa = await import('../src/systems/Passives');
    const { p, rewards } = freshHero();
    p.level = 8;
    p.questLog = { ql_intro: { step: 11, done: true }, ql_mist: { step: 3, done: true }, ql_lanterns: { step: 2, done: true }, ql_branches: { step: 2, done: true }, ql_hollow: { step: 4, done: true }, ql_antlers: { step: 2, done: true } };
    Q.offerAll(p, true);
    expect(Pa.hunterUnlocked(p)).toBe(false);
    for (const [line, mob, n] of [['ql_hunt_1', 'wisp', 30], ['ql_hunt_2', 'thornling', 20], ['ql_hunt_3', 'moss_lurker', 10]] as const) {
      talk(p, 'wren');
      for (let i = 0; i < n - 1; i++) Q.onKill(p, mob);
      expect(Q.isDone(p, line)).toBe(false);
      Q.onKill(p, mob);
      talk(p, 'wren');
      expect(Q.isDone(p, line), line).toBe(true);
      expect(rewards.at(-1)!.rows.length, line).toBeGreaterThanOrEqual(3); // XP, Copper, a consumable
    }
    expect(Pa.hunterUnlocked(p)).toBe(true);
    const old = freshHero().p;
    old.questFlags = {}; // a save from before the chain
    old.questLog = { ql_mist: { step: 3, done: true } };
    Pa.migratePassives(old);
    expect(Pa.hunterUnlocked(old)).toBe(true);
  });
  it('Shrine Keeper: a hunt, then a word for Bramble and back', () => {
    const { p } = freshHero();
    p.level = 7;
    p.questLog = { ql_intro: { step: 11, done: true }, ql_mist: { step: 3, done: true }, ql_lanterns: { step: 2, done: true } };
    Q.offerAll(p, true);
    talk(p, 'shrine_keeper');
    for (let i = 0; i < 8; i++) Q.onKill(p, 'shrine_wisp');
    for (let i = 0; i < 6; i++) Q.onKill(p, 'moss_wolf');
    talk(p, 'shrine_keeper');
    expect(Q.isDone(p, 'ql_shrine_hunt')).toBe(true);
    talk(p, 'shrine_keeper'); talk(p, 'bramble'); talk(p, 'shrine_keeper');
    expect(Q.isDone(p, 'ql_shrine_word')).toBe(true);
  });
  // v0.5.36: three hidden quests. Nothing is offered (no `!`) until the trigger happens.
  it('secret quests stay hidden: no marker, no journal entry, nothing offered', () => {
    const { p } = freshHero();
    p.level = 10;
    for (const npc of ['wren', 'ila', 'bramble', 'tamsin']) expect(Q.markerFor(p, npc), npc).toBeNull();
    expect(Q.journal(p).some((j) => j.line.startsWith('ql_secret'))).toBe(false);
    expect(Q.secretOffer(p, 'wren')).toBeNull();
  });
  it('Lantern Shrine: inspect starts it, three Dust finish it, once', () => {
    const { p } = freshHero();
    Q.onInspect(p, 'lantern_shrine');
    expect(Q.state(p, 'ql_secret_shrine').step).toBe(1);
    Q.onInspect(p, 'lantern_shrine'); // no dust yet
    expect(Q.isDone(p, 'ql_secret_shrine')).toBe(false);
    P.addItem(p, 'wisp_glimmer', 3);
    Q.onInspect(p, 'lantern_shrine');
    expect(Q.isDone(p, 'ql_secret_shrine')).toBe(true);
    expect(p.inventory.wisp_glimmer ?? 0).toBe(0);
    expect(Object.keys(p.gearItems ?? {}).length + (p.bagSlots?.length ?? 0)).toBeGreaterThan(0);
  });
  it('Cracked Lantern: pickup starts it; Bramble or Tamsin restores it', () => {
    for (const npc of ['bramble', 'tamsin']) {
      const { p } = freshHero();
      P.addItem(p, 'cracked_lantern', 1);
      Q.onItem(p, 'cracked_lantern');
      expect(Q.state(p, 'ql_secret_lantern').step).toBe(1);
      expect(Q.markerFor(p, npc)).toBe('?');
      talk(p, npc);
      expect(Q.state(p, 'ql_secret_lantern').step, npc).toBe(2); // v0.5.65: then 5 Prayer Candles
      expect(p.inventory.cracked_lantern ?? 0).toBe(0);
      expect(Q.markerFor(p, npc)).toBeNull();
      P.addItem(p, 'prayer_candle_stub', 5);
      expect(Q.markerFor(p, npc)).toBe('?');
      talk(p, npc);
      expect(Q.isDone(p, 'ql_secret_lantern'), npc).toBe(true);
      expect(p.inventory.prayer_candle_stub ?? 0).toBe(0);
    }
  });
  it('v0.5.65: Drowned Hollow step 3 shows its own objective; Antlers needs Lv 10, pays 1500 XP / 100c / 5 Nature Essence, Stag has half HP', async () => {
    const { p } = freshHero();
    p.questLog = { ql_hollow: { step: 3, done: false } };
    expect(Q.currentObjectives(p).find((o) => o.line === 'ql_hollow')!.counts).toEqual([]);
    const { tab } = await import('../src/data/db');
    const last = tab<any>('skill_quests').filter((r) => r.line_id === 'ql_antlers').pop();
    expect([last.reward_xp, last.reward_coins, last.reward_items, last.gate_level]).toEqual([1500, 100, 'nature_essence x5', 10]);
    expect(Q.gateOk({ ...p, level: 9 } as any, 'ql_antlers').ok).toBe(false);
    expect(Q.monsterHpMul(p, 'hollow_stag')).toBe(1);
    p.questLog = { ql_antlers: { step: 2, done: false } };
    expect(Q.monsterHpMul(p, 'hollow_stag')).toBe(0.5);
  });
  it('Cracked Lantern drops are rare and stop once the quest has it', async () => {
    const { DB } = await import('../src/data/db');
    const { rollDrops } = await import('../src/systems/Loot');
    for (const m of ['wisp']) expect(DB.drops.find((d) => d.monster_id === m && d.item_id === 'cracked_lantern')!.drop_rate, m).toBeLessThanOrEqual(2);
    const { p } = freshHero();
    Q.onItem(p, 'cracked_lantern'); // started
    for (let i = 0; i < 500; i++) expect(rollDrops('wisp', 50, p).some((d) => d.itemId === 'cracked_lantern')).toBe(false);
  });
  it('A Quiet Nod: Antler Crown or rank-2 training, from Wren or Ila; a hunt, then the reward', () => {
    const { p } = freshHero();
    expect(Q.secretOffer(p, 'wren')).toBeNull();
    p.passiveRanks = { nature_prod: 1 };
    expect(Q.secretOffer(p, 'ila')).toBeNull();
    p.passiveRanks = { hunters_luck: 2 };
    expect(Q.secretOffer(p, 'ila')).toBe('ql_secret_nod');
    expect(Q.secretOffer(p, 'bramble')).toBeNull();
    talk(p, 'ila'); // the offer is a conversation; no marker was shown
    expect(Q.state(p, 'ql_secret_nod').step).toBe(1);
    for (let i = 0; i < 15; i++) Q.onKill(p, 'soul_silk_widow'); // issue #234: the Briar Trail hunt
    for (let i = 0; i < 20; i++) Q.onKill(p, 'briar_boar');
    expect(Q.markerFor(p, 'wren')).toBe('?'); // either giver takes it
    talk(p, 'wren');
    expect(Q.isDone(p, 'ql_secret_nod')).toBe(true);
    // the crown alone is enough
    const w = freshHero().p;
    const crown = makeGear('antler_crown', { mode: 'typical', magic: false });
    P.addGear(w, crown);
    w.equipment.head = crown.uid;
    expect(Q.secretOffer(w, 'wren')).toBe('ql_secret_nod');
  });
});

describe('v0.5.53 Into the Dirt Cave', () => {
  it('Pell, the cave, five beetles and four bugs, then three husks and three crystals (quest-only items)', () => {
    const { p } = freshHero();
    p.level = 5;
    p.questLog = { ql_dirt_path: { step: 4, done: true } };
    Q.offerAll(p, true);
    for (let i = 0; i < 4 && Q.state(p, 'ql_dirt_cave').step < 2; i++) talk(p, 'pell'); // Pell also offers other lines
    expect(Q.state(p, 'ql_dirt_cave').step).toBe(2);
    Q.checkPlace(p, 'dirt_banks_east', 10);
    for (let i = 0; i < 5; i++) Q.onKill(p, 'ember_beetle');
    for (let i = 0; i < 4; i++) Q.onKill(p, 'spark_bug');
    P.addItem(p, 'cave_bug_husk', 3);
    P.addItem(p, 'glowing_cave_crystal', 3);
    for (let i = 0; i < 4 && !Q.isDone(p, 'ql_dirt_cave'); i++) talk(p, 'pell');
    expect(Q.isDone(p, 'ql_dirt_cave')).toBe(true);
  });
});

describe('v0.5.53 quest-only items', () => {
  it('no quest turn-in is a crafting material, and every one has a drop source', async () => {
    const { QUEST_DROPS } = await import('../src/systems/quests/items');
    for (const [key, need] of Object.entries(COLLECT)) for (const id of Object.keys(need)) {
      const it = DB.items[id];
      expect(it, id).toBeTruthy();
      expect(it.item_type === 'material' || it.id === 'spirit_essence', `${key} consumes the material ${id}`).toBe(false);
      if (it.id !== 'warm_grain' && it.id !== 'live_ember' && it.id !== 'stag_tine' && it.id !== 'cave_bug_husk' && it.id !== 'glowing_cave_crystal' && it.id !== 'wrapped_silk_parcel' && it.id !== 'prayer_candle_stub') expect(QUEST_DROPS.some((d) => d.item === id && `${d.line}:${d.steps[1]}` === key || d.item === id), `${id} has no drop`).toBe(true);
    }
  });
  it('a quest item drops only while its step is active', async () => {
    const { questDropsFor } = await import('../src/systems/quests/items');
    const { p } = freshHero();
    expect(questDropsFor(p, 'wool_sheep')).toEqual([]);
    p.questLog = { ql_warm_coat: { step: 2, done: false } };
    expect(questDropsFor(p, 'wool_sheep').map((d) => d[0])).toEqual(['clean_wool']);
    p.inventory.clean_wool = 12;
    expect(questDropsFor(p, 'wool_sheep')).toEqual([]);
  });
  it('Mist on the North Road opens at level 6', () => {
    const { p } = freshHero();
    p.questLog = { ql_intro: { step: 11, done: true }, ql_dirt_path: { step: 4, done: true } };
    p.level = 5; Q.offerAll(p, true);
    expect(Q.state(p, 'ql_mist').step).toBe(0);
    p.level = 6; Q.offerAll(p, true);
    expect(Q.markerFor(p, 'pell')).toBe('!');
  });
});
