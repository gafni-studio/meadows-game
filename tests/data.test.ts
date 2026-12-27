/**
 * Data invariants: the design rules every release must keep. Pure JSON checks — no game code runs.
 * Update a rule here only when a spec changes it.
 */
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { DB, tab } from '../src/data/db';
import { SHOT_KIND } from '../src/data/assumptions';

const drops = DB.drops;
const skillCosts = tab<{ skill_id: string; rank: number; material_id: string; quantity: number }>('skill_costs');
const passiveCosts = tab<{ node_id: string; rank: number; material_id: string; quantity: number }>('passive_costs');
const quests = tab<{ id: string; line_id: string; step: number; giver: string | null; reward_items: string | null }>('skill_quests');
const dialogue = tab<{ key: string; lines: string[] }>('quest_dialogue');

const LIVE_SKILLS = Object.values(DB.skills).filter((s) => s.path_id).map((s) => s.id);
const LIVE_NODES = ['nature_prod', 'nature_eff_drops', 'elemental_prod', 'elemental_eff_drops', 'hunters_luck'];

describe('recipes (v0.2.6 rules)', () => {
  const check = (rows: { rank: number; material_id: string; quantity: number }[], id: string) => {
    for (let rk = 1; rk <= 10; rk++) {
      const r = rows.filter((x) => x.rank === rk);
      expect(r.length > 0, `${id} rank ${rk} has a recipe`).toBe(true);
      for (const x of r) {
        expect(x.quantity, `${id} r${rk} ${x.material_id}`).toBeLessThanOrEqual(150);
        expect(['log'], `${id} r${rk}`).not.toContain(x.material_id);
        expect(DB.items[x.material_id], `${id} r${rk} unknown item ${x.material_id}`).toBeTruthy();
      }
    }
  };
  it('every live path skill has an explicit recipe at ranks 1-10, 1-150 per material', () => {
    for (const id of LIVE_SKILLS) check(skillCosts.filter((r) => r.skill_id === id), id);
  });
  it('every live passive node too', () => {
    for (const id of LIVE_NODES) check(passiveCosts.filter((r) => r.node_id === id), id);
  });
});

describe('recipes follow the map (v0.3.0 rules)', () => {
  const ESS = ['monster_essence', 'nature_essence', 'elemental_essence', 'spirit_essence']; // v0.5.34: + the Spirit skills
  const WOOD = ['wisp_dust', 'fiber'];
  const rank = (id: string, rk: number) => skillCosts.filter((r) => r.skill_id === id && r.rank === rk);
  it('Bark waits for rank 3 up (v0.5.38: Fur, Wool and Feather may stay in higher ranks)', () => {
    const bad = skillCosts.filter((r) => LIVE_SKILLS.includes(r.skill_id) && r.rank < 3 && r.material_id === 'bark');
    expect(bad.map((r) => `${r.skill_id} r${r.rank} ${r.material_id}`)).toEqual([]);
  });
  it('every rank from 5 up uses a Whisperwood material', () => {
    for (const id of LIVE_SKILLS) for (let rk = 5; rk <= 10; rk++) expect(rank(id, rk).some((r) => WOOD.includes(r.material_id)), `${id} r${rk}`).toBe(true);
  });
  it('exactly four recipes use the Hollow Antler: rank 10 of Earthbreaker, Flame Cleave, Fire Bolt, Chain Spark', () => {
    expect(skillCosts.filter((r) => r.material_id === 'hollow_antler').map((r) => `${r.skill_id}:${r.rank}`).sort())
      .toEqual(['chain_spark:10', 'earthbreaker:10', 'fire_bolt:10', 'flame_cleave:10']);
  });
  it('v0.5.38: Essence is 5 per rank; rares (Earth Crystal, Soul Shard, Holy Essence, Antler) are 1-10 and start at rank 5', () => {
    for (const id of LIVE_SKILLS) for (let rk = 1; rk <= 10; rk++) {
      const rows = rank(id, rk);
      expect(rows.find((r) => ESS.includes(r.material_id))!.quantity, `${id} r${rk}`).toBe(5 * rk);
      for (const r of rows) if (['earth_crystal', 'soul_shard', 'holy_essence', 'hollow_antler'].includes(r.material_id)) {
        expect(r.quantity, `${id} r${rk} ${r.material_id}`).toBeLessThanOrEqual(10);
        expect(rk, `${id} ${r.material_id}`).toBeGreaterThanOrEqual(5);
      }
    }
  });
});

