/**
 * v0.5.37: Solhaven, Meadows' first large city. Pure rules (no Phaser): the Lv 10 gate and the four sealed spoke arches.
 * The geometry is `AREAS.solhaven`; the quests are `ql_sol_*` (data/skill_quests.json, systems/quests/maps.ts).
 */
export const SOLHAVEN_LEVEL = 10;
export const gateOpen = (level: number): boolean => level >= SOLHAVEN_LEVEL;
export const GATE_CLOSED_MSG = `Solhaven's gate opens at Level ${SOLHAVEN_LEVEL}. The lanterns will wait for you.`;

/** The four planned outbound spokes (secret ids in `AREAS.solhaven.secrets`): sealed for now; inspecting one shows its lore. */
export const SPOKES: Record<string, { name: string; lore: string }> = {
  spoke_east: { name: "Pilgrim's Ascent", lore: "Pilgrim's Ascent (Lv 10-12): the east road is sealed with rope and wax. The wardens say it opens soon." },
  spoke_north: { name: 'Highland Sanctum', lore: 'Highland Sanctum: the north arch is barred. Old bells ring behind it, but the way is not ready.' },
  spoke_vault: { name: 'Sunken Catacombs', lore: 'Sunken Catacombs: a cold draught slips under the stone door. The vault stays shut for now.' },
  spoke_sky: { name: 'Skybridge Terrace', lore: 'Skybridge Terrace: the bridge beyond this arch is still being built. Not yet.' },
};
