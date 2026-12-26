// Animation Studio format: rigs/<asset>/rig.json + animations/<asset>.json.
import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { solve, solveIk, chainEnd, bendOf, drawOrder, type RigDef } from '../src/anim/rig';
import { sample, clipLength, type Clip } from '../src/anim/clip';
import { outfitWorn, outfitFrame } from '../src/anim/outfit';

const rig = JSON.parse(readFileSync('rigs/hero/rig.json', 'utf8')) as RigDef;

describe('animation rigs', () => {
  it('every rig in the index has its files, and every part a bone and a frame', () => {
    const index = JSON.parse(readFileSync('rigs/index.json', 'utf8')) as { id: string }[];
    for (const { id } of index) {
      const r = JSON.parse(readFileSync(`rigs/${id}/rig.json`, 'utf8')) as RigDef;
      const frames = JSON.parse(readFileSync(`rigs/${id}/atlas.json`, 'utf8')).frames;
      expect(existsSync(`rigs/${id}/atlas.png`)).toBe(true);
      for (const p of r.parts) {
        expect(r.bones[p.bone], p.name).toBeTruthy();
        expect(frames[p.name], p.name).toBeTruthy();
      }
      for (const c of r.ik ?? []) expect(r.bones[c.lower].tip, c.lower).toBeTruthy();
      for (const [part, pics] of Object.entries(r.swaps ?? {})) {
        expect(r.parts.some(p => p.name === part), part).toBe(true);
        for (const f of pics) expect(frames[f], f).toBeTruthy();
      }
    }
  });

  it('IK puts the hand / foot on the target and keeps the bend on its side', () => {
    for (const chain of rig.ik!) {
      const pose = { a: {} as Record<string, number> };
      const start = chainEnd(rig, solve(rig, pose), chain);
      // two drags in a row: the joint stays on its side (no flip on the second)
      for (const [dx, dy] of [[15, -20], [60, -50]]) {
        const target: [number, number] = [start[0] + dx, start[1] + dy];
        solveIk(rig, pose, chain, target);
        const end = chainEnd(rig, solve(rig, pose), chain);
        expect(Math.hypot(end[0] - target[0], end[1] - target[1])).toBeLessThan(0.5);
        expect(Math.sign(bendOf(rig, chain, pose.a[chain.lower]))).toBe(chain.bend);
      }
    }
  });
});

describe('draw order (layers)', () => {
  const parts = rig.parts.map(p => p.name);
  it('a key can reorder parts; unknown names drop, missing parts keep their spot', () => {
    expect(drawOrder(rig, { a: {} })).toEqual(parts);
    const swapped = [...parts].reverse();
    expect(drawOrder(rig, { a: {}, order: swapped })).toEqual(swapped);
    const partial = drawOrder(rig, { a: {}, order: ['sword', 'nope', ...parts.filter(n => n !== 'sword' && n !== 'head')] });
    expect(partial[0]).toBe('sword');
    expect(partial).toHaveLength(parts.length);
    expect(partial).toContain('head');
  });
  it('older saves: an item layer still moves the item', () => {
    const o = drawOrder(rig, { a: {}, layer: { sword: 'back' } });
    expect(o.indexOf('sword')).toBe(o.indexOf('vest') - 1);
  });
});

describe('animation clips', () => {
  const clip: Clip = { loop: true, keys: [
    { ms: 100, ease: 'linear', pose: { a: { torso: 0 } } },
    { ms: 300, ease: 'linear', pose: { a: { torso: 10 } } },
  ] };
  it('blends between keys and loops back to the first', () => {
    expect(clipLength(clip)).toBe(400);
    expect(sample(clip, 50).a.torso).toBeCloseTo(5);
    expect(sample(clip, 250).a.torso).toBeCloseTo(5);   // halfway back
    expect(sample(clip, 450).a.torso).toBeCloseTo(5);   // wrapped
  });
  it('smooth passes through every key', () => {
    const c: Clip = { loop: true, keys: clip.keys.map(k => ({ ...k, ease: 'smooth' })) };
    expect(sample(c, 0).a.torso).toBeCloseTo(0);
    expect(sample(c, 100).a.torso).toBeCloseTo(10);
  });
  it('saved animation files only name clips with keys and bones the rig has', () => {
    for (const { id } of JSON.parse(readFileSync('rigs/index.json', 'utf8')) as { id: string }[]) {
      if (!existsSync(`animations/${id}.json`)) continue;
      const file = JSON.parse(readFileSync(`animations/${id}.json`, 'utf8'));
      const r = JSON.parse(readFileSync(`rigs/${id}/rig.json`, 'utf8')) as RigDef;
      expect(file.asset).toBe(id);
      for (const c of Object.values(file.clips) as Clip[]) {
        expect(c.keys.length).toBeGreaterThan(0);
        for (const k of c.keys) for (const b of Object.keys(k.pose.a)) expect(r.bones[b], b).toBeTruthy();
      }
    }
  });
});

