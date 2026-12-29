/**
 * The mechanics of each quest step, keyed by "line:step" (moved out of Quests.ts).
 * Text, rewards and gates are in data/skill_quests.json; pages in data/quest_dialogue.json.
 */
import type * as P from '../Player';
import { isDone } from './state';
import { SOLHAVEN_LEVEL } from '../solhaven';

/** Items turned in (consumed) at this step. v0.5.53: only quest-only items (see items.ts), never crafting materials. Keyed by line+step. */
export const COLLECT: Record<string, Record<string, number>> = {
  'ql_warrior:5': { mouse_pelt: 10 },
  'ql_magician:3': { clean_wool: 6, crow_quill: 4 },
  'ql_crack:3': { bank_flint: 10 },
  'ql_hot:2': { warm_grain: 6 },
  'ql_hot:3': { live_ember: 1 },
  'ql_warm_coat:2': { clean_wool: 12 },
  'ql_dirt_keeps:2': { polished_stone: 10 },
  // v0.3.0 Whisperwood chain
  'ql_lanterns:2': { wisp_glimmer: 4 },
  'ql_branches:2': { canopy_tendril: 4 },
  'ql_hollow:4': { bog_reed: 3 },
  'ql_antlers:2': { stag_tine: 1 },
  'ql_cold_shrine:5': { shrine_wax_seal: 3, prayer_candle_stub: 1 }, // v0.5.74: taken at the altar when it is relit
  'ql_secret_lantern:2': { prayer_candle_stub: 5 }, // v0.5.65: A Light Worth Mending, extra step
  'ql_secret_shrine:1': { wisp_glimmer: 3 }, // v0.5.36: offered at the Lantern Shrine (INSPECT), no NPC
  // v0.5.37: Solhaven
  // v0.5.92: every Solhaven gather is a quest item from the Crag Rams of Solhaven's own roads
  'ql_sol_forge:2': { tough_hide: 6 },
  'ql_sol_reagent:2': { burr_sprig: 6 },
  'ql_sol_nook:1': { burr_sprig: 3 }, // the rooftop nook shrine (INSPECT), no NPC
  // v0.5.43: Whisperwood and Solhaven side quests
  'ql_silk_veil:2': { wrapped_silk_parcel: 2 },
  'ql_sol_cloaks:2': { clean_wool: 8 },
  'ql_sol_lamps:2': { supple_ramhide: 4 }, // v0.5.92: Straps for the Bellows
  // v0.5.44: Pilgrim's Ascent
  'ql_pa_hides:2': { clean_wool: 10, tanning_scrap: 6 },
  'ql_dirt_cave:3': { cave_bug_husk: 3, glowing_cave_crystal: 3 }, // v0.5.53: quest-only items, not materials
  'ql_pa_relic:1': { grotto_wick: 1 }, // the Weeping Grotto lantern pool (INSPECT), no NPC
  'ql_wc_stones:2': { hearth_rune_fragment: 20 }, // v0.5.100: Stones That Remember (Keeper Tomas mends the core)
};
/** Items shown as progress on a step before they are turned in (not consumed there). */
export const PREVIEW: Record<string, Record<string, number>> = {
  'ql_warrior:4': { mouse_pelt: 10 },
  'ql_magician:2': { clean_wool: 6, crow_quill: 4 },
  'ql_hollow:2': { bog_reed: 3 },
  'ql_cold_shrine:4': { shrine_wax_seal: 3, prayer_candle_stub: 1 }, // v0.5.74: counts while gathering; used up at the altar (step 5)
};
/** Steps that finish by themselves once their PREVIEW items are in the bag (toast shown). */
export const BAG_ADVANCE: Record<string, string> = {
  'ql_magician:2': 'Return to Tamsin.',
  'ql_cold_shrine:4': 'Seals and candle in hand. Light the altar in the Forest Shrine.',
  'ql_hollow:2': 'Three bundles. Now follow the stag’s tracks along the Briar Trail.',
};

