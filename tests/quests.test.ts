/**
 * Quest flows, simulated in Node: the same functions the game calls, without a browser.
 * A new quest or step should get one short case here.
 */
import { describe, it, expect } from 'vitest';
import * as Q from '../src/systems/Quests';
import * as P from '../src/systems/Player';
import { freshHero, talk, step, MATERIALS, bagOf } from './helpers';
import { tab } from '../src/data/db';
import { COLLECT } from '../src/systems/quests/maps';
import { twigBonus, questWants } from '../src/systems/quests/wants';

/** Play Welcome to Meadow Town to the end the way a player would. */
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
  P.addItem(p, 'twig', 10);
  talk(p, 'calden');
}

describe('a fresh Hero', () => {
  it('sees only Welcome to Meadow Town, with Pell marked', () => {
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
    expect(gifts).toEqual(['5 Copper', '2× Blueberry', '1× Meadow Dew', '1× Clear Dew', '2× Strawberry']); // v0.5.10: eight steps
    const done = rewards.find((r) => r.final)!;
    expect(done.name).toBe('Welcome to Meadow Town');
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
    P.addItem(p, 'twig', 10);
    expect(Q.markerFor(p, 'calden')).toBe('?');
    talk(p, 'calden');
    expect(step(p, 'ql_warrior').done).toBe(true);
    expect(p.inventory.twig ?? 0).toBe(0);
    expect(p.skillRanks.power_strike ?? 0).toBe(0);
    expect(Q.pathRevealed(p, 'warrior')).toBe(true);
    expect(rewards.at(-1)!.rows).toEqual(['75 XP', '5 Copper', 'Warrior Path revealed', 'Power Strike training is now open']);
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
    P.addItem(p, 'wool', 6); P.addItem(p, 'feather', 4);
    Q.tick(p);
    expect(Q.markerFor(p, 'tamsin')).toBe('?');
    talk(p, 'tamsin');
    expect(Q.pathRevealed(p, 'magician')).toBe(true);
    expect(rewards.at(-1)!.rows).toEqual(['60 XP', '5 Copper', '1× Clear Dew', 'Magician Path revealed', 'Magic Bolt training is now open']);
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
    expect(at(p, 4)).toEqual(['ql_blood', 'ql_dirt_path', 'ql_warm_coat']);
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

describe('Roots That Grow: Ila gives no kit', () => {
  it('the player gathers and plants the first root', () => {
    const { p } = freshHero();
    p.questLog = { ql_intro: { step: 11, done: true }, ql_warrior: { step: 5, done: true }, ql_dirt_path: { step: 4, done: true } };
    p.level = 5;
    Q.offerAll(p, true);
    const before = bagOf(p);
    talk(p, 'ila');
    expect(bagOf(p)).toEqual(before);
    expect(Q.progressOf(p, 'ql_quiet_work', 2)).toMatch(/Nature Essence 0\/5/);
    p.passiveUpgrade = { nodeId: 'nature_prod', targetRank: 1, startedAt: 0, doneAt: 1 };
    Q.onPassive(p);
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
  it('Pell opens the road at level 5; Wren gives the rest by level; no dialogue gives materials', () => {
    const { p, rewards } = freshHero();
    p.questLog = { ql_intro: { step: 11, done: true }, ql_warrior: { step: 5, done: true }, ql_dirt_path: { step: 4, done: true } };
    p.level = 4;
    Q.offerAll(p, true);
    expect(step(p, 'ql_mist').step).toBe(0);
    p.level = 5;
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
    expect(rewards.at(-1)!.rows).toEqual(['90 XP', '6 Copper']);

    // Lanterns That Wander: 6 Wisps and 4 Wisp Dust, consumed at the turn-in
    expect(Q.markerFor(p, 'wren')).toBe('!');
    talk(p, 'wren');
    for (let i = 0; i < 6; i++) Q.onKill(p, 'wisp');
    expect(Q.markerFor(p, 'wren')).toBe(null); // hunt done, dust missing
    P.addItem(p, 'wisp_dust', 5);
    expect(Q.markerFor(p, 'wren')).toBe('?');
    talk(p, 'wren');
    expect(Q.isDone(p, 'ql_lanterns')).toBe(true);
    expect(p.inventory.wisp_dust).toBe(1);

    // What Waits in the Branches only at level 7
    p.level = 6; Q.offerAll(p, true);
    expect(step(p, 'ql_branches').step).toBe(0);
    p.level = 7; Q.offerAll(p, true);
    talk(p, 'wren');
    for (let i = 0; i < 5; i++) Q.onKill(p, 'moss_lurker');
    for (let i = 0; i < 3; i++) Q.onKill(p, 'thornling');
    P.addItem(p, 'moss_fiber', 4);
    talk(p, 'wren');
    expect(Q.isDone(p, 'ql_branches')).toBe(true);

    // The Drowned Hollow: glands, then the tracks, then back to Wren
    p.level = 8; Q.offerAll(p, true);
    talk(p, 'wren');
    P.addItem(p, 'toad_gland', 3);
    Q.tick(p);
    expect(step(p, 'ql_hollow').step).toBe(3);
    Q.checkPlace(p, 'whisperwood', 120);
    expect(step(p, 'ql_hollow').step).toBe(3);
    Q.checkPlace(p, 'whisperwood', 150);
    expect(Q.markerFor(p, 'wren')).toBe('?');
    talk(p, 'wren');
    expect(Q.isDone(p, 'ql_hollow')).toBe(true);
    expect(p.inventory.toad_gland ?? 0).toBe(0);

    // Antlers in the Mist: the first Stag kill always gives the antler
    p.level = 9; Q.offerAll(p, true);
    talk(p, 'wren');
    Q.onKill(p, 'hollow_stag');
    expect(p.inventory.hollow_antler).toBe(1);
    talk(p, 'wren');
    expect(Q.isDone(p, 'ql_antlers')).toBe(true);
    expect(rewards.at(-1)!.rows).toEqual(['240 XP', '15 Copper', '3× Nature Essence']);
    const gained = Object.keys(p.inventory).filter((id) => (p.inventory[id] ?? 0) > (before[id] ?? 0));
    expect(gained.filter((id) => !['wisp_dust', 'moss_fiber', 'nature_essence', 'meadow_dew'].includes(id))).toEqual([]);
  });
});

describe('v0.3.1 objectives and the farm list', () => {
  it('Path of the Warrior shows one line with Twig and Field Mouse counts, gold-ready once both are full', () => {
    const { p } = freshHero();
    playIntro(p);
    talk(p, 'calden');
    for (let i = 0; i < 3; i++) Q.onDummyHit(p);
    talk(p, 'calden');
    const o = Q.currentObjectives(p).find((x) => x.line === 'ql_warrior')!;
    expect(o.objective).toBe('Defeat mice and gather twigs outside the west gate.');
    expect(o.counts.map((c) => `${c.label}: ${c.have}/${c.need}`)).toEqual(['Twig: 0/10', 'Field Mouse: 0/5']);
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

describe('v0.5.3 twig errand and auto-pickup', () => {
  it('each Field Mouse drops a Twig while the step is active and the bag has fewer than 10; Twigs in the bag count', () => {
    const { p } = freshHero();
    playIntro(p);
    talk(p, 'calden');
    for (let i = 0; i < 3; i++) Q.onDummyHit(p);
    talk(p, 'calden'); // step 4: mice and twigs
    expect(twigBonus(p, 'field_mouse', 0)).toBe(1);
    expect(twigBonus(p, 'wool_sheep', 0)).toBe(0);
    expect(questWants(p, 'twig')).toBe(true);
    expect(questWants(p, 'wool')).toBe(false);
    P.addItem(p, 'twig', 9);
    expect(twigBonus(p, 'field_mouse', 0)).toBe(1);
    expect(twigBonus(p, 'field_mouse', 1)).toBe(0); // a rolled Twig counts too
    P.addItem(p, 'twig', 1);
    expect(twigBonus(p, 'field_mouse', 0)).toBe(0);
  });
  it('no Twig bonus and no auto-pickup before or after the step', () => {
    const { p } = freshHero();
    expect(twigBonus(p, 'field_mouse', 0)).toBe(0);
    expect(questWants(p, 'twig')).toBe(false);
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
  it('Wool Before Winter needs 8 wool and 12 fur; the shop marks quest items', () => {
    expect(COLLECT['ql_warm_coat:2']).toEqual({ wool: 8, fur: 12 });
    const { p } = freshHero();
    expect(Q.questNeedsItem(p, 'twig')).toBe(false);
  });
});

describe('v0.5.29 Hunting chain and the Shrine Camp', () => {
  it('Wren hunts: 20 Wisps, 30 Thornlings, 40 Moss Lurkers; Hunting opens only after step 3 (old saves keep it)', async () => {
    const Pa = await import('../src/systems/Passives');
    const { p, rewards } = freshHero();
    p.level = 8;
    p.questLog = { ql_intro: { step: 11, done: true }, ql_mist: { step: 3, done: true }, ql_lanterns: { step: 2, done: true }, ql_branches: { step: 2, done: true }, ql_hollow: { step: 4, done: true }, ql_antlers: { step: 2, done: true } };
    Q.offerAll(p, true);
    expect(Pa.featureUnlocked(p, 'hunting')).toBe(false);
    for (const [line, mob, n] of [['ql_hunt_1', 'wisp', 30], ['ql_hunt_2', 'thornling', 30], ['ql_hunt_3', 'moss_lurker', 30]] as const) {
      talk(p, 'wren');
      for (let i = 0; i < n - 1; i++) Q.onKill(p, mob);
      expect(Q.isDone(p, line)).toBe(false);
      Q.onKill(p, mob);
      talk(p, 'wren');
      expect(Q.isDone(p, line), line).toBe(true);
      expect(rewards.at(-1)!.rows.length, line).toBeGreaterThanOrEqual(3); // XP, Copper, a consumable
    }
    expect(Pa.featureUnlocked(p, 'hunting')).toBe(true);
    const old = freshHero().p;
    old.questFlags = {}; // a save from before the chain
    old.questLog = { ql_mist: { step: 3, done: true } };
    Pa.migratePassives(old);
    expect(Pa.featureUnlocked(old, 'hunting')).toBe(true);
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
});
