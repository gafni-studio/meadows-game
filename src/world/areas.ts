/**
 * Level geometry for each map_layout area. Which monsters spawn and how many
 * come from data/map_layout.json (spawn_counts); this file only places things.
 *
 * v0.3.0 vertical levels (MapleStory style). Heights are in tiles above the base ground (the lowest floor).
 *  - blocks: solid terrain rising from the base ground (hills, mud banks, the cave floor). Half-tile steps are
 *    walked up automatically; higher steps are jumped.
 *  - platforms: one-way ledges. Jump up through them; down + jump drops through.
 *  - climbs: ladders, ropes, vines and root ladders (up / down to climb, jump to let go).
 *  - spawnZones: per monster, one or more stretches. A zone with `y` sits on the ledge or block top at that
 *    height and its mobs patrol only that surface; `n` is how many of the area's count go there.
 */
export interface Platform { x: number; y: number; w: number }
export interface Block { x: number; w: number; h: number }
export interface Climb { x: number; y0: number; y1: number; kind: 'ladder' | 'rope' | 'vine' | 'root' }
export interface SpawnZone { x: [number, number]; y?: number; n?: number; fly?: number }
export type Ambient = 'meadow' | 'hills' | 'river' | 'cave' | 'forest' | 'veil' | 'solhaven' | 'grotto' | 'wind';

export interface AreaGeometry {
  widthTiles: number;
  /** World height in tiles (default: one screen). */
  heightTiles?: number;
  sky: number;
  ground: 'grass' | 'dirt' | 'moss';
  /** Far and near parallax hill colors. Defaults to meadow green. */
  hills?: [number, number];
  ambient?: Ambient;
  /** v0.3.2: draw this map from a painted tile kit (visuals only). */
  kit: 'meadow_east' | 'meadow_west' | 'meadow_town' | 'dirt_banks' | 'sunny_pasture' | 'whisperwood' | 'solhaven' | 'weeping_grotto' | 'windcrest';
  safe: boolean;
  /** v0.5.2: a town: the Hero walks (slower, `walk` clip) instead of running. */
  town?: boolean;
  spawnX: number; // default arrival x (px)
  chest?: number; // storage chest x (tiles)
  platforms: Platform[];
  blocks?: Block[];
  climbs?: Climb[];
  /** Water drawn over the base ground (purely visual). */
  water?: { x: number; w: number; kind: 'river' | 'bog'; lift?: number }[]; // v0.5.63: `lift` = bog surface height above the walking line in kit px (default 28)
  decor: { slot: string; x: number; y?: number }[];
  npcs: { id: 'mara' | 'pell' | 'calden' | 'ila' | 'tamsin' | 'wren' | 'bramble' | 'shrine_keeper' | 'orion' | 'torin' | 'lyra' | 'kestrel' | 'keeper_tomas'; name: string; x: number; role: 'shop' | 'hint' | 'soon' | 'trainer' | 'exchange' | 'path' | 'travel' | 'smith'; /** v0.5.78: resting facing (default: toward the area's middle) */ face?: 'west' | 'east' }[];
  /** v0.5.37: `frame` draws a painted gate (public/art/solhaven) behind the portal ring. */
  portals: { x: number; dir: 'east' | 'west' | 'north' | 'south'; arriveX: number; y?: number; arriveY?: number; frame?: 'solhaven_gate' }[];
  /** Where each monster type spawns. */
  spawnZones: Record<string, SpawnZone[]>;
  /** Practice post x (tiles). Sunfield, east gate. */
  practicePost?: number;
  /** Named quest foes: spawned only while their kill-step is active. */
  namedSpawns?: { id: string; x: number; y?: number }[];
  /** Safe camp x-range (tiles): mobs do not aggro or chase into it. */
  camp?: [number, number];
  /** The Hollow (tiles): the Hollow Stag never leaves it. */
  arena?: [number, number];
  /** v0.5.34: a boss respawn shrine (x tiles) with a countdown to that boss's return. */
  bossShrine?: { x: number; boss: string };
  /** v0.5.34: painted-sign captions (x tiles, text) drawn over a `deco.sign`. */
  signs?: { x: number; text: string }[];
  /** v0.5.36: hidden landmarks (x tiles, `y` = ledge height): Up / E at one enters `to`, an `exit` returns, an `inspect` starts a quest. No portal ring. */
  /** v0.5.37: `solhaven_gate` props are sealed spoke arches (`label` over the arch; inspecting shows its lore, see systems/solhaven.ts). */
  secrets?: { id: string; prop: 'hollow_oak' | 'ruined_arch' | 'lantern_shrine' | 'solhaven_gate' | 'forest_shrine_altar' | 'sun_arch_ruin' | 'grotto_lantern_pool' | 'supply_cart_stranded' | 'watch_journal' | 'beacon_brazier'; label?: string; x: number; y?: number; to?: string; arriveX?: number; arriveY?: number; quiet?: boolean; own?: boolean }[];
  // v0.5.49: `quiet` = no shimmer and no E prompt (Up / E still works): a true secret.
  // v0.5.104: `own` = the prop is drawn by its area's own module (its art changes with the quest), not by kitProps.
}

/**
 * v0.5.37: a stone terrace as nested half-tile steps (the auto step-up walks every one). Step k (height 0.5k) spans
 * [left[k-1], right[k-1]); lefts rise and rights fall, so the steps stack into a stair-sided mound.
 */
function terraces(left: number[], right: number[]): Block[] {
  return left.map((x, i) => ({ x, w: right[i] - x, h: (i + 1) * 0.5 }));
}
const SOL_LEFT = [42, 44, 46, 48, 50, 52, 72, 74, 76, 78, 80, 82]; // h 0.5..3 up to the Plaza (52), 3.5..6 up to the Terrace (82)
const SOL_RIGHT = SOL_LEFT.map((_, i) => 108 + (11 - i)); // the Terrace ends at 108; steps fall one tile each to 119