/** Named mob that must die on this step. */
export const KILL: Record<string, string> = {
  'ql_blood:3': 'wool_shoulder',
  'ql_crack:4': 'bank_cracker',
  'ql_hot:3': 'cinderback',
  'ql_antlers:2': 'hollow_stag',
  'ql_wc_elder:2': 'elder_cairn', // v0.5.100: the kill moves the quest on by itself (windcrest.ts KILL_ADVANCE)
};
export const KILL_LINE: Record<string, { line: string; step: number }> = {};
for (const [k, id] of Object.entries(KILL)) {
  const [line, step] = k.split(':');
  KILL_LINE[id] = { line, step: Number(step) };
}

/** Counted hunts (any of the listed regulars). Keyed by line+step. */
export const HUNT: Record<string, Record<string, number>> = {
  'ql_warrior:4': { field_mouse: 5 },
  'ql_dirt_path:2': { crow: 4 },
  'ql_dirt_path:4': { burrow_mole: 5, earth_sprite: 5 },
  'ql_lanterns:2': { wisp: 6 },
  'ql_branches:2': { moss_lurker: 5, thornling: 3 },
  // v0.5.29: the Hunting chain (Wren) and the Shrine Camp hunt
  'ql_hunt_1:2': { wisp: 30 },
  'ql_hunt_2:2': { thornling: 20 },
  'ql_hunt_3:2': { moss_lurker: 10 },
  'ql_shrine_hunt:2': { shrine_wisp: 8, moss_wolf: 6 },
  'ql_secret_nod:1': { soul_silk_widow: 15, briar_boar: 20 }, // v0.5.36; issue #234: the Briar Trail
  'ql_sol_bounty:2': { sun_ram: 6 }, // v0.5.37; v0.5.92: Pilgrim's Road
  // v0.5.43
  'ql_silk_veil:2': { soul_silk_widow: 6 },
  'ql_cold_shrine:6': { wraith: 3 }, // v0.5.74: the ambush at the relit altar
  'ql_sol_embers:2': { sun_ram: 6, ridge_hawk: 8 }, // v0.5.92: The Herb Ledges, Cairn Ridge
  'ql_pa_road:2': { sun_ram: 8 }, // v0.5.44: Pilgrim's Ascent
  'ql_pa_hawks:2': { ridge_hawk: 8 },
  'ql_dirt_cave:3': { ember_beetle: 5, spark_bug: 4 }, // v0.5.53: Into the Dirt Cave (Lv 5)
  'ql_wc_watch:3': { wild_lynx: 30 }, // v0.5.100: The Cold Watch (Windcrest Ruins)
};
/** v0.5.43: where the tracker points a hunt step when the foes live in several areas (default: first area with a spawn zone). */
export const HUNT_AREA: Record<string, string> = {
  'ql_silk_veil:2': 'briar_trail',
  'ql_cold_shrine:6': 'forest_shrine',
  'ql_secret_nod:1': 'briar_trail', // issue #234
  // v0.5.92: the Solhaven hunts point at the area they were planned for (kills anywhere still count)
  'ql_sol_bounty:2': 'pilgrims_road',
  'ql_pa_road:2': 'pilgrims_road',
  'ql_pa_hawks:2': 'sunlit_ridge',
  'ql_sol_embers:2': 'sunlit_ridge',
  'ql_wc_watch:3': 'windcrest_ruins',
};

/** Place to reach: area and optional x-range in tiles. */
export const REACH: Record<string, { area: string; xMin?: number; xMax?: number }> = {
  // v0.3.0: the far ground of Meadow East; the Banks start at Dirt Banks.
  'ql_blood:2': { area: 'meadow_east', xMin: 118 },
  'ql_crack:2': { area: 'dirt_banks_west' },
  'ql_dirt_path:3': { area: 'dirt_banks_west' },
  'ql_dirt_cave:2': { area: 'dirt_banks_east' }, // v0.5.53
  'ql_mist:2': { area: 'whisperwood_camp' }, // v0.5.29: Wren moved to the camp past the bog
  'ql_hollow:3': { area: 'stag_hollow' }, // v0.5.66: the Hollow is its own map at the end of the Briar Trail,
};

export const DUMMY: Record<string, number> = { 'ql_warrior:2': 3 };
/** v0.5.14: a post hit below this damage is nullified ("Too weak") and does not count; about level 2 to land one. */
export const DUMMY_MIN_DMG = 15;

