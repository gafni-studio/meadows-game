import Phaser from 'phaser';
import { ART } from '../../view';
import { TILE } from '../../data/assumptions';
import { caveTint } from './banks';
import { loadImage } from './loadClaims';
import { groundAt } from '../../world/surface';
import type { KitId } from './kit';
import type { WorldScene } from '../WorldScene';
import { Game } from '../../systems/GameState';
import { QUEST_PROPS, questPropsFor, secretGone } from './ridgeProps';

/**
 * v0.4.2: chibi props (art-direction/chibi/env/decor, copied to public/art/decor) for Meadow West and Town.
 * Native size like the tiles. `x` is in kit px along the world (1 tile = 102.4 px), the same numbers as the
 * layout table in meadow-town/KIT.md. Anchor bottom-centre, base on the physics ground (16 kit px below the
 * walking line, so the front grass lip overlaps it). Solid props sit behind characters; props never sit on a
 * portal, an NPC's spot or a ladder.
 */
const PROPS = ['barrel', 'bush_berries', 'bush_round', 'cottage_blue', 'cottage_red', 'cottage_thatch', 'crate', 'fence', 'flowers_pink', 'flowers_white',
  'lamp_post', 'practice_post_v3', 'practice_post_v3_hit1', 'practice_post_v3_hit2', 'practice_post_v3_hit3', 'rock_large', 'rocks_small', 'bank_rock', 'clod', 'river_stones', 'shop_goods', 'shop_market', 'signpost', 'tree_blossom', 'tree_round', 'tree_tall', 'well',
  'farm_gate_v2', 'haystack', 'hay_bale', 'scarecrow', 'water_trough', 'oak_old', 'camp_tent', 'campfire', 'oak_dark', 'fern', 'mushrooms', 'reeds', 'dead_tree',
  'hollow_oak', 'ruined_arch', 'lantern_shrine', 'forest_shrine_altar'];

/** x in kit px (Town, West) or, for `tiles` kits, in tiles; h = height in tiles of the surface the prop stands on (v0.5.6). */
type Prop = [name: string, x: number, h?: number];

/** v0.5.6: Sunny Pasture layout table of sunny-pasture/KIT.md (x in tiles, h = the hill under it). Uses `farm_gate_v2`, no rivets. */
const PASTURE: Prop[] = [
  ['rock_large', 2.6, 0], ['fence', 4.3, 0], ['farm_gate_v2', 6.1, 0], ['fence', 7.9, 0], ['haystack', 10.5, 0], ['bush_round', 12.4, 0], ['flowers_pink', 16.5, 0.5],
  ['scarecrow', 21.5, 1], ['tree_tall', 24, 1], ['hay_bale', 27.3, 1], ['flowers_white', 31.5, 0.5], ['bush_berries', 36, 0], ['flowers_white', 38.2, 0],
  ['rocks_small', 43, 0.5], // v0.5.98: on the new mound (was the slab)
  ['fence', 48.3, 0], ['fence', 50.1, 0], ['water_trough', 52.6, 0], ['flowers_pink', 57.8, 0.5], ['hay_bale', 62.5, 1], ['oak_old', 66, 1], ['haystack', 71, 1],
  // v0.5.98 (#277): x >= 89 moved west by 8 with the shorter pasture (116 tiles)
  ['flowers_pink', 76, 0.5], ['bush_round', 80, 0], ['rocks_small', 82, 0], ['tree_round', 92, 0.5], ['hay_bale', 96.5, 0.5], ['flowers_white', 100, 0.5],
  ['fence', 104.2, 0], ['fence', 106, 0], ['flowers_pink', 108.2, 0], ['signpost', 110, 0],
];