describe('drops (v0.2.9 rules)', () => {
  it('nothing but Copper drops more than 3 from one kill (v0.5.38: the Ram and Moth stack up to 4)', () => {
    const over = drops.filter((d) => d.item_id !== 'copper_coin' && !['sun_ram', 'lantern_moth'].includes(d.monster_id) && (d.max_qty > 3 || d.min_qty > 3));
    expect(over.map((d) => `${d.monster_id}:${d.item_id}`)).toEqual([]);
  });
  it('every drop row names a real item and a real monster, with a sane chance', () => {
    for (const d of drops) {
      expect(DB.items[d.item_id], d.item_id).toBeTruthy();
      expect(DB.monsters[d.monster_id], d.monster_id).toBeTruthy();
      expect(d.drop_rate).toBeGreaterThan(0);
      expect(d.drop_rate).toBeLessThanOrEqual(100);
      expect(d.min_qty).toBeLessThanOrEqual(d.max_qty);
    }
  });
  it('removed junk stays removed', () => {
    const junk = ['iron_ore', 'fire_crystal', 'broken_twig', 'torn_cloth', 'lost_button', 'pasture_bell', 'cracked_shell'];
    expect(drops.filter((d) => junk.includes(d.item_id))).toEqual([]);
  });
});

describe('skills and paths', () => {
  it('every path skill follows a skill on the same path (or is the root)', () => {
    for (const s of Object.values(DB.skills).filter((x) => x.path_id)) {
      if (!s.prev_skill_id) continue;
      expect(DB.skills[s.prev_skill_id]?.path_id, `${s.id} follows ${s.prev_skill_id}`).toBe(s.path_id);
    }
  });
  it('each path has exactly one root', () => {
    for (const path of tab<{ id: string }>('paths')) {
      const roots = Object.values(DB.skills).filter((s) => s.path_id === path.id && !s.prev_skill_id);
      expect(roots.map((r) => r.id), path.id).toHaveLength(1);
    }
  });
});

describe('quests and dialogue', () => {
  it('every quest row belongs to a line, and steps run 1..n', () => {
    const lines = [...new Set(quests.map((q) => q.line_id))];
    for (const l of lines) {
      const steps = quests.filter((q) => q.line_id === l).map((q) => q.step).sort((a, b) => a - b);
      expect(steps, l).toEqual(steps.map((_, i) => i + 1));
    }
    for (const q of quests) expect(q.line_id, q.id).toBeTruthy();
  });
  it('every dialogue key points at a real line and step, and has 1-6 short pages', () => {
    const steps = new Set(quests.map((q) => `${q.line_id}:${q.step}`));
    for (const d of dialogue) {
      const [line, st] = d.key.split(':');
      expect(st === '0' || steps.has(`${line}:${st}`), `dialogue ${d.key} has no quest step`).toBe(true);
      expect(d.lines.length, d.key).toBeGreaterThan(0);
      expect(d.lines.length, d.key).toBeLessThanOrEqual(6);
      for (const l of d.lines) expect(l.length, `${d.key}: "${l}"`).toBeLessThan(170);
    }
  });
  it('quest givers are real NPCs (or the storage chest)', () => {
    for (const q of quests) if (q.giver) expect(q.giver === 'chest' || !!DB.npcs[q.giver], `${q.id} giver ${q.giver}`).toBe(true);
  });
  it('reward items exist', () => {
    for (const q of quests) for (const part of String(q.reward_items ?? '').split(/[;,]/).filter((x) => x.trim())) {
      const id = part.trim().replace(/\s*x\d+$/, '');
      expect(DB.items[id], `${q.id} reward ${id}`).toBeTruthy();
    }
  });
});