/** Steps completed by a conversation with their NPC (advance, or complete on the last step). */
export const TALKSTEP = new Set([
  'ql_intro:1', 'ql_intro:2', 'ql_intro:4', 'ql_intro:6', 'ql_intro:8', // v0.5.10: eight steps
  'ql_warrior:1', 'ql_warrior:3', 'ql_magician:1', 'ql_quiet_work:1', 'ql_quiet_work:3',
  'ql_warm_coat:1', 'ql_dirt_path:1', 'ql_blood:1', 'ql_dirt_keeps:1',
  'ql_mist:1', 'ql_mist:3', 'ql_lanterns:1', 'ql_branches:1', 'ql_hollow:1', 'ql_antlers:1',
  'ql_hunt_1:1', 'ql_hunt_2:1', 'ql_hunt_3:1', 'ql_shrine_hunt:1', 'ql_shrine_word:1', 'ql_shrine_word:2', 'ql_shrine_word:3', // v0.5.29
  'ql_sol_welcome:1', 'ql_sol_welcome:2', 'ql_sol_welcome:3', 'ql_sol_welcome:4', 'ql_sol_forge:1', 'ql_sol_reagent:1', 'ql_sol_bounty:1', // v0.5.37: Solhaven
  'ql_silk_veil:1', 'ql_cold_shrine:1', 'ql_cold_shrine:3', 'ql_cold_shrine:7', 'ql_warning_east:1', 'ql_warning_east:2', 'ql_sol_cloaks:1', 'ql_sol_lamps:1', 'ql_sol_embers:1', // v0.5.43
  'ql_dirt_cave:1', 'ql_pa_road:1', 'ql_pa_hides:1', 'ql_pa_hawks:1', // v0.5.44: Pilgrim's Ascent
  'ql_wc_watch:1', 'ql_wc_stones:1', 'ql_wc_elder:1', 'ql_wc_elder:4', // v0.5.100: Keeper Tomas
]);
/** Steps where the NPC only answers "not yet" (the player is doing something). */
export const WAIT_ONLY = new Set(['ql_cold_shrine:2', 'ql_cold_shrine:4', 'ql_cold_shrine:5', 'ql_quiet_work:2', 'ql_magician:2', 'ql_mist:2', 'ql_hollow:2', 'ql_hollow:3',
  'ql_wc_watch:2', 'ql_wc_stones:3', 'ql_wc_elder:3']); // v0.5.100: the journal and the brazier

/** Steps completed by something the player does. */
export const ACTION: Record<string, string> = {
  'ql_intro:3': 'buy_strawberry', 'ql_intro:5': 'eat_berry_q', 'ql_intro:7': 'spend_point', // v0.3.1: the chest steps are gone
};

/** Small gifts, handed over when a step finishes (and shown on the rewards screen). */
export interface Gift { coins?: number; items?: Record<string, number>; flavor?: string }
export const GIFT: Record<string, Gift> = {
  'ql_intro:1': { coins: 5 },
  'ql_intro:2': { items: { blueberry: 2 }, flavor: 'Two blueberries, on the house.' }, // v0.5.19: not her shop line
  'ql_intro:5': { items: { meadow_dew: 5 }, flavor: 'Go see Calden. He teaches what a swing is worth.' },
  'ql_intro:6': { items: { clear_dew: 5 } },
  'ql_intro:7': { items: { strawberry: 2 }, flavor: 'Calden is waiting for you again. He doesn’t like waiting.' },
};

/** v0.5.92: Cairn Ridge's level range starts here (Pilgrim's Road starts at SOLHAVEN_LEVEL). */
export const RIDGE_LEVEL = 11;
/** v0.5.100: Windcrest Ruins' range starts here (The Elder Cairn one level later). */
export const WINDCREST_LEVEL = 12;

/**
 * v0.5.92: a page set chosen by what the Hero has already done (`<line>:<step>:<kind>:<variant>`; falls back to the plain key).
 * Elder Orion's first meeting is whichever of Carry the Warning East and Welcome to Solhaven comes first.
 */
export const PAGE_VARIANT: Record<string, (p: P.PlayerData) => string | undefined> = {
  'ql_sol_welcome:1': (p) => (isDone(p, 'ql_warning_east') ? 'met' : undefined),
  'ql_warning_east:2': (p) => (isDone(p, 'ql_sol_welcome') || (p.questLog?.ql_sol_welcome?.step ?? 0) > 1 ? 'met' : undefined),
};