/** v0.5.33: Meadow East layout (x in tiles, h = ledge height; none = the ground or block under x). Ladders at 24/32/60/74/97/104, ropes 72/95.5. */
/** v0.5.98 (#277): 128 tiles; no trees under the ledges (17, 56, 100.5 are bushes now, trees moved to the open flats), no lone fences, the Hollow Oak at 121.5. */
const EAST: Prop[] = [
  ['signpost', 4], ['bush_round', 8.5], ['flowers_pink', 11], ['bush_round', 16.5], ['flowers_white', 21], ['rocks_small', 27.5],
  ['tree_round', 38.5], ['bush_berries', 41.2], ['tree_tall', 44], ['flowers_pink', 47], ['rock_large', 49], ['bush_round', 55], ['bush_round', 63], ['flowers_white', 65.5], ['rocks_small', 76.5],
  ['rock_large', 82], ['tree_round', 87], ['bush_berries', 90], ['bush_round', 100.5], ['flowers_pink', 108], ['rock_large', 112], ['signpost', 118],
  ['tree_tall', 28, 6], ['bush_round', 62, 6], ['tree_round', 100, 6],
  ['tree_tall', 69, 11], ['tree_round', 79, 11], ['tree_tall', 86, 11], ['signpost', 89, 11],
];

/** v0.5.36: Meadow West on its terraced hills (x in tiles, h = ledge height; none = the ground or hill under x). Clear of ladders 24/29/54/62/75, rope 59 and the Hollow Oak (39). */
/** v0.5.98 (#277): the slab at 6 is a low mound; the tree under the west ledge moved to the open flat (38.5); tree, rock and flowers by the town gate spaced out (no fence). */
const WEST: Prop[] = [
  ['flowers_pink', 3], ['signpost', 4.7], ['bush_round', 9], ['flowers_white', 13], ['bush_berries', 32.5], ['flowers_pink', 35], ['tree_tall', 38.5],
  ['bush_round', 42.5], ['rocks_small', 45.5], ['tree_tall', 48.5], ['flowers_white', 64.5], ['bush_berries', 68], ['flowers_pink', 71.5], ['tree_tall', 82.5],
  ['tree_round', 19, 6], ['bush_round', 26, 6], ['bush_round', 57, 6], ['tree_round', 72, 6], ['tree_round', 56, 11],
  ['rock_large', 86.2], ['flowers_white', 87.6],
];

/** v0.5.36: Sunlit Hollow props. Clear of ladders 21/25/43 and the oak (4). */
/** v0.5.98 (#277): the high nook keeps three props; the tree stands on the flat before the nook (was over a step at 31). */
const HOLLOW: Prop[] = [
  ['flowers_pink', 8], ['bush_round', 11.5], ['flowers_white', 14.5], ['bush_berries', 35.5], ['tree_round', 39.7],
  ['flowers_white', 19, 6], ['bush_round', 23, 6], ['flowers_pink', 27, 6],
  ['fern', 44.8, 4], ['flowers_pink', 46, 4], ['bush_berries', 47.4, 4], // high nook
  ['bush_round', 50], ['flowers_white', 52], ['rocks_small', 54],
];