describe('art exists for what the data references', () => {
  it('every item has an icon', () => {
    // v0.5.27: the five new weapons only have chibi icons (the old icons/ folder is legacy)
    const NEW = new Set(['oak_wand', 'ember_wand', 'elder_staff', 'greatsword', 'double_axe', 'magic_sword', 'quarterstaff', 'cracked_lantern', 'grotto_relic', 'sunstone_blade', 'sunstone_vest', 'amber_charm']); // v0.5.34; v0.5.38: Pilgrim's Ascent items ship chibi-only
    const missing = Object.keys(DB.items).filter((id) => !NEW.has(id) && !DB.gear[id]?.unique && !existsSync(`public/art/icons/${id}.png`));
    expect(missing).toEqual([]);
  });
  it('v0.4.3: every item has a chibi icon, every mob shot its picture', () => {
    expect(Object.keys(DB.items).filter((id) => id !== 'ember_wand' /* v0.5.27: aliased to oak_wand in sprites.ts */ && !DB.gear[id]?.unique && !existsSync(`public/art/icons-chibi/${id}.png`))).toEqual([]);
    for (const m of Object.keys(SHOT_KIND)) expect(existsSync(`public/art/fx-chibi/${m}_shot.png`), m).toBe(true);
  });
  it('v0.4.4: every skill and passive has a chibi icon; chest, East v2 hills and FX sheets are in public/art', () => {
    for (const id of Object.keys(DB.skills)) expect(existsSync(`public/art/skills-chibi/${id}.png`), id).toBe(true);
    for (const id of ['elemental_eff_drops', 'elemental_prod', 'nature_eff_drops', 'nature_prod', 'spiritual_eff_drops', 'spiritual_prod', 'hunters_luck']) expect(existsSync(`public/art/skills-chibi/${id}.png`), id).toBe(true);
    for (const f of ['decor/storage_chest_closed', 'decor/storage_chest_open', 'east/far-hills-v2', 'east/near-hills-v2', 'fx-chibi/slash_arc', 'fx-chibi/smash_arc', 'fx-chibi/hit_spark', 'fx-chibi/levelup_burst', 'fx-chibi/mote', 'fx-chibi/thorn'])
      expect(existsSync(`public/art/${f}.png`), f).toBe(true);
  });
  it('every path skill has an icon, every NPC a rig (v0.5.37: no static NPC sprites remain)', () => {
    for (const id of LIVE_SKILLS) expect(existsSync(`public/art/icons/skill_${id}.png`), id).toBe(true);
    for (const id of Object.keys(DB.npcs)) expect(existsSync(`rigs/${id}/rig.json`) && existsSync(`animations/${id}.json`), id).toBe(true);
  });
  it('v0.5.3: Power Strike rank 1 costs 5 Monster Essence, 1 Training Scroll (no Copper, v0.5.21c)', () => {
    const r1 = Object.fromEntries(skillCosts.filter((r) => r.skill_id === 'power_strike' && r.rank === 1).map((r) => [r.material_id, r.quantity]));
    expect(r1).toEqual({ monster_essence: 5, training_scroll: 1 });
  });
});

describe('material families (v0.5.31)', () => {
  it('the merged-away ids are gone from items, drops, costs, exchange and gear mats', () => {
    const old = ['twig', 'branch', 'dry_root', 'tough_root', 'pebble', 'clay', 'stone_chunk', 'earth_grit', 'copper_nail', 'toad_gland', 'iron_ore', 'fire_crystal'];
    for (const id of old) expect(DB.items[id], id).toBeUndefined();
    const used = [...drops.map((d) => d.item_id), ...skillCosts.map((r) => r.material_id), ...passiveCosts.map((r) => r.material_id),
      ...tab<{ input_item_id: string }>('exchange').map((r) => r.input_item_id),
      ...tab<{ mat_a: string; mat_b: string }>('gear_upgrade_mats').flatMap((r) => [r.mat_a, r.mat_b]),
      ...tab<{ item_id: string }>('gear_materials').map((r) => r.item_id)];
    expect(used.filter((id) => !DB.items[id])).toEqual([]);
  });
  it('Bark drops only from tree and forest mobs', () => {
    expect(drops.filter((d) => d.item_id === 'bark').map((d) => d.monster_id).sort()).toEqual(['old_stump', 'sun_ram', 'thornling']);
  });
});