/** Quests that start by themselves once their condition holds. */
export const AUTO_START: Record<string, (p: P.PlayerData) => boolean> = {
  ql_intro: () => true,
  ql_warrior: (p) => isDone(p, 'ql_intro'),
  ql_magician: (p) => (p.skillRanks.power_strike ?? 0) >= 1,
  ql_warm_coat: (p) => p.level >= 3 && isDone(p, 'ql_warrior'),
  ql_dirt_path: (p) => p.level >= 3 && isDone(p, 'ql_warrior'),
  ql_blood: (p) => p.level >= 4 && isDone(p, 'ql_warrior') && (p.skillRanks.power_strike ?? 0) >= 1, // v0.5.48: Rage waits for Power Strike rank 1
  ql_quiet_work: (p) => p.level >= 5 && isDone(p, 'ql_dirt_path'),
  ql_dirt_keeps: (p) => p.level >= 5 && isDone(p, 'ql_dirt_path'),
  ql_dirt_cave: (p) => p.level >= 5 && isDone(p, 'ql_dirt_path'), // v0.5.53: sends the Hero into the Dirt Cave
  // v0.3.0 Whisperwood chain: Pell opens it at level 6, Wren gives the rest by level.
  ql_mist: (p) => p.level >= 6 && isDone(p, 'ql_dirt_path'),
  ql_lanterns: (p) => isDone(p, 'ql_mist'),
  ql_branches: (p) => p.level >= 7 && isDone(p, 'ql_lanterns'),
  ql_hollow: (p) => p.level >= 8 && isDone(p, 'ql_branches'),
  ql_antlers: (p) => p.level >= 10 && isDone(p, 'ql_hollow'),
  // v0.5.29: Wren's Hunting chain, and the Shrine Camp quests
  ql_hunt_1: (p) => isDone(p, 'ql_lanterns'),
  ql_hunt_2: (p) => isDone(p, 'ql_hunt_1'),
  ql_hunt_3: (p) => isDone(p, 'ql_hunt_2'),
  ql_shrine_hunt: (p) => p.level >= 7 && isDone(p, 'ql_lanterns'),
  ql_shrine_word: (p) => isDone(p, 'ql_shrine_hunt'),
  // v0.5.37: Solhaven: the welcome starts on arrival (Lv 10+); the NPC quests follow it. v0.5.92: each opens at the bottom of
  // its area's range (Pilgrim's Road Lv 10, Cairn Ridge Lv 11); the levels match `gate_level` in skill_quests.
  ql_sol_welcome: (p) => p.level >= SOLHAVEN_LEVEL && !!p.questFlags?.visited_solhaven,
  ql_sol_forge: (p) => p.level >= SOLHAVEN_LEVEL && isDone(p, 'ql_sol_welcome'),
  ql_sol_reagent: (p) => p.level >= SOLHAVEN_LEVEL && isDone(p, 'ql_sol_welcome'),
  ql_sol_bounty: (p) => p.level >= SOLHAVEN_LEVEL && isDone(p, 'ql_sol_welcome'),
  // v0.5.43: the rest of Whisperwood, the bridge to Solhaven, and four Solhaven side quests
  ql_silk_veil: (p) => p.level >= 8 && isDone(p, 'ql_branches'),
  ql_cold_shrine: (p) => p.level >= 7 && !!p.questFlags?.visited_shrine_camp, // v0.5.74: alive the moment the Hero walks into the Shrine Camp (no Lanterns gate)
  ql_warning_east: (p) => p.level >= SOLHAVEN_LEVEL && isDone(p, 'ql_cold_shrine'),
  ql_sol_cloaks: (p) => p.level >= SOLHAVEN_LEVEL && isDone(p, 'ql_sol_welcome'),
  ql_sol_lamps: (p) => p.level >= RIDGE_LEVEL && isDone(p, 'ql_pa_hides'), // v0.5.92: Straps for the Bellows, Cairn Ridge
  ql_sol_embers: (p) => p.level >= RIDGE_LEVEL && isDone(p, 'ql_pa_hawks'), // v0.5.92: The Herb Ledges, Cairn Ridge
  // v0.5.44: Pilgrim's Ascent: Kestrel first (after Gate-Ready), then Torin and Lyra (Lv 11)
  ql_pa_road: (p) => p.level >= SOLHAVEN_LEVEL && isDone(p, 'ql_sol_bounty'),
  ql_pa_hides: (p) => p.level >= RIDGE_LEVEL && isDone(p, 'ql_pa_road'),
  ql_pa_hawks: (p) => p.level >= RIDGE_LEVEL && isDone(p, 'ql_pa_road'),
  // v0.5.100: Keeper Tomas's Windcrest arc (Lv 12-14); the levels match `gate_level` in skill_quests
  ql_wc_watch: (p) => p.level >= WINDCREST_LEVEL && isDone(p, 'ql_sol_welcome'),
  ql_wc_stones: (p) => p.level >= WINDCREST_LEVEL && isDone(p, 'ql_wc_watch'),
  ql_wc_elder: (p) => p.level >= WINDCREST_LEVEL + 1 && isDone(p, 'ql_wc_stones'),
};
/** Quests Calden starts by talking (marker `!`), once the condition holds. */
export const TALK_START: Record<string, (p: P.PlayerData) => boolean> = {
  ql_crack: (p) => p.level >= 5 && isDone(p, 'ql_dirt_path'),
  ql_hot: (p) => isDone(p, 'ql_crack'),
};
/** Quest items that also start their line when picked up or inspected. */
export const ITEM_START: Record<string, { line: string; ok: (p: P.PlayerData) => boolean }> = {
  cracked_bank_stone: { line: 'ql_crack', ok: (p) => isDone(p, 'ql_dirt_path') },
  smoldering_scale: { line: 'ql_hot', ok: (p) => isDone(p, 'ql_crack') },
  cracked_lantern: { line: 'ql_secret_lantern', ok: () => true }, // v0.5.36: rare Wisp / Lantern Wisp drop
};
/** The item a talk-started quest asks for on step 1 (consumed). */
export const STEP1_ITEM: Record<string, string> = { ql_crack: 'cracked_bank_stone', ql_hot: 'smoldering_scale', ql_secret_lantern: 'cracked_lantern' };