/** v0.5.37: Solhaven's layout (x in tiles, h = the terrace the prop stands on). Clear of the NPCs (8, 32.5, 87, 96), the chest (21.5), the ladder (100.5) and the arches (40, 69.5, 105, 126). */
/** v0.5.98 (#277): the Plaza is tree, lamp, fountain, bench (no banners or signpost over the fountain); no lamp or signpost squeezed against the Catacombs arch (40). */
const SOLHAVEN: Prop[] = [
  ['solhaven_lamp', 10.5, 0], ['solhaven_planter', 11.6, 0], ['solhaven_house_a', 14.5, 0], ['solhaven_planter', 17.6, 0], ['solhaven_lamp', 18.5, 0],
  ['solhaven_banner', 19.9, 0], ['solhaven_banner', 23.1, 0], ['solhaven_house_b', 25.5, 0], ['solhaven_planter', 28.4, 0], ['solhaven_forge', 32.5, 0],
  ['solhaven_tree', 55, 3], ['solhaven_lamp', 58.4, 3], ['solhaven_fountain', 61.6, 3], ['solhaven_bench', 65.6, 3],
  ['solhaven_banner', 82.9, 6], ['solhaven_hall', 87, 6], ['solhaven_banner', 90.5, 6], ['solhaven_planter', 91.5, 6], ['solhaven_apothecary', 96, 6], ['solhaven_lamp', 99.4, 6], ['signpost', 102.3, 6],
  ['solhaven_lamp', 121, 0], ['signpost', 123.3, 0],
];
/** v0.5.38: Pilgrim's Ascent (x in tiles, h = ledge height; none = the ground or mound under x). Clear of the ladders, portals and the arch / pool. */
/** v0.5.98 (#277): re-laid for the 104-tile road: every base on one flat step, a Solhaven tree in the gap before the last mound, a planter on the big mound. */
const PILGRIMS_ROAD: Prop[] = [
  ['signpost', 4.5], ['solhaven_lamp', 7.5], ['pilgrim_waystone', 10.2], ['solhaven_bench', 21], ['solhaven_lamp', 33], ['pilgrim_waystone', 40],
  ['solhaven_lamp', 43.5], ['solhaven_planter', 59], ['pilgrim_waystone', 71], ['solhaven_tree', 79], ['pilgrim_waystone', 93.5], ['solhaven_lamp', 97], ['signpost', 99.5],
  ['solhaven_lamp', 18.5, 5], ['pilgrim_waystone', 24.5, 5], ['solhaven_lamp', 50, 6], ['pilgrim_waystone', 58, 10], ['solhaven_lamp', 61, 10],
  ['solhaven_lamp', 89, 5],
];
/** v0.5.98 (#277): props only (geometry and spawns kept): waystones and the bench reseated on flat steps, the overlook holds just the arch and a lamp, no banner under the east ledge. */
const SUNLIT_RIDGE: Prop[] = [
  ['signpost', 4.5], ['pilgrim_waystone', 8.5], ['solhaven_lamp', 12], ['solhaven_bench', 25], ['pilgrim_waystone', 35], ['solhaven_lamp', 44], ['pilgrim_waystone', 52],
  ['solhaven_lamp', 56.5], ['solhaven_bench', 74], ['pilgrim_waystone', 83], ['solhaven_lamp', 92], ['pilgrim_waystone', 100], ['solhaven_lamp', 124],
  ['solhaven_lamp', 17, 6], ['pilgrim_waystone', 25, 6], ['pilgrim_waystone', 26, 11], ['solhaven_lamp', 29.5, 11],
  ['solhaven_lamp', 64, 6], ['solhaven_bench', 77, 6], ['pilgrim_waystone', 74.8, 11], ['solhaven_lamp', 78.6, 11], ['solhaven_lamp', 77.6, 15],
  ['solhaven_lamp', 111, 6], ['pilgrim_waystone', 116, 6],
];
const GROTTO: Prop[] = [
  ['solhaven_lamp', 9], ['pilgrim_waystone', 22.5], ['solhaven_lamp', 30], ['pilgrim_waystone', 52], ['solhaven_lamp', 58],
  ['solhaven_lamp', 20, 5], ['solhaven_lamp', 41, 5], ['solhaven_lamp', 31.5, 9],
];
const PILGRIM_LAYOUT: Record<string, Prop[]> = { pilgrims_road: PILGRIMS_ROAD, sunlit_ridge: SUNLIT_RIDGE, weeping_grotto: GROTTO };
/** The Pilgrim's Ascent areas: their painted waystone, ruin and pool (art/pilgrims) plus the Solhaven lamp / bench / banner they borrow. */
const PILGRIM_AREAS = new Set(Object.keys(PILGRIM_LAYOUT));
const PILGRIM_ART = ['pilgrim_waystone', 'sun_arch_ruin', 'grotto_lantern_pool', 'supply_cart_stranded']; // v0.5.101: + Torin's stranded cart

/** v0.5.37c: the v2 carved-sandstone sprites (flat bottoms, no padding) replace the v1 buildings, fountain and tree; the wider Hall and Apothecary scale down so their footprints stay near v1's. */
/** v0.5.37b: painted-size multipliers (buildings 1.35-1.5x so they read against the 50-unit Hero; the dressing props are sized to the Hero). Painted order back to front: tree, banners, bench. */
const SOL_SCALE: Record<string, number> = { solhaven_hall: 1.3, solhaven_forge: 1.5, solhaven_apothecary: 1.2, solhaven_house_a: 1.4, solhaven_house_b: 1.35, solhaven_fountain: 1.5, solhaven_tree: 1.4, solhaven_banner: 1.4, solhaven_bench: 0.95 };
const SOL_BEHIND = new Set(['solhaven_tree', 'solhaven_banner', 'solhaven_bench']); // behind the lamps and signposts
const SOL_V2 = new Set(['hall', 'forge', 'apothecary', 'house_a', 'house_b', 'fountain', 'tree']); // v0.5.37c: v1 files stay in the repo
const SOLHAVEN_ART = ['hall', 'forge', 'apothecary', 'house_a', 'house_b', 'gate', 'fountain', 'lamp', 'bench', 'planter', 'banner', 'tree'];