describe('v0.4.9 hero outfit', () => {
  const frames = JSON.parse(readFileSync('rigs/hero/atlas.json', 'utf8')).frames as Record<string, unknown>;
  const has = (f: string) => !!frames[f];
  const worn = (...ids: string[]) => outfitWorn(ids);
  const STARTER = ['starter_bandana', 'starter_vest', 'starter_pants', 'starter_boots', 'starter_gloves'];
  const of = (part: string, w: ReturnType<typeof worn> | undefined, base?: string) => outfitFrame(part, base, w, has);
  it('no outfit (NPCs, climb rig) keeps the base look; Starter is the default look', () => {
    expect(of('vest', undefined)).toBeUndefined();
    for (const p of ['head', 'scarf', 'scarf_tail', 'thigh_f', 'shin_b', 'forearm_f']) expect(of(p, worn(...STARTER))).toBeUndefined();
    expect(of('vest', worn(...STARTER))).toBe('vest_starter_vest_noscarf');
    expect(of('upperarm_b', worn(...STARTER))).toBe('upperarm_b_starter_vest');
    expect(of('head', worn(...STARTER), 'head_blink')).toBe('head_blink');
  });
  it('v0.5.28: unique armor uses its own atlas frames', () => {
    expect(of('vest', worn('ember_carapace'))).toBe('vest_ember_carapace_noscarf');
    expect(of('upperarm_f', worn('moss_woven_mantle'))).toBe('upperarm_f_moss_vest');
    expect(of('thigh_b', worn('bullhide_girdle'))).toBe('thigh_b_bullhide_girdle');
    expect(of('shin_f', worn('bullhide_girdle'))).toBe('shin_f_bullhide_pants_barefoot');
    expect(of('shin_b', worn('mire_hide_boots'))).toBe('shin_b_mire_boots_barelegs');
    expect(of('head', worn('wisp_thread_cowl'), 'head_hurt')).toBe('head_wisp_cowl_v2_hurt');
    expect(of('head', worn('shrine_light_charm'), 'head_blink')).toBe('head_shrine_charm_v2_blink');
  });
  it('everything off: bare look, no scarf', () => {
    const w = worn();
    expect(of('head', w, 'head_hurt')).toBe('head_bare_hurt');
    expect(of('scarf', w)).toBe('scarf_none');
    expect(of('scarf_tail', w)).toBe('scarf_tail_none');
    expect(of('vest', w)).toBe('vest_bare_v2');
    expect(of('upperarm_f', w)).toBe('upperarm_f_bare');
    expect(of('thigh_b', w)).toBe('thigh_b_bare_v2');
    expect(of('shin_f', w)).toBe('shin_f_bare');
    expect(of('forearm_b', w)).toBe('forearm_b_bare');
  });
  it('sets: Leather/Hide use leather2/hide2, scarf only with the Bandana or the Hide/Leather caps, vests are noscarf', () => {
    expect(of('head', worn('leather_cap'), 'head_blink')).toBe('head_leather2_cap_blink');
    expect(of('scarf', worn('leather_cap'))).toBe('scarf_leather2_cap');
    expect(of('scarf', worn('hide_cap'))).toBe('scarf_hide2_cap');
    expect(of('scarf', worn('cloth_cap'))).toBe('scarf_none');
    expect(of('vest', worn('cloth_tunic'))).toBe('vest_cloth_tunic_noscarf');
    expect(of('vest', worn('hide_vest'))).toBe('vest_hide2_vest_noscarf');
    expect(of('upperarm_f', worn('linen_vest', 'trail_gloves'))).toBe('upperarm_f_linen_vest');
    expect(of('forearm_f', worn('trail_gloves'))).toBe('forearm_f_trail_gloves');
    expect(of('thigh_b', worn('leather_pants'))).toBe('thigh_b_leather2_pants');
  });
  it('mixed pieces: belted bare torso, shin table', () => {
    expect(of('vest', worn('starter_pants'))).toBe('vest_bare_belted');
    expect(of('shin_f', worn('cloth_shoes'))).toBe('shin_f_cloth_shoes_barelegs');
    expect(of('shin_f', worn('starter_boots'))).toBe('shin_f_starter_boots_barelegs');
    expect(of('shin_b', worn('trail_pants'))).toBe('shin_b_trail_pants_barefoot');
    expect(of('shin_b', worn('starter_pants'))).toBe('shin_b_starter_pants_barefoot');
    expect(of('shin_f', worn('starter_pants', 'hide_boots'))).toBe('shin_f_hide2_boots');
    expect(of('shin_f', worn('leather_pants', 'starter_boots'))).toBe('shin_f_leather2_pants');
    expect(of('shin_f', worn('cloth_pants', 'cloth_shoes'))).toBe('shin_f_cloth_pants_shoes');
    expect(of('shin_f', worn('leather_pants', 'hide_boots'))).toBe('shin_f_hide2_boots');
  });
});