/** Lines that grant their skill at rank 1 on completion. Others only open training. */
export const GRANT_RANK = new Set(['ql_blood']);
export const PATH_REVEAL: Record<string, string> = { ql_warrior: 'Warrior Path revealed', ql_magician: 'Magician Path revealed' };

// ───────────────────────── v0.5.36: secret quests ─────────────────────────
// Hidden until triggered: no `!` anywhere beforehand (a line shows in the journal and over its NPC only once started).
/** Inspecting a hidden landmark (secret id) starts / finishes this line. */
export const INSPECT: Record<string, string> = { lantern_shrine: 'ql_secret_shrine', solhaven_nook: 'ql_sol_nook', grotto_pool: 'ql_pa_relic' }; // v0.5.37: + the Solhaven rooftop nook; v0.5.44: + the Weeping Grotto pool
/** v0.5.44: an inspect that only answers at a level (the pool wakes for a Lv 11+ Hero). */
export const INSPECT_LEVEL: Record<string, number> = { ql_pa_relic: RIDGE_LEVEL, ql_sol_nook: SOLHAVEN_LEVEL }; // v0.5.92: + the nook (Pilgrim's Road burrs)
/** A second NPC who takes a step (the step's `giver` is the first). */
export const ALT_GIVER: Record<string, string[]> = { 'ql_secret_lantern:1': ['tamsin'], 'ql_secret_lantern:2': ['tamsin'], 'ql_secret_nod:1': ['ila'] };
/** Hunter passives (Wren); the secret nod wants any at rank 2+. v0.5.53: Meditation is gone. */
const TRAINED_NODES = ['nature_eff_drops', 'elemental_eff_drops', 'spiritual_eff_drops', 'hunters_luck'];
export const TRAIN_RANK = 2;
/** Lines started by talking to one of `npcs` once `ok` holds. */
export const SECRET_TALK: Record<string, { npcs: string[]; ok: (p: P.PlayerData, wornHead: string | undefined) => boolean }> = {
  ql_secret_nod: { npcs: ['wren', 'ila'], ok: (p, head) => head === 'antler_crown' || TRAINED_NODES.some((n) => (p.passiveRanks?.[n] ?? 0) >= TRAIN_RANK) },
};