const LAYOUT: Partial<Record<KitId, Prop[]>> = {
  // Layout table of meadow-town/KIT.md (4800 px street). Pell, Mara, Calden, Ila and Tamsin stand at its x values.
  meadow_town: [
    ['fence', 250], ['signpost', 380], ['cottage_red', 640], ['lamp_post', 1040], ['shop_goods', 1240], ['crate', 1350], ['barrel', 1410],
    ['well', 1800], ['tree_round', 2150], ['fence', 2420], ['cottage_blue', 2700], ['shop_market', 3220], ['barrel', 3335], ['lamp_post', 3500],
    ['tree_blossom', 3720], ['cottage_thatch', 4080], ['signpost', 4520], ['fence', 4620],
  ],
};

/** v0.5.33: per-prop Y offset (world units, + = down). The tent art has empty rows under its feet, so it hovered over the grass. */
const Y_OFF: Record<string, number> = {
  camp_tent: 8, campfire: 3, oak_dark: 4, oak_old: 4, tree_round: 3, tree_tall: 3, tree_blossom: 3, dead_tree: 3,
  shop_market: 3, shop_goods: 3, cottage_blue: 3, cottage_red: 3, cottage_thatch: 3, well: 2, haystack: 2,
  mushrooms: 1, fern: 1, bush_round: 1, bush_berries: 1, rock_large: 2, bank_rock: 2,
};
/** v0.5.35: every prop sinks this far below the walking line, into the grass_front band (physTop + 1..5), so the front grass tucks its base. */
export const GROUND_SINK = 4;
/** v0.5.33: big ground props get a soft contact shadow so they sit on the grass. */
const SHADOWED = new Set(['pilgrim_waystone', 'solhaven_hall', 'solhaven_forge', 'solhaven_apothecary', 'solhaven_house_a', 'solhaven_house_b', 'solhaven_fountain', 'solhaven_tree', 'solhaven_bench', 'solhaven_planter', 'camp_tent', 'campfire', 'tree_blossom', 'tree_round', 'tree_tall', 'oak_old', 'oak_dark', 'dead_tree', 'hollow_oak', 'ruined_arch', 'rock_large', 'bank_rock', 'haystack', 'cottage_blue', 'cottage_red', 'cottage_thatch', 'well', 'shop_goods', 'shop_market']);

/** Place a decor prop with its base at (x, baseY): bottom-centre, painted scale, per-prop offset, optional soft shadow. */
export function put(scene: WorldScene, name: string, x: number, baseY: number, depth = 1.6, sink = GROUND_SINK): Phaser.GameObjects.Image {
  const y = baseY + sink + (sink === GROUND_SINK ? (Y_OFF[name] ?? 0) : 0);
  const img = scene.add.image(x, y, `decor.${name}`).setOrigin(0.5, 1).setScale(ART * (SOL_SCALE[name] ?? 1)).setDepth(depth);
  if (SHADOWED.has(name)) scene.add.ellipse(x, y - 3, img.displayWidth * 0.62, Math.max(4, img.displayHeight * 0.045), 0x000000, 0.14).setDepth(Math.min(depth - 0.05, 1.55));
  return img;
}

export function preloadProps(scene: Phaser.Scene): void {
  for (const n of PROPS) scene.load.image(`decor.${n}`, `art/decor/${n}.png`);
}

