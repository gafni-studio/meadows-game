/**
 * v0.5.53: quest-only items. No quest consumes a crafting or upgrade material: each material turn-in is a dedicated item
 * that drops from the step's mobs only while the quest is on the step (and until the Hero holds enough).
 * `steps` is the first and last quest step it can drop on (collect step to turn-in step).
 */
import type * as P from '../Player';
import { isActive, state } from './state';

export interface QuestDrop { item: string; line: string; steps: [number, number]; need: number; mobs: Record<string, number>; qty?: [number, number] }

/** Rates are percent per kill. Chosen near the yield of the material each one replaced. */
export const QUEST_DROPS: QuestDrop[] = [
  { item: 'mouse_pelt', line: 'ql_warrior', steps: [4, 5], need: 10, mobs: { field_mouse: 100 }, qty: [1, 1] },
  { item: 'clean_wool', line: 'ql_magician', steps: [2, 3], need: 6, mobs: { wool_sheep: 55 }, qty: [1, 2] },
  { item: 'crow_quill', line: 'ql_magician', steps: [2, 3], need: 4, mobs: { crow: 45 }, qty: [1, 2] },
  { item: 'clean_wool', line: 'ql_warm_coat', steps: [2, 2], need: 12, mobs: { wool_sheep: 55, golden_sheep: 80 }, qty: [1, 2] },
  { item: 'bank_flint', line: 'ql_crack', steps: [3, 3], need: 10, mobs: { burrow_mole: 40, earth_sprite: 40 }, qty: [1, 2] },
  { item: 'polished_stone', line: 'ql_dirt_keeps', steps: [2, 2], need: 10, mobs: { burrow_mole: 40, earth_sprite: 40 }, qty: [1, 2] },
  { item: 'wisp_glimmer', line: 'ql_lanterns', steps: [2, 2], need: 4, mobs: { wisp: 40 }, qty: [1, 2] },
  { item: 'canopy_tendril', line: 'ql_branches', steps: [2, 2], need: 4, mobs: { moss_lurker: 35, thornling: 30 }, qty: [1, 2] },
  { item: 'bog_reed', line: 'ql_hollow', steps: [2, 4], need: 3, mobs: { mire_toad: 40 }, qty: [1, 2] },
  { item: 'wisp_glimmer', line: 'ql_secret_shrine', steps: [1, 1], need: 3, mobs: { wisp: 40, lantern_wisp: 40 }, qty: [1, 2] },
  // v0.5.92: Solhaven's gathers all come from its own Crag Rams (wool, hide and the burrs caught in their fleece; nothing from hawks).
  // Rates aim at about 8-14 kills per gather.
  { item: 'tough_hide', line: 'ql_sol_forge', steps: [2, 2], need: 6, mobs: { sun_ram: 55 }, qty: [1, 1] },
  { item: 'burr_sprig', line: 'ql_sol_reagent', steps: [2, 2], need: 6, mobs: { sun_ram: 55 }, qty: [1, 1] },
  { item: 'burr_sprig', line: 'ql_sol_nook', steps: [1, 1], need: 3, mobs: { sun_ram: 30 }, qty: [1, 1] },
  { item: 'clean_wool', line: 'ql_sol_cloaks', steps: [2, 2], need: 8, mobs: { sun_ram: 60 }, qty: [1, 2] },
  { item: 'supple_ramhide', line: 'ql_sol_lamps', steps: [2, 2], need: 4, mobs: { sun_ram: 35 }, qty: [1, 1] },
  { item: 'clean_wool', line: 'ql_pa_hides', steps: [2, 2], need: 10, mobs: { sun_ram: 60 }, qty: [1, 2] },
  { item: 'tanning_scrap', line: 'ql_pa_hides', steps: [2, 2], need: 6, mobs: { sun_ram: 50 }, qty: [1, 1] },
  { item: 'shrine_wax_seal', line: 'ql_cold_shrine', steps: [4, 5], need: 3, mobs: { frost_moth: 100 }, qty: [1, 1] }, // v0.5.74; issue #230: every Frost Moth, so the source is unmistakable
  { item: 'grotto_wick', line: 'ql_pa_relic', steps: [1, 1], need: 1, mobs: { ridge_hawk: 15 }, qty: [1, 1] },
  { item: 'hearth_rune_fragment', line: 'ql_wc_stones', steps: [2, 2], need: 20, mobs: { cairn_golem: 67 }, qty: [1, 1] }, // v0.5.100: ~30 golems
];

/**
 * Issue #230: where the tracker points a gathering step, item by item (the first item still short wins). The Cold Altar asks
 * for Frost Moth seals and a Shrine Wisp candle in two maps; without this the tracker gave no place and the names misled.
 */
export const GATHER_AREA: Record<string, Array<[item: string, area: string]>> = {
  'ql_cold_shrine:4': [['shrine_wax_seal', 'forest_shrine'], ['prayer_candle_stub', 'veil_glade']],
  // v0.5.92: the Solhaven gathers point at the area each was planned for
  'ql_sol_forge:2': [['tough_hide', 'pilgrims_road']],
  'ql_sol_reagent:2': [['burr_sprig', 'pilgrims_road']],
  'ql_sol_cloaks:2': [['clean_wool', 'pilgrims_road']],
  'ql_sol_nook:1': [['burr_sprig', 'pilgrims_road']],
  'ql_pa_hides:2': [['clean_wool', 'sunlit_ridge'], ['tanning_scrap', 'sunlit_ridge']],
  'ql_sol_lamps:2': [['supple_ramhide', 'sunlit_ridge']],
  'ql_wc_stones:2': [['hearth_rune_fragment', 'windcrest_ruins']], // v0.5.100
};
export function gatherArea(p: P.PlayerData, key: string, need: Record<string, number> | undefined): string | undefined {
  for (const [item, area] of GATHER_AREA[key] ?? []) if ((p.inventory[item] ?? 0) < (need?.[item] ?? 1)) return area;
  return undefined;
}

/** v0.5.92: quest items no quest drops any more (old Solhaven turn-ins); old saves may still hold them, so they stay quest items. */
const RETIRED = ['rough_scrap', 'forge_stone', 'spirit_mote', 'bottled_spirit', 'boar_pelt', 'lamp_flint'];
export const QUEST_ITEM_IDS = new Set(QUEST_DROPS.map((d) => d.item).concat(RETIRED, ['stag_tine', 'cave_bug_husk', 'glowing_cave_crystal', 'cracked_bank_stone', 'smoldering_scale', 'live_ember', 'cracked_lantern']));
export const isQuestItem = (id: string): boolean => QUEST_ITEM_IDS.has(id);

/** What this mob can drop for the Hero's active quest steps: [item, percent, lo, hi]. Stops once the bag holds what the quests want. */
export function questDropsFor(p: P.PlayerData, monsterId: string): Array<[string, number, number, number]> {
  const out: Array<[string, number, number, number]> = [];
  const wanted: Record<string, number> = {};
  const live = QUEST_DROPS.filter((d) => isActive(p, d.line) && state(p, d.line).step >= d.steps[0] && state(p, d.line).step <= d.steps[1]);
  for (const d of live) wanted[d.item] = Math.max(wanted[d.item] ?? 0, d.need);
  for (const d of live) {
    const rate = d.mobs[monsterId];
    if (rate && (p.inventory[d.item] ?? 0) < wanted[d.item] && !out.some((o) => o[0] === d.item)) out.push([d.item, rate, d.qty?.[0] ?? 1, d.qty?.[1] ?? 1]);
  }
  return out;
}
