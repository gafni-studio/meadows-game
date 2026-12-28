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
        if (!x.material_id.endsWith('_essence')) expect(x.quantity, `${id} r${rk} ${x.material_id}`).toBeLessThanOrEqual(40); // v0.5.39: essence is the main gate and may pass 40
        expect(['log', 'bark', 'root', 'wisp_dust', 'soul_dust', 'holy_dust', 'earth_crystal'], `${id} r${rk}`).not.toContain(x.material_id);
        expect(DB.items[x.material_id], `${id} r${rk} unknown item ${x.material_id}`).toBeTruthy();
      }
    }
  };
  it('every live path skill has an explicit recipe at ranks 1-10, 10-40 per material', () => {
    for (const id of LIVE_SKILLS) check(skillCosts.filter((r) => r.skill_id === id), id);
  });
  it('every live passive node too', () => {
    for (const id of LIVE_NODES) check(passiveCosts.filter((r) => r.node_id === id), id);
  });
});

describe('recipes follow the map (v0.3.0 rules)', () => {
  const ESS = ['monster_essence', 'nature_essence', 'elemental_essence', 'spirit_essence']; // v0.5.34: + the Spirit skills
  const WOOD = ['dust', 'fiber'];
  const rank = (id: string, rk: number) => skillCosts.filter((r) => r.skill_id === id && r.rank === rk);
  it('v0.5.39: from rank 6 up no recipe uses Fur, Wool or Feather; Wool and Feather appear only on ranks 1 and 5', () => {
    const bad = skillCosts.filter((r) => LIVE_SKILLS.includes(r.skill_id) && ((r.rank >= 6 && ['fur', 'wool', 'feather'].includes(r.material_id)) || ([2, 3, 4].includes(r.rank) && ['wool', 'feather'].includes(r.material_id))));
    expect(bad.map((r) => `${r.skill_id} r${r.rank} ${r.material_id}`)).toEqual([]);
  });
  it('every rank from 6 up uses a Whisperwood material', () => {
    for (const id of LIVE_SKILLS) for (let rk = 6; rk <= 10; rk++) expect(rank(id, rk).some((r) => WOOD.includes(r.material_id)), `${id} r${rk}`).toBe(true);
  });
  it('exactly four recipes use the Hollow Antler: rank 10 of Earthbreaker, Flame Cleave, Fire Bolt, Chain Spark', () => {
    expect(skillCosts.filter((r) => r.material_id === 'hollow_antler').map((r) => `${r.skill_id}:${r.rank}`).sort())
      .toEqual(['chain_spark:10', 'earthbreaker:10', 'fire_bolt:10', 'flame_cleave:10']);
  });
  it('essence stays the main cost: no other material (but Copper) asks for more', () => {
    for (const id of LIVE_SKILLS) for (let rk = 1; rk <= 10; rk++) {
      const rows = rank(id, rk);
      const ess = rows.find((r) => ESS.includes(r.material_id))!.quantity;
      for (const r of rows) if (!ESS.includes(r.material_id) && r.material_id !== 'copper_coin') expect(r.quantity, `${id} r${rk} ${r.material_id}`).toBeLessThanOrEqual(ess);
    }
  });
});