export const AREAS: Record<string, AreaGeometry> = {
  meadow_town: {
    // v0.4.2: 47 tiles (4813 px), the kit's 4800 px street; NPCs follow meadow-town/KIT.md's layout table.
    widthTiles: 47,
    kit: 'meadow_town',
    town: true,
    sky: 0x9fd4f5,
    ground: 'grass',
    safe: true,
    spawnX: 260,
    chest: 15,
    platforms: [],
    decor: [], // v0.4.2: chibi props are placed in scenes/world/kitProps.ts
    npcs: [
      { id: 'mara', name: 'Mara (Shop)', x: 11, role: 'shop' },
      { id: 'calden', name: 'Calden (Trainer)', x: 18.6, role: 'trainer' },
      { id: 'ila', name: 'Ila (Exchange)', x: 30.3, role: 'exchange' },
      { id: 'pell', name: 'Pell', x: 2.9, role: 'hint' }, // v0.3.1: at the west gate
      { id: 'tamsin', name: 'Tamsin (Magician)', x: 41.5, role: 'path' },
    ],
    portals: [{ x: 0.7, dir: 'west', arriveX: 88 }, { x: 46.2, dir: 'east', arriveX: 3 }],
    spawnZones: {},
    practicePost: 35, // v0.5.4: out from behind the thatch cottage (kit px ~3584)
  },

  // v0.3.1: the far-west pasture (levels 3-5). Wider, gently rolling, one or two low ledges, no climbing.
  // A dead end on its west side; tougher toward the far end (Boars).
  sunny_pasture: {
    widthTiles: 116, // v0.5.98 (#277): was 124; the bare flat after the second hill is 8 tiles shorter (x >= 89 moved west by 8)
    sky: 0xb4e6ff,
    ground: 'grass',
    ambient: 'meadow',
    kit: 'sunny_pasture', // v0.5.6
    safe: false,
    spawnX: 112 * 32,
    blocks: [
      { x: 14, w: 20, h: 0.5 }, { x: 18, w: 12, h: 1 },
      { x: 40, w: 6, h: 0.5 }, // v0.5.98: the head-high slab is a low grounded mound now (the 82 slab is gone)
      { x: 56, w: 22, h: 0.5 }, { x: 60, w: 14, h: 1 },
      { x: 84, w: 18, h: 0.5 },
    ],
    platforms: [],
    decor: [], // v0.5.6: the painted props follow the kit's layout table (scenes/world/kitProps.ts)
    npcs: [],
    portals: [{ x: 114, dir: 'east', arriveX: 3 }],
    spawnZones: { wool_sheep: [{ x: [50, 108] }], crow: [{ x: [20, 90] }], boar: [{ x: [6, 40] }] },
  },

  // v0.3.1: the gentle starter field, now west of town and mirrored: the town gate is on its east edge.
  // Mice by the gate, sheep further out, a couple of crows at the far-left end.
  meadow_west: {
    // v0.5.36: terraced hills (two big mounds + a low east one), two tiers of ledges, ladders and a rope, and the Hollow Oak
    // between the hills (the hidden way into the Sunlit Hollow). Ledge widths keep the kit rule 128 + 256n px.
    widthTiles: 92,
    heightTiles: 20,
    sky: 0xaee3ff,
    ground: 'grass',
    ambient: 'meadow',
    kit: 'meadow_west',
    safe: false,
    spawnX: 88 * 32,
    blocks: [
      { x: 14, w: 20, h: 0.5 }, { x: 17, w: 14, h: 1 }, { x: 21, w: 6, h: 1.5 },
      { x: 44, w: 22, h: 0.5 }, { x: 47, w: 16, h: 1 }, { x: 51, w: 10, h: 1.5 },
      { x: 70, w: 14, h: 0.5 }, { x: 73, w: 8, h: 1 },
      { x: 6, w: 6, h: 0.5 }, // v0.5.98 (#277): the head-high slab at 6 is a low grounded mound
    ],
    platforms: [
      { x: 16, y: 6, w: 13.75 }, { x: 50, y: 6, w: 13.75 }, { x: 70, y: 6, w: 8.75 },
      { x: 52, y: 11, w: 8.75 },
    ],
    climbs: [
      { x: 24, y0: 1.5, y1: 6, kind: 'ladder' }, { x: 29, y0: 1, y1: 6, kind: 'ladder' },
      { x: 54, y0: 1.5, y1: 6, kind: 'ladder' }, { x: 62, y0: 1, y1: 6, kind: 'ladder' },
      { x: 75, y0: 1, y1: 6, kind: 'ladder' },
      { x: 59, y0: 6, y1: 11, kind: 'rope' },
    ],
    decor: [],
    // v0.5.49: the Hollow Oak moved to Meadow East's middle
    secrets: [],
    npcs: [],
    portals: [{ x: 1, dir: 'west', arriveX: 112 }, { x: 90, dir: 'east', arriveX: 3 }], // v0.5.98: Sunny Pasture is 116 tiles
    spawnZones: {
      field_mouse: [{ x: [18, 29], y: 6, n: 2 }, { x: [51, 63], y: 6, n: 1 }, { x: [71, 78], y: 6, n: 1 }, { x: [56, 86] }],
      wool_sheep: [{ x: [53, 60], y: 11, n: 1 }, { x: [18, 62] }],
      crow: [{ x: [4, 16] }, { x: [48, 70] }],
    },
  },

  // v0.5.36: hidden grove behind the Hollow Oak in Meadow West (early game). No portal ring: Up / E at the oak (secrets).
  // A compact meadow with denser Mice and Sheep, one rare Golden Sheep and a small nook on a high ledge at the east end.
  sunlit_hollow: {
    widthTiles: 56,
    heightTiles: 14,
    sky: 0xc4ecff,
    ground: 'grass',
    ambient: 'meadow',
    kit: 'meadow_west',
    safe: false,
    spawnX: 6 * 32,
    blocks: [{ x: 16, w: 22, h: 0.5 }, { x: 19, w: 16, h: 1 }, { x: 23, w: 8, h: 1.5 }],
    platforms: [{ x: 17, y: 6, w: 11.25 }, { x: 42, y: 4, w: 6.25 }],
    climbs: [{ x: 21, y0: 1, y1: 6, kind: 'ladder' }, { x: 25, y0: 1.5, y1: 6, kind: 'ladder' }, { x: 43, y0: 0, y1: 4, kind: 'ladder' }],
    decor: [],
    secrets: [{ id: 'hollow_oak_exit', prop: 'hollow_oak', x: 4, to: 'meadow_east', arriveX: 121.5, quiet: true }],
    npcs: [],
    portals: [],
    spawnZones: {
      field_mouse: [{ x: [18, 27], y: 6, n: 2 }, { x: [43, 47], y: 4, n: 1 }, { x: [8, 40] }],
      wool_sheep: [{ x: [18, 27], y: 6, n: 1 }, { x: [24, 52] }],
      golden_sheep: [{ x: [30, 40] }],
    },
  },

  // v0.3.0: hilly. Ground: rolling slopes (Crows, Wool-Shoulder at the far end). Middle: terraces, short
  // ladders up from the hilltops. Top: the raised grove (rope) and the Whisperwood road behind it.
  // v0.3.1: Crows and Sheep on the ground, Boars on the terraces, one Angry Bull in the grove (no Old Stump).
  meadow_east: {
    widthTiles: 128, // v0.5.98 (#277): was 140; the empty flat past the last hill is 12 tiles (was 24)
    heightTiles: 22,
    sky: 0xaee3ff,
    ground: 'grass',
    ambient: 'hills',
    kit: 'meadow_east',
    safe: false,
    spawnX: 3 * 32,
    blocks: [
      { x: 12, w: 24, h: 0.5 }, { x: 15, w: 18, h: 1 }, { x: 19, w: 10, h: 1.5 },
      { x: 50, w: 28, h: 0.5 }, { x: 53, w: 22, h: 1 }, { x: 57, w: 14, h: 1.5 },
      { x: 92, w: 24, h: 0.5 }, { x: 95, w: 18, h: 1 }, { x: 99, w: 10, h: 1.5 },
    ],
    platforms: [
      // v0.4.2: widths snapped to the kit rule 128 + 256n px (1.25 + 2.5n tiles)
      { x: 18, y: 6, w: 16.25 }, { x: 54, y: 6, w: 21.25 }, { x: 94, y: 6, w: 18.75 },
      { x: 66, y: 11, w: 31.25 },
    ],
    climbs: [
      { x: 24, y0: 1.5, y1: 6, kind: 'ladder' },
      { x: 60, y0: 1.5, y1: 6, kind: 'ladder' },
      { x: 104, y0: 1.5, y1: 6, kind: 'ladder' },
      { x: 72, y0: 6, y1: 11, kind: 'rope' },
      // v0.5.24: a second way up at the far end of each long ledge
      { x: 32, y0: 1, y1: 6, kind: 'ladder' }, { x: 74, y0: 1, y1: 6, kind: 'ladder' }, { x: 97, y0: 1, y1: 6, kind: 'ladder' },
      { x: 95.5, y0: 6, y1: 11, kind: 'rope' },
    ],
    decor: [
      { slot: 'deco.sign', x: 4 }, { slot: 'deco.bush', x: 9 }, { slot: 'deco.tree_round', x: 24, y: 1.5 }, { slot: 'deco.bush', x: 40 },
      { slot: 'deco.tree_tall', x: 64, y: 1.5 }, { slot: 'deco.fence', x: 84 }, { slot: 'deco.tree_round', x: 104, y: 1.5 },
      { slot: 'deco.sign', x: 118 },
      { slot: 'deco.tree_tall', x: 28, y: 6 }, { slot: 'deco.bush', x: 60, y: 6 }, { slot: 'deco.tree_round', x: 98, y: 6 },
      { slot: 'deco.tree_tall', x: 69, y: 11 }, { slot: 'deco.tree_round', x: 78, y: 11 }, { slot: 'deco.tree_tall', x: 86, y: 11 }, { slot: 'deco.sign', x: 89, y: 11 },
    ],
    // v0.5.49: the Hollow Oak (v0.5.53: far east end, on the ground): Up / E opens the hidden Sunlit Hollow, no shimmer, no prompt
    secrets: [{ id: 'hollow_oak', prop: 'hollow_oak', x: 121.5, to: 'sunlit_hollow', arriveX: 4, quiet: true }], // v0.5.98: was 134 (width 140)
    npcs: [],
    portals: [
      { x: 1, dir: 'west', arriveX: 44 }, { x: 126, dir: 'east', arriveX: 3 }, // v0.4.2: Town's east gate is at tile 46
      { x: 92, y: 11, dir: 'north', arriveX: 4 },
    ],
    spawnZones: {
      crow: [{ x: [30, 116], n: 4 }, { x: [117, 125], n: 1 }], // v0.5.53: one crow and a boar at the east end; v0.5.98: 5 crows, 6 sheep
      wool_sheep: [{ x: [8, 116] }],
      boar: [{ x: [19, 33], y: 6, n: 1 }, { x: [55, 75], y: 6, n: 2 }, { x: [95, 111], y: 6, n: 1 }, { x: [117, 125], n: 1 }],
      angry_bull: [{ x: [74, 90], y: 11 }],
    },
    namedSpawns: [{ id: 'wool_shoulder', x: 120 }],
  },

  // v0.3.0: the riverbank. A shallow river along the bottom, mud shelves above it, high bank ledges tied
  // together with root ladders.
  // v0.5.2: the 2-tile hops are 1.5 tiles and the 4-tile level is 3 (every step <= 1.5 tiles for the lower jump).
  dirt_banks_west: {
    widthTiles: 112,
    heightTiles: 20,
    sky: 0xd4c4a0,
    ground: 'dirt',
    hills: [0xc4a06a, 0xa88050],
    ambient: 'river',
    kit: 'dirt_banks', // v0.5.5
    safe: false,
    spawnX: 3 * 32,
    // v0.5.53: 96.875 tiles = the ripple run (19 x 512 kit px) + both 96 px caps exactly, so the last water section ends flush with the bank bed (was 98: it stopped ~36 units short and showed a hard edge)
    water: [{ x: 7, w: 96.875, kind: 'river' }],
    platforms: [
      { x: 5, y: 1.5, w: 3 }, { x: 33, y: 1.5, w: 3 }, { x: 67, y: 1.5, w: 3 }, { x: 101, y: 1.5, w: 3 }, // v0.5.98 (#277): the first hop starts at 5 (was 4), clear of the signpost
      { x: 8, y: 3, w: 22 }, { x: 37, y: 3, w: 26 }, { x: 71, y: 3, w: 30 },
      { x: 14, y: 8, w: 18 }, { x: 48, y: 8, w: 20 }, { x: 84, y: 8, w: 20 },
    ],
    climbs: [
      { x: 20, y0: 3, y1: 8, kind: 'root' },
      { x: 56, y0: 3, y1: 8, kind: 'root' },
      { x: 92, y0: 3, y1: 8, kind: 'root' },
      // v0.5.24: second roots at the far end of each long ledge
      { x: 29.5, y0: 3, y1: 8, kind: 'root' }, // v0.5.54: the leftover roots at 62.5, 99 and 59.5 are gone
      { x: 27, y0: 0, y1: 3, kind: 'root' },
    ],
    decor: [
      // v0.5.98 (#277): no meadow tree (62); more rocks and clods on the shelves and the high banks
      { slot: 'deco.sign', x: 4 }, { slot: 'deco.rock', x: 12, y: 3 }, { slot: 'deco.clod', x: 16.5, y: 3 }, { slot: 'deco.clod', x: 24.5, y: 3 }, { slot: 'deco.bush', x: 18, y: 8 }, { slot: 'deco.rock', x: 26, y: 8 },
      { slot: 'deco.rock', x: 44, y: 3 }, { slot: 'deco.rock', x: 50, y: 3 }, { slot: 'deco.clod', x: 60, y: 3 }, { slot: 'deco.clod', x: 52, y: 8 }, { slot: 'deco.rock', x: 64, y: 8 },
      { slot: 'deco.rock', x: 78, y: 3 }, { slot: 'deco.clod', x: 87.5, y: 3 }, { slot: 'deco.clod', x: 96, y: 3 }, { slot: 'deco.clod', x: 88, y: 8 }, { slot: 'deco.bush', x: 100, y: 8 }, { slot: 'deco.sign', x: 108 },
    ],
    npcs: [],
    portals: [{ x: 2, dir: 'west', arriveX: 124 }, { x: 110, dir: 'east', arriveX: 3 }], // v0.5.98: Meadow East is 128 tiles (east portal at 126)
    spawnZones: {
      // v0.5.35: none in the river span (x 7-104); v0.5.98: 8 moles, 6 sprites (two more moles on the shelves, a sprite on the middle shelf)
      burrow_mole: [{ x: [2, 6], n: 1 }, { x: [106, 110], n: 1 }, { x: [9, 29], y: 3, n: 2 }, { x: [38, 62], y: 3, n: 2 }, { x: [72, 100], y: 3, n: 2 }],
      earth_sprite: [{ x: [9, 29], y: 3, n: 1 }, { x: [38, 62], y: 3, n: 1 }, { x: [72, 100], y: 3, n: 1 }, { x: [15, 31], y: 8, n: 1 }, { x: [49, 67], y: 8, n: 1 }, { x: [85, 103], y: 8, n: 1 }],
    },
  },

  // v0.3.0: a cave. The base ground is the lower pit (Bank-Cracker's den); the cave floor is solid rock four
  // tiles up; upper galleries hang from ropes (Cinderback on the east gallery).
  dirt_banks_east: {
    widthTiles: 112,
    heightTiles: 20,
    sky: 0x2a2230,
    ground: 'dirt',
    hills: [0x3a3040, 0x4a3a44],
    ambient: 'cave',
    kit: 'dirt_banks', // v0.5.5
    safe: false,
    spawnX: 3 * 32,
    blocks: [{ x: 0, w: 60, h: 4 }, { x: 80, w: 32, h: 4 }],
    platforms: [
      { x: 8, y: 9, w: 22 }, { x: 42, y: 9, w: 16 }, { x: 86, y: 9, w: 20 },
      { x: 60, y: 4, w: 3 }, { x: 77, y: 4, w: 3 }, // plank ledges over the pit, at the rope tops
    ],
    climbs: [
      { x: 61.5, y0: 0, y1: 4, kind: 'rope' }, { x: 78.5, y0: 0, y1: 4, kind: 'rope' },
      { x: 18, y0: 4, y1: 9, kind: 'rope' }, { x: 50, y0: 4, y1: 9, kind: 'rope' }, { x: 96, y0: 4, y1: 9, kind: 'rope' },
      { x: 28, y0: 4, y1: 9, kind: 'rope' }, { x: 88, y0: 4, y1: 9, kind: 'rope' }, // v0.5.24: far-end ropes
    ],
    decor: [
      // v0.5.98 (#277): more rocks on the cave floor and galleries, one more in the pit; the rock at 88 moved off the rope
      { slot: 'deco.sign', x: 4, y: 4 }, { slot: 'deco.rock', x: 12, y: 4 }, { slot: 'deco.clod', x: 30, y: 4 }, { slot: 'deco.rock', x: 37, y: 4 }, { slot: 'deco.rock', x: 44, y: 4 },
      { slot: 'deco.clod', x: 64 }, { slot: 'deco.rock', x: 66.5 }, { slot: 'deco.clod', x: 73 }, { slot: 'deco.rock', x: 76 },
      { slot: 'deco.rock', x: 84.5, y: 4 }, { slot: 'deco.rock', x: 100.5, y: 4 }, { slot: 'deco.clod', x: 104, y: 4 },
      { slot: 'deco.rock', x: 24, y: 9 }, { slot: 'deco.clod', x: 53, y: 9 }, { slot: 'deco.rock', x: 100, y: 9 },
    ],
    npcs: [],
    portals: [{ x: 2, y: 4, dir: 'west', arriveX: 108 }, { x: 110, y: 4, dir: 'east', arriveX: 6, frame: 'solhaven_gate' }], // v0.5.37: the far-east exit is Solhaven's gate (Lv 10+)
    spawnZones: {
      ember_beetle: [{ x: [6, 56], y: 4, n: 3 }, { x: [84, 106], y: 4, n: 1 }, { x: [9, 29], y: 9, n: 1 }, { x: [43, 57], y: 9, n: 1 }, { x: [64, 76], n: 1 }], // v0.5.98: one beetle in the pit
      spark_bug: [{ x: [20, 56], y: 4, n: 2 }, { x: [82, 106], y: 4, n: 1 }, { x: [87, 105], y: 9, n: 2 }],
      earth_sprite: [{ x: [12, 54], y: 4, n: 2 }, { x: [10, 28], y: 9, n: 1 }, { x: [88, 104], y: 9, n: 1 }],
    },
    namedSpawns: [{ id: 'bank_cracker', x: 70 }, { id: 'cinderback', x: 100, y: 9 }],
  },

  // v0.5.37: Solhaven, Meadows' first large city (Lv 10+), east of Dirt Cave. Three tiers of stone terraces (stairs are half-tile steps):
  // the Market & Gate Street (ground), the Spirit Fountain Plaza (3 tiles up) and the Council & Apothecary Terrace (6 up), with a rooftop nook on a
  // ladder. Four sealed spoke arches (Pilgrim's Ascent, Highland Sanctum, Sunken Catacombs, Skybridge Terrace) wait for the Lv 10-15 expansion.
  solhaven: {
    widthTiles: 130,
    heightTiles: 20,
    sky: 0xf2c28a,
    ground: 'grass',
    hills: [0xd9a46a, 0xb98a5a],
    ambient: 'solhaven',
    kit: 'solhaven',
    town: true,
    safe: true,
    spawnX: 7 * 32,
    chest: 21.5,
    blocks: terraces(SOL_LEFT, SOL_RIGHT),
    // the rooftop nook over the Apothecary, 5 tiles over the terrace: clears the 1.2x v2 roof (114 units) by ~1.4 tiles (width 128 + 256n px = 8.75 tiles)
    platforms: [{ x: 93, y: 11, w: 8.75 }],
    climbs: [{ x: 100.5, y0: 6, y1: 11, kind: 'ladder' }],
    decor: [],
    secrets: [
      { id: 'solhaven_nook', prop: 'lantern_shrine', x: 97, y: 11 },
      { id: 'spoke_vault', prop: 'solhaven_gate', label: 'Sunken Catacombs', x: 40 },
      { id: 'spoke_north', prop: 'solhaven_gate', label: 'Highland Sanctum', x: 69.5, y: 3 },
      { id: 'spoke_sky', prop: 'solhaven_gate', label: 'Skybridge Terrace', x: 105, y: 6 },
      { id: 'spoke_east', prop: 'solhaven_gate', label: "Pilgrim's Ascent", x: 126, to: 'pilgrims_road', arriveX: 3 }, // v0.5.38: open
    ],
    npcs: [
      { id: 'kestrel', name: 'Captain Kestrel (Gatewarden)', x: 8, role: 'travel' },
      { id: 'torin', name: 'Master Torin (Smith)', x: 32.5, role: 'smith' },
      { id: 'orion', name: 'Elder Orion', x: 87, role: 'hint' },
      { id: 'lyra', name: 'Lyra (Apothecary)', x: 96, role: 'shop' },
      { id: 'keeper_tomas', name: 'Keeper Tomas', x: 119.8, role: 'hint', face: 'east' }, // v0.5.104: until he climbs to Windcrest (systems/windcrest.ts npcHere)
    ],
    portals: [{ x: 3, dir: 'west', arriveX: 106, arriveY: 4, frame: 'solhaven_gate' }],
    spawnZones: {},
  },

  // v0.5.38: Pilgrim's Ascent, 1/3 (Lv 10-11). East of Solhaven's arch, on Solhaven's own kit (sandstone, ladders, lamps): three stone mounds
  // with ledges at 5 / 6 / 10 tiles, waystones, Crag Rams. Ledge widths keep the kit rule 128 + 256n px.
  pilgrims_road: {
    // v0.5.98 (#277): 120 -> 104 tiles: the flats between the mounds are 4 / 6 tiles (were 14 / 12), 12 rams (was 9), some on the big mound's ground
    widthTiles: 104,
    heightTiles: 16,
    sky: 0xf2c28a,
    ground: 'grass',
    hills: [0xd9a46a, 0xb98a5a],
    ambient: 'solhaven',
    kit: 'solhaven',
    safe: false,
    spawnX: 4 * 32,
    blocks: [
      { x: 12, w: 26, h: 0.5 }, { x: 15, w: 20, h: 1 }, { x: 19, w: 12, h: 1.5 }, { x: 23, w: 4, h: 2 },
      { x: 42, w: 34, h: 0.5 }, { x: 45, w: 28, h: 1 }, { x: 49, w: 20, h: 1.5 }, { x: 53, w: 12, h: 2 }, { x: 57, w: 4, h: 2.5 },
      { x: 82, w: 16, h: 0.5 }, { x: 85, w: 10, h: 1 },
    ],
    platforms: [{ x: 14, y: 5, w: 13.75 }, { x: 46, y: 6, w: 21.25 }, { x: 52, y: 10, w: 11.25 }, { x: 84, y: 5, w: 8.75 }],
    climbs: [
      { x: 16, y0: 1, y1: 5, kind: 'ladder' }, { x: 47, y0: 1, y1: 6, kind: 'ladder' },
      { x: 54, y0: 6, y1: 10, kind: 'ladder' }, { x: 86, y0: 1, y1: 5, kind: 'ladder' },
    ],
    decor: [],
    secrets: [],
    npcs: [],
    portals: [{ x: 1, dir: 'west', arriveX: 124.5 }, { x: 102, dir: 'east', arriveX: 3 }],
    spawnZones: {
      sun_ram: [
        { x: [6, 40], n: 3 }, { x: [43, 75], n: 3 }, { x: [77, 100], n: 2 },
        { x: [15, 27], y: 5, n: 1 }, { x: [47, 66], y: 6, n: 2 }, { x: [85, 92], y: 5, n: 1 },
      ],
    },
  },

  // v0.5.38: Pilgrim's Ascent, 2/3 (Lv 11-12). A breezy limestone ridge over golden grass: three tiers of ledges (6 / 11 / 15), the high overlook holds
  // the Overlook Arch (the hidden way into the Weeping Grotto). Crag Rams below, Ridge Hawks circling over every tier.
  sunlit_ridge: {
    widthTiles: 130,
    heightTiles: 22,
    sky: 0xf2c28a,
    ground: 'grass',
    hills: [0xd9a46a, 0xb98a5a],
    ambient: 'solhaven',
    kit: 'solhaven', // v0.5.102: one look with Pilgrim's Road (was its own 'sunlit_ridge' kit)
    safe: false,
    spawnX: 4 * 32,
    blocks: [
      { x: 10, w: 30, h: 0.5 }, { x: 13, w: 24, h: 1 }, { x: 17, w: 16, h: 1.5 }, { x: 21, w: 8, h: 2 },
      { x: 58, w: 30, h: 0.5 }, { x: 61, w: 24, h: 1 }, { x: 65, w: 16, h: 1.5 }, { x: 69, w: 8, h: 2 },
      { x: 104, w: 22, h: 0.5 }, { x: 107, w: 16, h: 1 },
    ],
    platforms: [
      { x: 12, y: 6, w: 16.25 }, { x: 20, y: 11, w: 11.25 },
      { x: 60, y: 6, w: 21.25 }, { x: 66, y: 11, w: 13.75 }, { x: 70, y: 15, w: 8.75 },
      { x: 106, y: 6, w: 13.75 },
    ],
    climbs: [
      { x: 14, y0: 1, y1: 6, kind: 'ladder' }, { x: 22, y0: 6, y1: 11, kind: 'ladder' },
      { x: 62, y0: 1, y1: 6, kind: 'ladder' }, { x: 68, y0: 6, y1: 11, kind: 'ladder' }, { x: 72, y0: 11, y1: 15, kind: 'ladder' },
      { x: 108, y0: 1, y1: 6, kind: 'ladder' },
    ],
    decor: [],
    // v0.5.101 (#274): Torin's stranded supply cart on the flat ground mid-ridge (Hides for the Forge; gone once the quest is done)
    secrets: [{ id: 'sun_arch', prop: 'sun_arch_ruin', x: 75, y: 15, to: 'weeping_grotto', arriveX: 4 }, { id: 'supply_cart', prop: 'supply_cart_stranded', x: 48 }],
    npcs: [],
    portals: [{ x: 1, dir: 'west', arriveX: 100.5 }, { x: 128, dir: 'east', arriveX: 3 }], // v0.5.98: Pilgrim's Road is 104 tiles (east portal at 102); v0.5.104: the east exit to Windcrest Ruins
    spawnZones: {
      // v0.5.101 (#274): +3 rams and +3 hawks (8 each) for the bigger Hides for the Forge and Hawks over the Ridge hunts
      sun_ram: [{ x: [6, 50], n: 2 }, { x: [84, 125], n: 2 }, { x: [13, 27], y: 6, n: 1 }, { x: [61, 80], y: 6, n: 2 }, { x: [107, 119], y: 6, n: 1 }],
      ridge_hawk: [
        { x: [14, 27], y: 6, n: 1, fly: 0.35 }, { x: [21, 30], y: 11, n: 1, fly: 0.35 }, { x: [62, 80], y: 6, n: 1, fly: 0.35 },
        { x: [67, 79], y: 11, n: 1, fly: 0.35 }, { x: [8, 125], n: 2, fly: 0.35 }, { x: [40, 58], n: 1, fly: 0.35 }, { x: [107, 119], y: 6, n: 1, fly: 0.35 },
      ],
    },
  },

  // v0.5.38: Pilgrim's Ascent, 3/3: the Weeping Grotto (Lv 11-12), hidden behind the Overlook Arch on Cairn Ridge. No portal ring: Up / E at the arch.
  // A mossy cistern with two low mounds, two ledges and a high shelf; the lantern pool (and the Grotto Relic's secret quest) glows on the shelf.
  weeping_grotto: {
    widthTiles: 64,
    heightTiles: 18,
    sky: 0x5f7f78,
    ground: 'moss',
    hills: [0x4c6a5e, 0x3e5a4c],
    ambient: 'grotto',
    kit: 'weeping_grotto',
    safe: false,
    spawnX: 6 * 32,
    blocks: [{ x: 8, w: 12, h: 0.5 }, { x: 11, w: 6, h: 1 }, { x: 40, w: 14, h: 0.5 }, { x: 43, w: 8, h: 1 }],
    platforms: [{ x: 14, y: 5, w: 11.25 }, { x: 34, y: 5, w: 11.25 }, { x: 24, y: 9, w: 8.75 }],
    climbs: [{ x: 16, y0: 1, y1: 5, kind: 'ladder' }, { x: 36, y0: 0, y1: 5, kind: 'ladder' }, { x: 24.5, y0: 5, y1: 9, kind: 'ladder' }],
    decor: [],
    secrets: [
      { id: 'sun_arch_exit', prop: 'sun_arch_ruin', x: 3.5, to: 'sunlit_ridge', arriveX: 75, arriveY: 15 },
      { id: 'grotto_pool', prop: 'grotto_lantern_pool', x: 28.5, y: 9 },
    ],
    npcs: [],
    portals: [],
    spawnZones: {
      ridge_hawk: [
        { x: [8, 56], n: 2, fly: 0.35 }, { x: [15, 24], y: 5, n: 1, fly: 0.35 }, { x: [35, 44], y: 5, n: 1, fly: 0.35 },
        { x: [25, 32], y: 9, n: 1, fly: 0.35 }, { x: [8, 56], n: 1, fly: 0.35 },
      ],
    },
  },

  // v0.5.104: Windcrest Ruins (Lv 12-14), east of Cairn Ridge: windswept summit ruins climbing gently east in half-tile terraces
  // (0 / 0.5 / 1 / 1.5 / 2 / 2.5). A quiet entrance (no aggro: `camp`) with the Watchman's Shelter, its journal and Keeper Tomas;
  // the lynx ruins with a ledge on a chain; Cairn Golems round the broken tower with a second ledge; then the flat summit arena
  // with the Windcrest Beacon brazier, where the Elder Cairn wakes (systems/windcrest.ts). Props: scenes/world/windcrest.ts.
  windcrest_ruins: {
    widthTiles: 106,
    heightTiles: 16,
    sky: 0x4a5468,
    ground: 'grass',
    hills: [0x6a7488, 0x56607a],
    ambient: 'wind',
    kit: 'windcrest',
    safe: false,
    spawnX: 3 * 32,
    camp: [0, 19],
    // every terrace runs past the east edge, so no step cap shows at the world's end
    blocks: [{ x: 21, w: 87, h: 0.5 }, { x: 25, w: 83, h: 1 }, { x: 51, w: 57, h: 1.5 }, { x: 55, w: 53, h: 2 }, { x: 83, w: 25, h: 2.5 }],
    platforms: [{ x: 29, y: 5, w: 8.75 }, { x: 72, y: 6.5, w: 8.75 }],
    climbs: [{ x: 30.5, y0: 1, y1: 5, kind: 'ladder' }, { x: 73.5, y0: 2, y1: 6.5, kind: 'ladder' }],
    decor: [],
    secrets: [
      { id: 'watch_journal', prop: 'watch_journal', x: 15.6, own: true },
      { id: 'beacon_brazier', prop: 'beacon_brazier', x: 100, y: 2.5, own: true },
    ],
    npcs: [{ id: 'keeper_tomas', name: 'Keeper Tomas', x: 18.2, role: 'hint', face: 'west' }], // v0.5.104: once The Cold Watch's lynxes are down
    portals: [{ x: 1.5, dir: 'west', arriveX: 126.5 }],
    arena: [84, 105],
    spawnZones: {
      wild_lynx: [{ x: [22, 50], n: 5 }, { x: [30, 37], y: 5, n: 1 }, { x: [51, 57], n: 1 }],
      cairn_golem: [{ x: [56, 82], n: 5 }, { x: [73, 80], y: 6.5, n: 1 }],
      elder_cairn: [{ x: [90, 96] }],
    },
  },

  // v0.3.0: the misty forest north of Meadow East. Wren's camp at the west edge; the forest floor (a raised
  // mossy bank) runs east into the lower bog; the Hollow is past the bog. The canopy is three tiers of branches.
  whisperwood: {
    widthTiles: 153, // v0.5.99: was 182; the 30-tile dead end past the east portal (the old Hollow arena) is cut
    heightTiles: 24,
    sky: 0x5f7f78,
    ground: 'moss',
    hills: [0x4c6a5e, 0x3e5a4c],
    ambient: 'forest',
    kit: 'whisperwood', // v0.5.6
    safe: false,
    spawnX: 4 * 32,
    camp: [0, 15],
    blocks: [{ x: 0, w: 153, h: 1 }], // v0.5.63: the bog moved to the Veil Glade, so the raised mossy floor runs the whole map
    // v0.5.36: bough ledge widths snap to the kit rule 128 + 256n px (1.25 + 2.5n tiles)
    platforms: [
      { x: 20, y: 5, w: 16.25 }, { x: 38, y: 5, w: 16.25 }, { x: 56, y: 5, w: 16.25 }, { x: 74, y: 5, w: 16.25 }, { x: 92, y: 5, w: 11.25 },
      { x: 26, y: 9, w: 16.25 }, { x: 44, y: 9, w: 16.25 }, { x: 62, y: 9, w: 16.25 }, { x: 80, y: 9, w: 13.75 },
      { x: 36, y: 13, w: 13.75 }, { x: 52, y: 13, w: 16.25 }, { x: 70, y: 13, w: 13.75 },
    ],
    climbs: [
      { x: 22, y0: 1, y1: 5, kind: 'vine' }, { x: 100, y0: 1, y1: 5, kind: 'vine' }, { x: 60, y0: 1, y1: 5, kind: 'rope' }, // v0.5.63: a middle way up
      { x: 40, y0: 5, y1: 9, kind: 'rope' }, { x: 84, y0: 5, y1: 9, kind: 'rope' },
      { x: 46, y0: 9, y1: 13, kind: 'vine' }, { x: 74, y0: 9, y1: 13, kind: 'rope' },
    ],
    decor: [
      // v0.5.99: the oaks stood under the y 5 boughs (crowns cut): one oak in the camp, two in the open east stretch; low props under the boughs
      { slot: 'deco.old_tree', x: 9, y: 1 }, { slot: 'deco.sign', x: 15, y: 1 },
      { slot: 'deco.rocks', x: 30, y: 1 }, { slot: 'deco.fern', x: 36, y: 1 }, { slot: 'deco.mushroom', x: 48, y: 1 }, { slot: 'deco.dead_tree', x: 65, y: 1 },
      { slot: 'deco.fern', x: 72, y: 1 }, { slot: 'deco.mushroom', x: 86, y: 1 }, { slot: 'deco.rock', x: 96, y: 1 }, { slot: 'deco.fern', x: 106, y: 1 },
      { slot: 'deco.old_tree', x: 112 }, { slot: 'deco.mushroom', x: 118 }, { slot: 'deco.dead_tree', x: 124 }, { slot: 'deco.fern', x: 129 },
      { slot: 'deco.old_tree', x: 135 }, { slot: 'deco.rocks', x: 141 }, { slot: 'deco.fern', x: 146 },
      { slot: 'deco.mushroom', x: 30, y: 9 }, { slot: 'deco.fern', x: 66, y: 9 }, { slot: 'deco.mushroom', x: 58, y: 13 },
    ],
    npcs: [], // v0.5.29: Wren moved to Whisperwood Camp
    // v0.5.29: the east exit sits on the ground right before the Hollow (the Stag's arena starts at tile 152), so the camp is reached through the bog but not through the boss.
    portals: [{ x: 1, y: 1, dir: 'south', arriveX: 90, arriveY: 11 }, { x: 150.5, dir: 'east', arriveX: 3 }],
    spawnZones: {
      // v0.5.69: spread over the whole floor (was bunched west of tile ~90, nothing from the middle to the east end); same counts
      // v0.5.99: one floor Wisp moved onto the empty y 5 bough at 56; a sixth Moss Lurker on the empty y 9 bough at 80
      wisp: [{ x: [18, 150], n: 5, fly: 0.6 }, { x: [57, 71], y: 5, n: 1, fly: 0.6 }, { x: [45, 59], y: 9, n: 1, fly: 0.6 }, { x: [37, 49], y: 13, n: 1, fly: 0.6 }, { x: [71, 83], y: 13, n: 1, fly: 0.6 },
        { x: [5, 16], n: 1, fly: 0.6 }, { x: [90, 150], n: 2, fly: 0.6 }],
      thornling: [{ x: [6, 16], y: 1, n: 1 }, { x: [40, 52], y: 5, n: 1 }, { x: [76, 88], y: 5, n: 1 }, { x: [96, 118], y: 1, n: 1 }, { x: [120, 134], y: 1, n: 1 }, { x: [136, 150], y: 1, n: 1 }],
      moss_lurker: [{ x: [27, 41], y: 9, n: 1 }, { x: [53, 67], y: 13, n: 1 }, { x: [63, 77], y: 9, n: 1 }, { x: [75, 89], y: 5, n: 1 }, { x: [93, 102], y: 5, n: 1 }, { x: [81, 92], y: 9, n: 1 }],
    },
  },

  // v0.5.29: Wren's camp east of Whisperwood. Safe, flat, on the Whisperwood kit; props sit on the walking line (no `y`).
  whisperwood_camp: {
    widthTiles: 44,
    sky: 0x5f7f78,
    ground: 'moss',
    hills: [0x4c6a5e, 0x3e5a4c],
    ambient: 'forest',
    kit: 'whisperwood',
    safe: true,
    spawnX: 4 * 32,
    chest: 29, // v0.5.34: the camp Stash
    // v0.5.76: the "Briar Trail / Stag's Hollow beyond" signpost at x 32 is gone (caption and post)
    platforms: [],
    decor: [
      // v0.5.99: tidied: the west oak (it sat in the tent) moved east past the Stash, the tent and fern stand clear of Wren, no mushroom in the oak
      { slot: 'deco.sign', x: 3.5 }, { slot: 'deco.fern', x: 5.5 }, { slot: 'deco.tent', x: 8.5 }, { slot: 'deco.fern', x: 14 }, { slot: 'deco.campfire', x: 16.5 },
      { slot: 'deco.mushroom', x: 19 }, { slot: 'deco.market', x: 26.5 }, { slot: 'deco.old_tree', x: 34.5 }, { slot: 'deco.mushroom', x: 38.5 }, { slot: 'deco.sign', x: 40.5 },
    ],
    npcs: [
      { id: 'wren', name: 'Wren (Woodwarden)', x: 12, role: 'hint' },
      { id: 'bramble', name: 'Bramble (Trader)', x: 24, role: 'shop' },
    ],
    portals: [{ x: 1, dir: 'west', arriveX: 148 }, { x: 21.5, dir: 'north', arriveX: 4 }, { x: 42.5, dir: 'east', arriveX: 3 }], // v0.5.34: north to the Veil Glade; v0.5.63: the Stag's Hollow now lies at the end of the Briar Trail
    spawnZones: {},
  },

  // v0.5.29: the Lv7-10 trail between the camp and the shrine: three new mobs plus the Shrine Wisps.
  briar_trail: {
    // v0.5.36: a wooded ridge, not a corridor: three mossy mounds (ground 0.5 / 1 / 1.5), bough ledges at 6, a high bough at 11 with the Ruined Arch
    // (the hidden way into the Canopy Sanctum), vine / rope / root climbs and lantern nooks on the ledges.
    widthTiles: 130,
    heightTiles: 20,
    sky: 0x5f7f78,
    ground: 'moss',
    hills: [0x4c6a5e, 0x3e5a4c],
    ambient: 'forest',
    kit: 'whisperwood',
    safe: false,
    spawnX: 3 * 32,
    blocks: [
      { x: 10, w: 24, h: 0.5 }, { x: 13, w: 18, h: 1 }, { x: 17, w: 10, h: 1.5 },
      { x: 52, w: 26, h: 0.5 }, { x: 55, w: 20, h: 1 }, { x: 59, w: 12, h: 1.5 },
      { x: 94, w: 24, h: 0.5 }, { x: 97, w: 18, h: 1 }, { x: 101, w: 10, h: 1.5 },
    ],
    platforms: [
      { x: 14, y: 6, w: 18.75 }, { x: 54, y: 6, w: 21.25 }, { x: 96, y: 6, w: 18.75 },
      { x: 58, y: 11, w: 16.25 }, { x: 100, y: 11, w: 11.25 },
    ],
    climbs: [
      { x: 20, y0: 1.5, y1: 6, kind: 'vine' }, { x: 30, y0: 1, y1: 6, kind: 'root' },
      { x: 62, y0: 1.5, y1: 6, kind: 'vine' }, { x: 72, y0: 1, y1: 6, kind: 'root' },
      { x: 104, y0: 1.5, y1: 6, kind: 'vine' }, { x: 112, y0: 1, y1: 6, kind: 'root' },
      { x: 60, y0: 6, y1: 11, kind: 'rope' }, { x: 70, y0: 6, y1: 11, kind: 'vine' },
      { x: 106, y0: 6, y1: 11, kind: 'rope' },
    ],
    decor: [
      { slot: 'deco.sign', x: 3.5 }, { slot: 'deco.old_tree', x: 8 }, { slot: 'deco.fern', x: 36 }, { slot: 'deco.mushroom', x: 42 }, { slot: 'deco.old_tree', x: 46 },
      { slot: 'deco.fern', x: 79.5 }, { slot: 'deco.old_tree', x: 84 }, { slot: 'deco.mushroom', x: 90 }, { slot: 'deco.dead_tree', x: 120 }, { slot: 'deco.sign', x: 126 },
      // v0.5.99: small growth instead of the full oaks on the y 6 boughs (16, 98)
      { slot: 'deco.fern', x: 16.5, y: 6 }, { slot: 'deco.lamp', x: 25, y: 6 }, { slot: 'deco.fern', x: 28, y: 6 },
      { slot: 'deco.mushroom', x: 56, y: 6 }, { slot: 'deco.lamp', x: 66, y: 6 }, { slot: 'deco.mushroom', x: 98.5, y: 6 }, { slot: 'deco.lamp', x: 110, y: 6 },
      { slot: 'deco.fern', x: 59, y: 11 }, { slot: 'deco.lamp', x: 72.5, y: 11 }, { slot: 'deco.mushroom', x: 102, y: 11 }, { slot: 'deco.lamp', x: 110, y: 11 },
    ],
    secrets: [{ id: 'ruined_arch', prop: 'ruined_arch', x: 65, y: 11, to: 'canopy_sanctum', arriveX: 4 }],
    npcs: [],
    portals: [{ x: 1, dir: 'west', arriveX: 40 }, { x: 128, dir: 'east', arriveX: 3 }], // v0.5.63: east end leads to the Stag's Hollow
    spawnZones: {
      // v0.5.34: Lv7-10 forest roster (the Shrine Wisps stay for the shrine hunt); v0.5.36: spread across the tiers
      // v0.5.63: Spiders, Boars and Wraiths only (Wolves moved to the Veil Glade; Shrine Wisps stay in the Canopy Sanctum)
      soul_silk_widow: [{ x: [15, 31], y: 6, n: 1 }, { x: [97, 113], y: 6, n: 1 }, { x: [59, 73], y: 11, n: 1 }, { x: [40, 100] }],
      briar_boar: [{ x: [10, 60] }, { x: [68, 118] }],
      wraith: [{ x: [60, 124] }],
    },
  },

  // v0.5.34: the Veil Glade (was the Charred Glade, v0.5.32), a cozy-eerie misty deep forest north of Whisperwood Camp. Three tiers: low stepping ledges
  // (1.5 tiles, jumpable), a mid canopy (5, by vine/rope) and two upper overlooks (9). Wolves and Boars hold the floor, Mice and Widows the ledges,
  // Lantern Wisps and Wraiths drift over the canopy.
  veil_glade: {
    widthTiles: 120,
    heightTiles: 16,
    sky: 0x4a5a78,
    ground: 'moss',
    hills: [0x3a4a62, 0x2c3a52],
    ambient: 'veil',
    kit: 'whisperwood',
    safe: false,
    spawnX: 4 * 32,
    water: [{ x: 40, w: 21, kind: 'bog', lift: 5 }], // v0.5.69: lift 12 -> 5 (ankle height). v0.5.63: the bog from Whisperwood, with a low surface (wading, toads on top)
    // v0.5.99: the three low stepping boughs (y 1.5 at 28 / 70 / 100) are gone: they sliced through the oaks, the Hero and the wolves
    platforms: [
      { x: 12, y: 5, w: 16.25 }, { x: 46, y: 5, w: 18.75 }, { x: 84, y: 5, w: 16.25 },
      { x: 50, y: 9, w: 21.25 }, { x: 88, y: 9, w: 13.75 },
    ],
    climbs: [
      { x: 14, y0: 0, y1: 5, kind: 'vine' }, { x: 62, y0: 0, y1: 5, kind: 'rope' },
      { x: 86, y0: 0, y1: 5, kind: 'vine' },
      { x: 52, y0: 5, y1: 9, kind: 'rope' }, { x: 90, y0: 5, y1: 9, kind: 'vine' },
    ],
    decor: [
      { slot: 'deco.sign', x: 3.5 }, { slot: 'deco.old_tree', x: 10 }, { slot: 'deco.mushroom', x: 22 }, { slot: 'deco.old_tree', x: 36 }, { slot: 'deco.reeds', x: 44 }, { slot: 'deco.reeds', x: 58 }, { slot: 'deco.fern', x: 66 },
      { slot: 'deco.old_tree', x: 76 }, { slot: 'deco.mushroom', x: 94 }, { slot: 'deco.dead_tree', x: 112 },
      { slot: 'deco.fern', x: 20, y: 5 }, { slot: 'deco.mushroom', x: 56, y: 5 }, { slot: 'deco.fern', x: 60, y: 9 }, { slot: 'deco.mushroom', x: 93, y: 9 }, { slot: 'deco.fern', x: 98, y: 9 }, // v0.5.99: no oak on the thin y 9 bough
    ],
    npcs: [],
    portals: [{ x: 1, dir: 'south', arriveX: 21.5 }, { x: 118, dir: 'east', arriveX: 3 }], // v0.5.63: east gate to the Shrine Camp (then the Forest Shrine)
    spawnZones: {
      // v0.5.63: Wolves, Wisps and Mire Toads only (Lv 7-8)
      moss_wolf: [{ x: [8, 37], n: 2 }, { x: [66, 112], n: 2 }],
      // v0.5.74: Shrine Wisps instead of Wisps, next to the Shrine Camp. v0.5.76: Prayer Candle 25%; three more on the top (y 9) boughs,
      // ledge-bound (their zones have `y`), two on the wide one and one on the narrow one.
      shrine_wisp: [{ x: [10, 110], n: 4 }, { x: [47, 63], y: 5, n: 1 }, { x: [52, 69], y: 9, n: 2 }, { x: [90, 100], y: 9, n: 1 }],
      mire_toad: [{ x: [42, 59], n: 3 }],
    },
  },

  // v0.5.39: the Forest Shrine (was the unbuilt Meadow Shrine), east of the Veil Glade. A mossy clearing with an old shrine: Frost Moths on the floor
  // and low boughs, Wraiths by the shrine steps, one or two Old Stumps in the clearing. Two bough tiers (5, 9) by vine / rope.
  forest_shrine: {
    // v0.5.99: 96 -> 72 tiles. The far east bough (70-86) and the empty floor past it are cut; the east end is a small clearing under an oak.
    widthTiles: 72,
    heightTiles: 14,
    sky: 0x587a78,
    ground: 'moss',
    hills: [0x4a6a60, 0x3a5a4e],
    ambient: 'forest',
    kit: 'whisperwood',
    safe: false,
    spawnX: 4 * 32,
    platforms: [{ x: 10, y: 5, w: 16.25 }, { x: 40, y: 5, w: 18.75 }, { x: 46, y: 9, w: 13.75 }],
    climbs: [
      { x: 12, y0: 0, y1: 5, kind: 'vine' }, { x: 42, y0: 0, y1: 5, kind: 'vine' },
      { x: 50, y0: 5, y1: 9, kind: 'rope' },
      // v0.5.39: second climb at the far end of each long platform (two-sided access)
      { x: 24, y0: 0, y1: 5, kind: 'rope' }, { x: 56, y0: 0, y1: 5, kind: 'rope' },
      // v0.5.99: the 5 -> 9 chain at x 56 is gone: it hung straight on from the ground chain below it and read as one doubled chain
    ],
    decor: [
      { slot: 'deco.sign', x: 3.5 }, { slot: 'deco.old_tree', x: 7 }, { slot: 'deco.fern', x: 20 }, { slot: 'deco.mushroom', x: 27.5 },
      // v0.5.99: the altar's setting: a lamp on each side, ferns and stones at its foot (the lamp from x 47 moved here)
      { slot: 'deco.fern', x: 30.5 }, { slot: 'deco.lamp', x: 32.3 }, { slot: 'deco.lamp', x: 37.7 }, { slot: 'deco.rocks', x: 39.2 },
      { slot: 'deco.fern', x: 48 }, { slot: 'deco.old_tree', x: 64 }, { slot: 'deco.mushroom', x: 68.5 },
      { slot: 'deco.fern', x: 18, y: 5 }, { slot: 'deco.lamp', x: 44, y: 5 }, { slot: 'deco.mushroom', x: 54, y: 5 }, { slot: 'deco.lamp', x: 55, y: 9 },
    ],
    // v0.5.43: the mossy altar, inspected for The Cold Shrine (E / Up); clear of the ladders (12/24/42/56) and its two lamps
    secrets: [{ id: 'cold_altar', prop: 'forest_shrine_altar', x: 35 }],
    npcs: [],
    portals: [{ x: 1, dir: 'west', arriveX: 36.5 }], // v0.5.63: back to the Shrine Camp
    spawnZones: {
      // v0.5.99: 6 -> 9 Frost Moths on the smaller map (one more on the west bough, one on the high bough, one more on the floor)
      frost_moth: [{ x: [12, 26], y: 5, n: 2 }, { x: [42, 58], y: 5, n: 1 }, { x: [47, 59], y: 9, n: 1 }, { x: [8, 70], n: 5 }],
      wraith: [{ x: [42, 58], y: 5, n: 1 }, { x: [30, 68], n: 1 }], // v0.5.63: fewer Wraiths, no Old Stump. v0.5.74: none until the altar is relit (see shrine.ts)
    },
  },

  // v0.5.36: the Canopy Sanctum (mid game), hidden behind the Ruined Arch on the Briar Trail. No portal ring: Up / E at the arch.
  // Two bough tiers over a mossy floor; the Lantern Shrine glows on the high bough. Rich in Lantern Wisps and Shrine Wisps.
  canopy_sanctum: {
    widthTiles: 60,
    heightTiles: 18,
    sky: 0x4a6a68,
    ground: 'moss',
    hills: [0x4c6a5e, 0x3e5a4c],
    ambient: 'forest',
    kit: 'whisperwood',
    safe: false,
    spawnX: 6 * 32,
    platforms: [{ x: 6, y: 5, w: 18.75 }, { x: 36, y: 5, w: 18.75 }, { x: 20, y: 10, w: 21.25 }],
    climbs: [
      { x: 9, y0: 0, y1: 5, kind: 'vine' }, { x: 51, y0: 0, y1: 5, kind: 'vine' },
      { x: 22, y0: 5, y1: 10, kind: 'rope' }, { x: 38.5, y0: 5, y1: 10, kind: 'rope' },
    ],
    decor: [
      { slot: 'deco.fern', x: 13 }, { slot: 'deco.mushroom', x: 17 }, { slot: 'deco.old_tree', x: 30 }, { slot: 'deco.fern', x: 45 }, { slot: 'deco.mushroom', x: 56 },
      { slot: 'deco.lamp', x: 14, y: 5 }, { slot: 'deco.fern', x: 18, y: 5 }, { slot: 'deco.lamp', x: 44, y: 5 }, { slot: 'deco.mushroom', x: 48, y: 5 },
      { slot: 'deco.lamp', x: 26.5, y: 10 }, { slot: 'deco.lamp', x: 35.5, y: 10 },
    ],
    secrets: [
      { id: 'ruined_arch_exit', prop: 'ruined_arch', x: 3.5, to: 'briar_trail', arriveX: 65, arriveY: 11 },
      { id: 'lantern_shrine', prop: 'lantern_shrine', x: 31, y: 10 },
    ],
    npcs: [],
    portals: [],
    spawnZones: {
      shrine_wisp: [{ x: [8, 22], y: 5, n: 2 }, { x: [38, 52], y: 5, n: 2 }, { x: [4, 56], n: 4 }],
    },
  },

  // v0.5.29: a small shrine clearing with a camp. Safe. v0.5.63: between the Veil Glade (west) and the Forest Shrine (east).
  // v0.5.78: shown as the Alder Chapel; the chapel, lantern, votive shelf, flagstones and offering table are drawn by scenes/world/chapel.ts (x 7.1-15.85).
  shrine_camp: {
    widthTiles: 40,
    sky: 0x5f7f78,
    ground: 'moss',
    hills: [0x4c6a5e, 0x3e5a4c],
    ambient: 'forest',
    kit: 'whisperwood',
    safe: true,
    spawnX: 4 * 32,
    platforms: [],
    decor: [
      { slot: 'deco.sign', x: 3.5 }, { slot: 'deco.fern', x: 5.5 }, { slot: 'deco.rocks', x: 22 }, // v0.5.78: tent and campfire gone, fern moved off the lantern
      { slot: 'deco.rock', x: 24.5 }, { slot: 'deco.rocks', x: 27 }, { slot: 'deco.old_tree', x: 31 }, { slot: 'deco.mushroom', x: 34 }, { slot: 'deco.fern', x: 36.5 },
    ],
    npcs: [{ id: 'shrine_keeper', name: 'Shrine Keeper', x: 14.7, role: 'travel', face: 'west' }], // v0.5.78: by the chapel door, before the offering table, facing the path in
    portals: [{ x: 1, dir: 'west', arriveX: 116 }, { x: 38, dir: 'east', arriveX: 3 }],
    spawnZones: {},
  },

  // v0.5.34: the Hollow Stag's own room, at the end of the Briar Trail (v0.5.63; was off Whisperwood Camp) (it used to stand at the end of the bog). Flat and closed; the Stag never leaves it.
  // A respawn shrine by the entrance counts down to its return (10 minutes).
  stag_hollow: {
    widthTiles: 44,
    sky: 0x3e5a58,
    ground: 'moss',
    hills: [0x3a5650, 0x2c4640],
    ambient: 'forest',
    kit: 'whisperwood',
    safe: false,
    spawnX: 4 * 32,
    arena: [3, 42],
    bossShrine: { x: 8, boss: 'hollow_stag' },
    platforms: [],
    decor: [
      { slot: 'deco.old_tree', x: 5 }, { slot: 'deco.mushroom', x: 12 }, { slot: 'deco.dead_tree', x: 17 }, { slot: 'deco.fern', x: 23 },
      { slot: 'deco.dead_tree', x: 29 }, { slot: 'deco.mushroom', x: 34 }, { slot: 'deco.dead_tree', x: 39 }, { slot: 'deco.old_tree', x: 42 },
    ],
    npcs: [],
    portals: [{ x: 1, dir: 'west', arriveX: 126 }], // v0.5.63: back to the end of the Briar Trail
    spawnZones: { hollow_stag: [{ x: [24, 38] }] },
  },
};

/** Old area ids (before v0.3.0) → the half a save lands in. */
// v0.3.1: sunny_pasture is a real area again (far west), so only the old Dirt Banks id is aliased.
export const AREA_ALIAS: Record<string, string> = { dirt_banks: 'dirt_banks_west', charred_glade: 'veil_glade', meadow_shrine: 'forest_shrine' }; // v0.5.34: Charred Glade saves land in the Veil Glade
