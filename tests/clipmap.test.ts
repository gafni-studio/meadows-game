/** v0.4.0: the clip map only names clips that exist, and the screen/zoom maths stays consistent. */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { HERO_CLIPS, HERO_MORE, HERO_CLIMB, NPC_RIGS, MOB_RIGS, type ClipSet } from '../src/anim/clipMap';
import { rigsForArea } from '../src/anim/areaRigs';
import { DB } from '../src/data/db';
import { SCREEN_W, SCREEN_H, ZOOM, VIEW_W, VIEW_H, ART } from '../src/view';
import { solve, carry, type RigDef, type Xform } from '../src/anim/rig';
import type { Clip } from '../src/anim/clip';

const clipsOf = (rig: string): string[] => Object.keys(JSON.parse(readFileSync(`animations/${rig}.json`, 'utf8')).clips);
const named = (c: ClipSet) => Object.values(c).filter((v): v is string => !!v);

describe('clip map', () => {
  it('hero clips exist', () => {
    const have = clipsOf('hero');
    for (const n of [...named(HERO_CLIPS), ...HERO_MORE.attacks, ...Object.values(HERO_MORE.air), HERO_MORE.sit, HERO_MORE.cheer]) expect(have, n).toContain(n);
  });
  it('v0.5.82: the hands grip the climb axis and swap high / low between key 0 and key 3', () => {
    const rig = JSON.parse(readFileSync('rigs/hero/rig.json', 'utf8')) as RigDef;
    const clips = JSON.parse(readFileSync('animations/hero.json', 'utf8')).clips as Record<string, Clip>;
    const hand = (w: Record<string, Xform>, b: string) => carry(rig, w, b, rig.bones[b].tip!);
    // every key of both clips: both hands within ~1.7 world units (of a 50-unit Hero) of the axis (root x), in either facing
    for (const n of [HERO_CLIMB.move, HERO_CLIMB.still]) for (const k of clips[n].keys) {
      const w = solve(rig, k.pose);
      for (const b of ['elbow_f', 'elbow_b']) expect(Math.abs(hand(w, b)[0]), `${n} ${b} off the axis`).toBeLessThan(12);
    }
    const keys = clips[HERO_CLIMB.move].keys;
    const [a, b] = [solve(rig, keys[0].pose), solve(rig, keys[3].pose)];
    // one hand at least ~10 world units above the other, and the other way round half a cycle later
    expect(hand(a, 'elbow_b')[1] - hand(a, 'elbow_f')[1]).toBeGreaterThan(70);
    expect(hand(b, 'elbow_f')[1] - hand(b, 'elbow_b')[1]).toBeGreaterThan(70);
  });
  it('v0.5.81: the main hero rig has the climb clips; every monster has a rig; attacks have one hit event', () => {
    const have = clipsOf('hero');
    for (const n of [HERO_CLIMB.move, HERO_CLIMB.still]) expect(have, n).toContain(n);
    for (const id of Object.keys(DB.monsters)) expect(MOB_RIGS[id], id).toBeTruthy(); // v0.5.34: no static sprite mobs left
    const hero = JSON.parse(readFileSync('animations/hero.json', 'utf8')).clips;
    for (const n of HERO_MORE.attacks) expect(hero[n].keys.filter((k: { event?: string }) => k.event === 'hit').length, n).toBe(1);
  });
  it('v0.4.3: an area loads only its own rigs', () => {
    const east = rigsForArea('meadow_east');
    expect(east).toEqual(expect.arrayContaining(['hero', 'crow', 'boar', 'angry_bull']));
    expect(east).not.toContain('hollow_stag');
    expect(rigsForArea('whisperwood_camp')).toContain('wren'); // v0.5.29: Wren moved to the camp
    expect(rigsForArea('whisperwood')).not.toContain('wren');
  });
  it('every NPC and mob rig has its rig files and the clips the map names', () => {
    const rigs = [...Object.entries(NPC_RIGS).map(([id, r]) => [id, r.clips] as const), ...Object.values(MOB_RIGS).map((r) => [r.rig, r.clips] as const)];
    for (const [id, clips] of rigs) {
      expect(existsSync(`rigs/${id}/rig.json`), id).toBe(true);
      const have = clipsOf(id);
      for (const n of named(clips)) expect(have, `${id}:${n}`).toContain(n);
    }
  });
  it('mob rigs belong to real monsters', () => {
    for (const id of Object.keys(MOB_RIGS)) expect(DB.monsters[id], id).toBeTruthy();
  });
  it('mob attack clips have a hit event (it is stretched onto the AI strike)', () => {
    for (const r of Object.values(MOB_RIGS)) {
      const c = JSON.parse(readFileSync(`animations/${r.rig}.json`, 'utf8')).clips[r.clips.attack!];
      expect(c.keys.some((k: { event?: string }) => k.event === 'hit'), r.rig).toBe(true);
    }
  });
});

describe('screen and scale', () => {
  it('1920x1080 at zoom 3.2: a 160 px hero is 50 world units, one art pixel is one screen pixel', () => {
    expect([SCREEN_W, SCREEN_H]).toEqual([1920, 1080]);
    expect(160 / ZOOM).toBe(50);
    expect(ART * ZOOM).toBeCloseTo(1, 10);
    expect(VIEW_H / 50).toBeCloseTo(6.75, 2); // ~6-7 hero heights top to bottom
    expect(VIEW_W * ZOOM).toBe(SCREEN_W);
  });
});

describe('v0.4.3 combo reset', () => {
  it('keeps alternating when attacking as soon as ready, resets only after ~1.5x the interval', async () => {
    const { shouldResetCombo } = await import('../src/scenes/world/puppets');
    for (const interval of [830, 500, 300]) {
      expect(shouldResetCombo(interval + 20, interval)).toBe(false);
      expect(shouldResetCombo(interval * 1.5 + 50, interval)).toBe(true);
    }
  });
});

describe('v0.5.17 combat feel', () => {
  it('attack picks are random but never three alike in a row', async () => {
    const { pickAttack } = await import('../src/scenes/world/puppets');
    const [a, b] = HERO_MORE.attacks;
    expect(pickAttack([a, a], () => 0)).toBe(b);
    expect(pickAttack([b, b], () => 0.99)).toBe(a);
    expect(new Set([0, 0.99].map((r) => pickAttack([], () => r))).size).toBe(2);
  });
  it('the hero has a crouch clip and the clip map names it', () => {
    expect(Object.keys(JSON.parse(readFileSync('animations/hero.json', 'utf8')).clips)).toContain(HERO_MORE.crouch);
  });
  it('AI delay jitter stays within +-30%', async () => {
    const { jit } = await import('../src/data/assumptions');
    expect(jit(1000, 0)).toBeCloseTo(700);
    expect(jit(1000, 1)).toBeCloseTo(1300);
  });
});