describe('drops (v0.2.9 rules)', () => {
  it('nothing but Copper drops more than 3 from one kill', () => {
    const over = drops.filter((d) => d.item_id !== 'copper_coin' && (d.max_qty > 3 || d.min_qty > 3));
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
    const junk = ['fire_crystal', 'broken_twig', 'torn_cloth', 'lost_button', 'pasture_bell', 'cracked_shell'];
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
    const NEW = new Set(['bone', 'sharp_tooth', 'thick_hide', 'iron_ore', 'rune_stone', 'chieftains_sigil', 'diamond', 'ancient_relic', /* v0.5.39: chibi-only icons (no legacy icons/ copy) */ 'oak_wand', 'ember_wand', 'elder_staff', 'greatsword', 'double_axe', 'magic_sword', 'quarterstaff', 'cracked_lantern', /* v0.5.43 */ 'split_chestnut_burr', 'clinging_seed_pods', 'banded_snail_shell', 'wrapped_silk_parcel', 'prayer_candle_stub', 'curled_horn_flake', 'speckled_eggshell', 'patched_goblin_pouch', 'cracked_burial_urn', 'glazed_pottery_shard', /* v0.5.44: chibi-only */ 'grotto_relic', 'sunstone_blade', 'sunstone_vest', 'amber_charm', /* v0.5.53: quest-only items, chibi-only */ 'mouse_pelt', 'clean_wool', 'crow_quill', 'bank_flint', 'polished_stone', 'wisp_glimmer', 'canopy_tendril', 'bog_reed', 'stag_tine', 'rough_scrap', 'forge_stone', 'lamp_flint', 'spirit_mote', 'bottled_spirit', 'boar_pelt', 'tough_hide', 'tanning_scrap', 'grotto_wick']); // v0.5.34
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
  it('v0.5.3: Power Strike rank 1 costs 5 Monster Essence, 2 Training Scrolls (no Copper, v0.5.21c)', () => {
    const r1 = Object.fromEntries(skillCosts.filter((r) => r.skill_id === 'power_strike' && r.rank === 1).map((r) => [r.material_id, r.quantity]));
    expect(r1).toEqual({ monster_essence: 24, training_scroll: 10 }); // v0.5.49: Essence + Training Scrolls only
  });
});

describe('material families (v0.5.31)', () => {
  it('the merged-away ids are gone from items, drops, costs, exchange and gear mats', () => {
    const old = ['twig', 'branch', 'dry_root', 'tough_root', 'pebble', 'clay', 'stone_chunk', 'earth_grit', 'copper_nail', 'toad_gland', 'fire_crystal'];
    for (const id of old) expect(DB.items[id], id).toBeUndefined();
    const used = [...drops.map((d) => d.item_id), ...skillCosts.map((r) => r.material_id), ...passiveCosts.map((r) => r.material_id),
      ...tab<{ input_item_id: string }>('exchange').map((r) => r.input_item_id),
      ...tab<{ mat_a: string; mat_b: string }>('gear_upgrade_mats').flatMap((r) => [r.mat_a, r.mat_b]),
      ...tab<{ item_id: string }>('gear_materials').map((r) => r.item_id)];
    expect(used.filter((id) => !DB.items[id])).toEqual([]);
  });
  it('Wood drops only from plant mobs (Thornling, Moss Lurker, Old Stump)', () => {
    expect(drops.filter((d) => d.item_id === 'wood').map((d) => d.monster_id).sort()).toEqual(['moss_lurker', 'old_stump', 'thornling']);
  });
});

describe('22 materials and the drop rules (v0.5.39)', () => {
  const COMMON = ['fur', 'wool', 'feather', 'leather_scrap', 'stone', 'wood', 'fiber', 'dust', 'metal_scrap'];
  const UNCOMMON = ['earth_shard', 'fire_shard', 'lightning_shard', 'soul_shard', 'bone', 'sharp_tooth', 'thick_hide', 'iron_ore', 'rune_stone'];
  const RARE = ['hollow_antler', 'chieftains_sigil', 'diamond', 'ancient_relic'];
  const GONE_ITEMS = ['log', 'ice_shard', 'cursed_dust', 'holy_essence', 'root', 'bark', 'earth_crystal', 'gem_stone', 'soul_dust', 'holy_dust', 'wisp_dust'];
  const PLANTS = ['thornling', 'moss_lurker', 'old_stump'];
  const ANIMALS = ['field_mouse', 'wool_sheep', 'crow', 'burrow_mole', 'boar', 'angry_bull', 'moss_wolf', 'briar_boar', 'hollow_stag', 'frost_moth', 'spark_bug', 'ember_beetle', 'mire_toad', 'soul_silk_widow'];
  const dropsOf = (m: string) => drops.filter((d) => d.monster_id === m).map((d) => d.item_id);
  it('exactly 22 materials carry a rarity, 9 / 9 / 4, and the old ids are gone', () => {
    const rated = Object.values(DB.items).filter((i) => i.rarity);
    expect(rated.filter((i) => i.rarity === 'common').map((i) => i.id).sort()).toEqual([...COMMON].sort());
    expect(rated.filter((i) => i.rarity === 'uncommon').map((i) => i.id).sort()).toEqual([...UNCOMMON].sort());
    expect(rated.filter((i) => i.rarity === 'rare').map((i) => i.id).sort()).toEqual([...RARE].sort());
    for (const id of GONE_ITEMS) expect(DB.items[id], id).toBeUndefined();
  });
  it('no recipe, drop, exchange row or passive mentions a removed material', () => {
    const used = [...drops.map((d) => d.item_id), ...skillCosts.map((r) => r.material_id), ...passiveCosts.map((r) => r.material_id), ...tab<{ input_item_id: string }>('exchange').map((r) => r.input_item_id)];
    expect(used.filter((id) => GONE_ITEMS.includes(id))).toEqual([]);
  });
  it('Wood only from plant mobs; no animal drops Metal Scrap or both Fur and Wool', () => {
    for (const d of drops) if (['wood', 'bark'].includes(d.item_id)) expect(PLANTS, d.monster_id).toContain(d.monster_id);
    for (const m of ANIMALS) {
      expect(dropsOf(m), m).not.toContain('metal_scrap');
      expect(dropsOf(m).includes('fur') && dropsOf(m).includes('wool'), `${m} fur+wool`).toBe(false);
    }
  });
  it('the four removed mobs are gone from monsters, drops and map', () => {
    for (const m of ['possessed_mouse', 'night_stump', 'dusk_wisp', 'lantern_wisp']) {
      expect(DB.monsters[m], m).toBeUndefined();
      expect(drops.some((d) => d.monster_id === m), m).toBe(false);
    }
    expect(DB.monsters.frost_moth.level).toBe(8);
  });
  it('rares: Hollow Antler from the Stag; the other three have no drop row yet (v0.5.44: Bone drops from Crag Ram and Ridge Hawk)', () => {
    expect(drops.filter((d) => d.item_id === 'hollow_antler').map((d) => d.monster_id)).toEqual(['hollow_stag']);
    for (const id of ['chieftains_sigil', 'diamond', 'ancient_relic']) expect(drops.some((d) => d.item_id === id), id).toBe(false);
  });
  it('Warrior and Magician have seven skills each; Root Lash and Spirit Flow are Magician skills', () => {
    const by = (p: string) => Object.values(DB.skills).filter((s) => s.path_id === p).map((s) => s.id).sort();
    expect(by('warrior')).toEqual(['dig_in', 'earthbreaker', 'flame_cleave', 'power_strike', 'rage', 'soul_crush', 'soul_drain']);
    expect(by('magician')).toEqual(['chain_spark', 'fire_bolt', 'magic_bolt', 'mana_shield', 'root_lash', 'spirit_flow', 'thorn_volley']);
    expect(DB.skills.root_lash.class_id).toBe('mage');
    expect(DB.skills.spirit_flow.prev_skill_id).toBe('mana_shield');
  });
  it('locked recipes: spot checks on the first and last ranks', () => {
    const at = (s: string, r: number) => Object.fromEntries(skillCosts.filter((x) => x.skill_id === s && x.rank === r).map((x) => [x.material_id, x.quantity]));
    expect(at('rage', 1)).toEqual({ monster_essence: 22, training_scroll: 6, wool: 6 });
    expect(at('soul_crush', 5)).toEqual({ spirit_essence: 110, stone: 32, feather: 28, training_scroll: 16, soul_shard: 15, bone: 9, rune_stone: 7, ancient_relic: 1 });
    expect(at('chain_spark', 5)).toEqual({ elemental_essence: 108, metal_scrap: 32, training_scroll: 16, bone: 6, lightning_shard: 15, iron_ore: 8, rune_stone: 6, diamond: 1 });
    expect(at('spirit_flow', 3)).toEqual({ spirit_essence: 60, dust: 20, fiber: 18, training_scroll: 12, soul_shard: 8, rune_stone: 4 });
  });
});

describe('skill tree layout (v0.5.39)', () => {
  it('every Warrior / Magician path skill has a TREE_LAYOUT node, and none sits in the wrong tree', async () => {
    const Sk = await import('../src/systems/Skills');
    for (const pid of ['warrior', 'magician']) {
      const nodes = Object.keys(Sk.TREE_LAYOUT[pid].nodes).sort();
      const skills = Sk.pathSkills(pid).map((s) => s.id).sort();
      expect(nodes).toEqual(skills);
    }
  });
});

describe('v0.5.49 Bone, recipes, tree', () => {
  const at = (s: string, r: number) => Object.fromEntries(skillCosts.filter((x) => x.skill_id === s && x.rank === r).map((x) => [x.material_id, x.quantity]));
  it('Old Bone is retired; Bone drops 1-4% from Boar, Angry Bull, Moss Wolf, Briar Boar', () => {
    expect(DB.items.old_bone).toBeUndefined();
    expect(drops.some((d) => d.item_id === 'old_bone')).toBe(false);
    for (const m of ['boar', 'angry_bull', 'moss_wolf', 'briar_boar']) {
      const d = drops.find((x) => x.monster_id === m && x.item_id === 'bone')!;
      expect(d.drop_rate, m).toBeGreaterThanOrEqual(1); expect(d.drop_rate, m).toBeLessThanOrEqual(4); // v0.5.53: Uncommon
    }
  });
  it('every rank of every skill asks for Training Scrolls', () => {
    for (const s of Object.keys(DB.skills)) for (const rk of new Set(skillCosts.filter((x) => x.skill_id === s).map((x) => x.rank))) expect(at(s, rk).training_scroll, `${s} r${rk}`).toBeGreaterThan(0);
  });
  it('Rank 1-2 cuts', () => {
    expect(at('power_strike', 1).fur).toBeUndefined();
    expect(at('power_strike', 2).leather_scrap).toBe(10);
    expect(at('dig_in', 1)).toMatchObject({ feather: 6, wool: 6 });
    expect(at('magic_bolt', 1).wool).toBeUndefined();
    expect(at('mana_shield', 1).wool).toBe(6);
    expect(at('mana_shield', 2).stone).toBe(10);
    expect(at('thorn_volley', 1)).toMatchObject({ leather_scrap: 4 });
    expect(at('spirit_flow', 1).feather).toBeUndefined();
  });
  it('Chain Spark follows Fire Bolt; Root Lash and Chain Spark do not share a slot', async () => {
    const Sk = await import('../src/systems/Skills');
    expect(DB.skills.chain_spark.prev_skill_id).toBe('fire_bolt');
    expect(DB.skills.root_lash.prev_skill_id).toBe('thorn_volley');
    const n = Sk.TREE_LAYOUT.magician.nodes;
    expect(n.chain_spark.r).toBe(n.fire_bolt.r);
    expect(n.root_lash.r).toBe(n.thorn_volley.r);
  });
});