/** v0.5.37: Solhaven's painted buildings and props (1.9 MB): only the areas that show them load them (Solhaven and the Dirt Banks East gate). */
export function solhavenDecor(areaId: string): [key: string, file: string][] {
  if (PILGRIM_AREAS.has(areaId)) { // v0.5.38
    const sol = areaId === 'pilgrims_road' ? ['lamp', 'bench', 'banner', 'planter', 'tree'] : ['lamp', 'bench', 'banner']; // v0.5.98: the road borrows the tree and planter too
    return [...sol.map((n): [string, string] => [`decor.solhaven_${n}`, `art/solhaven/solhaven_${n}${SOL_V2.has(n) ? '_v2' : ''}.png`]),
      ...PILGRIM_ART.map((n): [string, string] => [`decor.${n}`, `art/pilgrims/${n}.png`])];
  }
  if (areaId !== 'solhaven' && areaId !== 'dirt_banks_east') return [];
  const quest = areaId === 'solhaven' ? QUEST_PROPS.map((q): [string, string] => [`decor.${q.name}`, `art/pilgrims/${q.name}.png`]) : []; // v0.5.101: small, always queued so a turn-in can show them at once
  return [...SOLHAVEN_ART.map((n): [string, string] => [`decor.solhaven_${n}`, `art/solhaven/solhaven_${n}${SOL_V2.has(n) ? '_v2' : ''}.png`]), ...quest];
}
/** Queue the area's Solhaven / pilgrim decor (v0.5.91: the neighbour warm-up usually has it ready already). */
export function preloadSolhaven(scene: Phaser.Scene, areaId: string): void {
  for (const [k, f] of solhavenDecor(areaId)) if (!scene.textures.exists(k)) loadImage(scene, k, f);
}

/** World-unit x of a layout px value. */
export const kitX = (px: number) => px * ART;

/** v0.5.5: Dirt Banks keeps the area's decor slots and positions; each slot is now a painted prop. */
const BANKS_SLOT: Record<string, string> = { 'deco.rock': 'bank_rock', 'deco.clod': 'clod', 'deco.sign': 'signpost', 'deco.bush': 'bush_round', 'deco.tree_round': 'tree_round' };
/** v0.5.6: Whisperwood's slot mapping (whisperwood/KIT.md). */
const WOOD_SLOT: Record<string, string> = { 'deco.tent': 'camp_tent', 'deco.campfire': 'campfire', 'deco.sign': 'signpost', 'deco.old_tree': 'oak_dark', 'deco.fern': 'fern',
  'deco.mushroom': 'mushrooms', 'deco.reeds': 'reeds', 'deco.dead_tree': 'dead_tree',
  'deco.market': 'shop_market', 'deco.rock': 'rock_large', 'deco.rocks': 'rocks_small',
  'deco.lamp': 'lamp_post' }; // v0.5.36: lantern nooks // v0.5.29: the camps
/** A few stones along the river (West only; optional in the spec). x in tiles. */
const RIVER_STONES = [22, 47, 75, 98];

