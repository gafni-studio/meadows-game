/** v0.5.31: material consolidation. Old ids in a save become their replacement (stacks merge); dead items vanish. */
import type { PlayerData } from './Player';

export const MATERIAL_ALIAS: Record<string, string> = {
  twig: 'fur', branch: 'wood', dry_root: 'wood', tough_root: 'wood',
  pebble: 'stone', clay: 'stone', stone_chunk: 'stone', earth_grit: 'earth_shard',
  copper_nail: 'metal_scrap', toad_gland: 'fiber', heartwood: 'wood', moss_fiber: 'fiber', // v0.5.32: renamed
  // v0.5.39: the 22-material set
  bark: 'wood', root: 'wood', log: 'wood', wisp_dust: 'dust', soul_dust: 'dust', holy_dust: 'dust', cursed_dust: 'dust',
  earth_crystal: 'earth_shard', holy_essence: 'soul_shard', ice_shard: 'metal_scrap', gem_stone: 'diamond',
};
export const REMOVED_ITEMS = ['fire_crystal', 'broken_twig', 'lost_button', 'torn_cloth', 'cracked_shell', 'pasture_bell'];

function fold(counts: Record<string, number>): void {
  for (const id of Object.keys(counts)) {
    const to = MATERIAL_ALIAS[id];
    if (to) { counts[to] = (counts[to] ?? 0) + counts[id]; delete counts[id]; }
    else if (REMOVED_ITEMS.includes(id)) delete counts[id];
  }
}

function foldSlots(slots: (string | null)[]): void {
  const seen = new Set<string>();
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    if (!s) continue;
    const to = MATERIAL_ALIAS[s] ?? (REMOVED_ITEMS.includes(s) ? null : s);
    // Two old stacks can land on one new id: keep the first slot, free the rest (counts already merged).
    slots[i] = to && seen.has(to) ? null : to;
    if (to) seen.add(to);
  }
}

export function migrateMaterials(p: PlayerData): void {
  for (const c of [p.inventory, p.storage]) if (c) fold(c);
  for (const s of [p.bagSlots, p.storageSlots]) if (s) foldSlots(s);
}