export function kitProps(scene: WorldScene, kit: KitId, physTop: number): void {
  if (kit === 'dirt_banks') {
    const tint = caveTint(scene);
    const putB = (name: string, x: number, y: number, depth = 1.6) => {
      const i = put(scene, name, x * TILE, physTop - y * TILE, depth); // base 16 kit px under the walking line
      if (tint !== undefined) i.setTint(tint);
    };
    for (const d of scene.geo.decor) if (BANKS_SLOT[d.slot]) putB(BANKS_SLOT[d.slot], d.x, d.y ?? 0);
    if (!tint) for (const x of RIVER_STONES) putB('river_stones', x, 0, 10.6); // v0.5.6: on the walking line (was y -2 = 64 units below), in front of the water (10.5), on the pebble lip
  }
  if (kit === 'whisperwood') { // v0.5.6: the area's decor slots; ledge props stand on their ledge (its base is groundY - y tiles), others on a block or the ground
    for (const d of scene.geo.decor) {
      const name = WOOD_SLOT[d.slot], y = d.y ?? groundAt(scene.geo, d.x); // v0.5.36: hills (blocks) under ground props
      if (!name) continue;
      const ledge = scene.geo.platforms.some((p) => p.y === y && d.x >= p.x && d.x <= p.x + p.w);
      put(scene, name, d.x * TILE, physTop - y * TILE, 1.6, ledge ? 2 : GROUND_SINK); // v0.5.35: thin branch ledges sink less
    }
  }
  if (kit === 'sunny_pasture') { // x in tiles, per-prop surface height
    for (const [name, x, h] of PASTURE) put(scene, name, x * TILE, physTop - (h ?? 0) * TILE);
  }
  for (const [name, px] of LAYOUT[kit] ?? []) {
    put(scene, name, kitX(px), physTop);
  }
  if (kit === 'meadow_west') for (const [name, x, h] of scene.areaId === 'sunlit_hollow' ? HOLLOW : WEST) put(scene, name, x * TILE, physTop - (h ?? groundAt(scene.geo, x)) * TILE);
  if (PILGRIM_LAYOUT[scene.areaId]) for (const [name, x, h] of PILGRIM_LAYOUT[scene.areaId]) put(scene, name, x * TILE, physTop - (h ?? groundAt(scene.geo, x)) * TILE, name === 'solhaven_lamp' ? 1.7 : SOL_BEHIND.has(name) ? 1.5 : 1.6); // v0.5.38
  else if (kit === 'solhaven') for (const [name, x, h] of SOLHAVEN) put(scene, name, x * TILE, physTop - (h ?? 0) * TILE, name === 'solhaven_lamp' ? 1.7 : SOL_BEHIND.has(name) ? 1.5 : 1.6);
  // v0.5.36: hidden landmarks stand on their ground, hill or ledge (same sink as the area's other props)
  for (const sc of scene.geo.secrets ?? []) {
    if (secretGone(sc.id)) continue; // v0.5.101: Torin's cart went home
    if (sc.own) continue; // v0.5.104: drawn by its area's module (Windcrest's journal and brazier)
    const y = sc.y ?? groundAt(scene.geo, sc.x), ledge = scene.geo.platforms.some((p) => p.y === y && sc.x >= p.x && sc.x <= p.x + p.w);
    put(scene, sc.prop, sc.x * TILE, physTop - y * TILE, 1.55, ledge && kit === 'whisperwood' ? 2 : GROUND_SINK);
  }
  questProps(scene, physTop);
  if (kit === 'meadow_east') { // v0.5.33: East had no props. x in tiles; ground height from the blocks, ledge props give h. Clear of ladders, ropes and portals.
    for (const [name, x, h] of EAST) put(scene, name, x * TILE, physTop - (h ?? groundAt(scene.geo, x)) * TILE);
  }
  // v0.5.4: practice post v3 (219x198 canvas, art leans right). Placed at the area's postX; wobbles on each counted hit.
  if (scene.postX !== null) scene.postImg = scene.add.image(scene.postX, physTop + GROUND_SINK, 'decor.practice_post_v3').setOrigin(0.5, 1).setScale(ART).setDepth(1.6);
}

/** v0.5.101 (#274): the cloak rack and Torin's cart (ridgeProps.ts): drawn on entry once earned, and the moment the quest completes. */
function questProps(scene: WorldScene, physTop: number): void {
  const drawn = new Set<string>();
  const draw = () => {
    for (const q of questPropsFor(scene.areaId)) {
      if (drawn.has(q.name) || !scene.textures.exists(`decor.${q.name}`)) continue;
      drawn.add(q.name);
      put(scene, q.name, q.x * TILE, physTop - groundAt(scene.geo, q.x) * TILE, 1.6);
    }
  };
  draw();
  if (!QUEST_PROPS.some((q) => q.area === scene.areaId)) return;
  Game.events.on('quest', draw);
  scene.events.once('shutdown', () => Game.events.off('quest', draw));
}

/** v0.5.4: hit1 70 ms, hit2 90 ms, hit3 80 ms, back to idle; mirrored when the hero hits from the right. */
export function wobblePost(scene: WorldScene, fromX: number): void {
  const img = scene.postImg;
  if (!img) return;
  img.setFlipX(fromX > img.x);
  scene.postTimers.forEach((t) => t.remove());
  scene.postTimers = [];
  const steps: [string, number][] = [['hit1', 0], ['hit2', 70], ['hit3', 160], ['', 240]];
  for (const [f, at] of steps) {
    const set = () => img.setTexture(f ? `decor.practice_post_v3_${f}` : 'decor.practice_post_v3');
    if (at === 0) set(); else scene.postTimers.push(scene.time.delayedCall(at, set));
  }
}
