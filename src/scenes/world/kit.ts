import Phaser from 'phaser';
import { TILE } from '../../data/assumptions';
import { ART, OFFX, OFFY, VIEW_W, restScrollY } from '../../view';
import type { WorldScene } from '../WorldScene';
import { caveTint, preloadBanks, riverSpans, riverBed, riverFront } from './banks';
import { deferBackdrop, trimmedFrame } from './backdrops';
import { preloadWood, bogSpans, bogLifts, bogBed, bogFront, vineClimb } from './wood';
import { ensureChainTextures, CHAIN_MID, CHAIN_TOP, CHAIN_TOP_H, CHAIN_W } from './chains';
import { Game } from '../../systems/GameState';
import { beaconLit } from '../../systems/windcrest';
import { distantBeacon } from './distantBeacon';

/**
 * v0.3.2: Meadow East built from the painted tile kit (art-direction/chibi/env/meadow-east, KIT.md).
 * v0.4.0: pieces are the native painted files, drawn at S = 1/ZOOM world units per kit px; the camera zoom
 * (src/view.ts) makes that exactly one screen pixel per kit pixel. All positions below are world units.
 * Visuals only: collision bodies stay exactly as before (terrain.ts keeps them, invisible).
 *
 * Draw order (KIT.md): sky, far hills, near hills, ground fill/tops/undersides, ladders and ropes,
 * characters, then `grass_front` over their feet.
 */
/** Kit id -> asset folder and texture prefix (v0.4.2: West and Town use the same renderer as East). */
export type KitId = 'meadow_east' | 'meadow_west' | 'meadow_town' | 'dirt_banks' | 'sunny_pasture' | 'whisperwood' | 'solhaven' | 'sunlit_ridge' | 'weeping_grotto' | 'windcrest';
/** v0.5.6: Sunny Pasture draws with Meadow West's tiles (its own near hills); Whisperwood has `wood`. */
const PREFIX: Record<KitId, string> = { meadow_east: 'east', meadow_west: 'west', meadow_town: 'town', dirt_banks: 'banks', sunny_pasture: 'west', whisperwood: 'wood', solhaven: 'solhaven', sunlit_ridge: 'ridge', weeping_grotto: 'grotto', windcrest: 'windcrest' }; // v0.5.37b: Solhaven has its own painted kit (art/solhaven_kit/), drawn untinted
/** Kits with their own preload (the rest load the common piece list below). */
const OWN_PRELOAD = new Set<KitId>(['dirt_banks', 'sunny_pasture', 'whisperwood', 'solhaven', 'sunlit_ridge', 'weeping_grotto', 'windcrest']);
/** Town is flat: its kit has no platform or rope pieces. */
const FLAT = new Set(['platform_mid', 'platform_left', 'platform_right', 'platform_under_mid', 'platform_under_left', 'platform_under_right', 'rope_top', 'rope_mid', 'rope_bottom']);
const TILES = ['ground_top', 'ground_top_256', 'ground_fill', 'ground_fill_256', 'ground_cap_left', 'ground_cap_right', 'ground_fill_cap_left', 'ground_fill_cap_right',
  'platform_mid', 'platform_left', 'platform_right', 'platform_under_mid', 'platform_under_left', 'platform_under_right',
  'grass_front', 'rope_top', 'rope_mid', 'rope_bottom', 'portal']; // v0.5.81: the runged ladder pieces are no longer loaded (no climb draws one)

/** v0.5.37b: Solhaven's own kit pieces (public/art/solhaven_kit). */
const SOL_TILES = TILES.filter((n) => !/^(grass_front|rope_|portal)/.test(n)).concat(['sky', 'far', 'near']);

/** v0.5.38: Pilgrim's Ascent. Pilgrim's Road draws with the Solhaven kit itself. Cairn Ridge has its own ground, platforms and near hills (art/sunlit_ridge_kit) over Solhaven's sky
 *  and far hills; the Weeping Grotto has a full kit of its own (sky, far, near). Climbs there are chains (kitClimbs). */
const RIDGE_TILES = SOL_TILES.filter((n) => !/^(sky$|far$)/.test(n));
/** v0.5.100: Windcrest Ruins has the grotto's piece list plus its own `grass_front` and a gloomy sky for before the beacon is lit. */
const WINDCREST_TILES = RIDGE_TILES.concat(['sky', 'far', 'grass_front']);
/** v0.5.100: the cool dim wash on Windcrest's far / near hills while the beacon is dark. */
export const GLOOM_TINT = 0x8e99b6;
/** Kits with no grass_front strip over the characters' feet. */
const NO_FRONT = new Set(['solhaven', 'ridge', 'grotto']);

/** Feet stand 5 px (kit: 16-20 px at full scale) below the walking line, so the line sits 5 px above the physics top. */
const S = ART; // world units per kit px (5/16)
const FEET = 5;
const CAP = 64 * S, TOP_H = 96 * S;
const DEPTH = { sky: -30, far: -20, near: -10, base: 1, under: 1.9, platform: 2, climb: 2.2, vine: 2.1, front: 10.5 };

export function preloadKits(scene: Phaser.Scene): void {
  preloadBanks(scene); // v0.5.5: Dirt Banks has its own piece list
  preloadWood(scene); // v0.5.6
  const bd = (key: string, file: string) => (/\.(sky|far|near)$/.test(key) ? deferBackdrop(key, file) : scene.load.image(key, file)); // v0.5.45: the big pictures load per area
  for (const n of SOL_TILES) bd(`solhaven.${n}`, `art/solhaven_kit/${n}.png`); // v0.5.37b: no grass_front, rope or portal pieces
  for (const n of RIDGE_TILES) bd(`ridge.${n}`, `art/sunlit_ridge_kit/${n}.png`); // v0.5.38
  for (const n of RIDGE_TILES.concat(['sky', 'far'])) bd(`grotto.${n}`, `art/weeping_grotto_kit/${n}.png`);
  for (const n of WINDCREST_TILES) bd(`windcrest.${n}`, `art/windcrest_kit/${n}.png`); // v0.5.100
  deferBackdrop('windcrest.sky_gloom', 'art/windcrest_kit/sky_gloom.png');
  deferBackdrop('pasture.near', 'art/pasture/near-hills.png');
  for (const id of (Object.keys(PREFIX) as KitId[]).filter((k) => !OWN_PRELOAD.has(k))) {
    const p = PREFIX[id];
    for (const n of TILES) if (id !== 'meadow_town' || !FLAT.has(n)) scene.load.image(`${p}.${n}`, `art/${p}/${n}.png`);
    deferBackdrop(`${p}.sky`, `art/${p}/sky-deband.webp`); // art: de-banded West/East/Town skies (lossless WebP)
    const v2 = id === 'meadow_east' ? '-v2' : ''; // v0.4.4: East's v2 hills tile straight
    deferBackdrop(`${p}.far`, `art/${p}/far-hills${v2}.png`);
    deferBackdrop(`${p}.near`, `art/${p}/near-hills${v2}.png`);
  }
}
/** v0.5.5: Dirt Banks has no portal piece of its own: West uses Meadow West's, the cave Meadow East's. */
/** v0.5.6: Pasture and Whisperwood use Meadow West's portal too. */
export const kitPortalKey = (kit: KitId, cave = false) => (kit === 'dirt_banks' ? (cave ? 'east.portal' : 'west.portal') : kit === 'whisperwood' ? 'west.portal' : kit === 'solhaven' || kit === 'sunlit_ridge' || kit === 'weeping_grotto' || kit === 'windcrest' ? 'east.portal' : `${PREFIX[kit]}.portal`); // v0.5.37b: Solhaven borrows East's portal ring
/** Sky, far and near picture keys of a kit. */
const backdrop = (kit: KitId): [string, string, string] => {
  if (kit === 'dirt_banks') return ['west.sky', 'banks.far', 'banks.near'];
  if (kit === 'sunny_pasture') return ['west.sky', 'west.far', 'pasture.near'];
  if (kit === 'sunlit_ridge') return ['solhaven.sky', 'solhaven.far', 'ridge.near']; // v0.5.38
  if (kit === 'windcrest') return [Game.player && beaconLit(Game.player) ? 'windcrest.sky' : 'windcrest.sky_gloom', 'windcrest.far', 'windcrest.near']; // v0.5.100
  const p = PREFIX[kit];
  return [`${p}.sky`, `${p}.far`, `${p}.near`];
};

const run = (scene: WorldScene, key: string, x: number, y: number, w: number, h: number, depth: number, phaseX = x) => {
  const t = scene.add.tileSprite(x, y, w, h, key).setOrigin(0, 0).setDepth(depth).setTileScale(S, S).setTilePosition((x - phaseX) / S, 0);
  const tint = caveTint(scene);
  return tint === undefined ? t : t.setTint(tint);
};
const img = (scene: WorldScene, key: string, x: number, y: number, depth: number, ox = 0, oy = 0) => {
  const i = scene.add.image(x, y, key).setOrigin(ox, oy).setDepth(depth).setScale(S);
  const tint = caveTint(scene);
  return tint === undefined ? i : i.setTint(tint);
};

/** v0.5.45: the picture keys an area's kit draws as backdrop (the cave is one fixed picture). */
export function kitBackdropKeys(kit: KitId, cave: boolean): string[] {
  return kit === 'dirt_banks' && cave ? ['banks.cave'] : backdrop(kit);
}

/** Sky and two hill layers, tiled sideways. v0.4.4: all three kits tile straight (East's -v2 hills
 *  continue edge to edge); the sky does not tile, so it stays fixed. */
export function kitParallax(scene: WorldScene, kit: KitId, W: number, H: number): void {
  if (kit === 'dirt_banks' && scene.geo.ambient === 'cave') { // v0.5.5: cave.jpg is the whole backdrop, fixed to the camera
    scene.add.image(OFFX, OFFY, 'banks.cave').setOrigin(0, 0).setScale(S).setScrollFactor(0).setDepth(DEPTH.sky);
    return;
  }
  const [skyKey, farKey, nearKey] = backdrop(kit);
  scene.add.image(OFFX, OFFY, skyKey).setOrigin(0, 0).setScale(S).setScrollFactor(0).setDepth(DEPTH.sky).setName('kit.sky'); // 1920x1080 = exactly the view
  const gloom = kit === 'windcrest' && skyKey.endsWith('_gloom'); // v0.5.100: the hills are washed cool and dim until the beacon burns
  const iw = 1920 * S; // 600 world units per hill picture
  for (const [key, sf, depth] of [[farKey, 0.2, DEPTH.far], [nearKey, 0.45, DEPTH.near]] as const) {
    const y = restScrollY(H) * sf + OFFY; // at rest on the base ground the layer's top is the screen's top
    const n = Math.ceil((W * sf + OFFX * 2 + VIEW_W) / iw) + 1;
    const { frame, top } = trimmedFrame(scene, key); // v0.5.77: skip the picture's empty rows (overdraw)
    for (let i = 0; i < n; i++) {
      const im = scene.add.image(i * iw, y + top * S, key, frame).setOrigin(0, 0).setScale(S).setScrollFactor(sf, sf).setDepth(depth).setName('kit.hills');
      if (gloom) im.setTint(GLOOM_TINT);
    }
  }
  distantBeacon(scene, W, H); // v0.5.100: the relit Windcrest Beacon, far off behind Pilgrim's Road and Cairn Ridge
}

/** A run of top tiles: left cap, long mid, right cap, with dirt fill below down to `bottom` and grass tips in front. */
function ground(scene: WorldScene, p: string, x: number, w: number, line: number, bottom: number, depth: number, front: [number, number][], kind: 'ground' | 'platform', gaps: [number, number][] = [], topH = TOP_H): void {
  const mid = kind === 'ground' ? 'ground_top' : 'platform_mid';
  const capped = x > 0; // the world-edge base strip has no caps
  const capW = capped ? CAP : 0;
  if (capped) img(scene, `${p}.${kind === 'ground' ? 'ground_cap_left' : 'platform_left'}`, x, line, depth + 0.01);
  for (const [a, b] of visible(x + capW, x + w - capW, gaps)) run(scene, `${p}.${mid}`, a, line, b - a, topH, depth + 0.01, x + capW); // v0.5.5: gaps = river
  if (capped) img(scene, `${p}.${kind === 'ground' ? 'ground_cap_right' : 'platform_right'}`, x + w - CAP, line, depth + 0.01);
  if (kind === 'ground') {
    const fy = line + TOP_H;
    run(scene, `${p}.ground_fill`, x + capW, fy, w - capW * 2, bottom - fy, depth, x + capW);
    if (capped) { img(scene, `${p}.ground_fill_cap_left`, x, fy, depth); img(scene, `${p}.ground_fill_cap_right`, x + w - CAP, fy, depth); }
  }
  // Front grass: same x and phase as the top mid, in front of characters. Skip stretches a taller hill covers.
  if (!NO_FRONT.has(p)) for (const [a, b] of front) run(scene, `${p}.grass_front`, a, line, b - a, 32 * S, DEPTH.front, x + capW);
}

/** Subtract the covered x ranges from [a, b]. */
function visible(a: number, b: number, covers: [number, number][]): [number, number][] {
  let out: [number, number][] = [[a, b]];
  for (const [c0, c1] of covers) {
    const next: [number, number][] = [];
    for (const [s, e] of out) {
      if (c1 <= s || c0 >= e) next.push([s, e]);
      else { if (c0 - s > 1) next.push([s, c0]); if (e - c1 > 1) next.push([c1, e]); }
    }
    out = next;
  }
  return out;
}

export function kitTerrain(scene: WorldScene, kit: KitId, W: number, H: number, physTop: number): void {
  const geo = scene.geo, p = PREFIX[kit];
  const line0 = physTop - FEET;
  const blocks = [...(geo.blocks ?? [])].sort((p, q) => p.h - q.h);
  // Base strip (ground grass tips are hidden where a hill covers the strip).
  const hillCovers = blocks.map((b): [number, number] => [b.x * TILE + CAP, (b.x + b.w) * TILE - CAP]);
  const river = kit === 'dirt_banks' ? riverSpans(scene) : [];
  const bog = kit === 'whisperwood' ? bogSpans(scene) : []; // v0.5.6
  ground(scene, p, 0, W, line0, H, DEPTH.base, visible(0, W, [...hillCovers, ...river, ...bog]), 'ground', [...river, ...bog]);
  if (bog.length) {
    bogBed((k, x, y, w, h, d, ph = x) => run(scene, k, x, y, w, h, d, ph), (k, x, y, d) => img(scene, k, x, y, d), bog, line0, DEPTH.base + 0.01);
    bogFront((k, x, y, w, h, d, ph = x) => run(scene, k, x, y, w, h, d, ph), (k, x, y, d) => img(scene, k, x, y, d), bog, line0, DEPTH.front, bogLifts(scene));
  }
  if (river.length) {
    const r = (key: string, x: number, y: number, w: number, h: number, d: number, ph = x) => run(scene, key, x, y, w, h, d, ph);
    const i = (key: string, x: number, y: number, d: number, ox = 0, oy = 0) => img(scene, key, x, y, d, ox, oy);
    riverBed(r, i, river, line0, DEPTH.base + 0.01);
    riverFront(scene, r, i, river, line0, DEPTH.front);
  }
  // Hills: each one a ground run on a mound of dirt. Lower ones first, so taller ones overlap them.
  blocks.forEach((b, i) => {
    const x = b.x * TILE, w = b.w * TILE, line = line0 - b.h * TILE;
    const higher = blocks.filter((o) => o.h > b.h).map((o): [number, number] => [o.x * TILE + CAP, (o.x + o.w) * TILE - CAP]);
    ground(scene, p, x, w, line, H, 1.2 + i * 0.01, visible(x + CAP, x + w - CAP, higher), 'ground');
  });
  // Terraces: platform body + undersides tucked 5 px (16 kit px) under it. Platform physics top = groundY - y*TILE.
  for (const pl of geo.platforms) {
    const x = pl.x * TILE, w = pl.w * TILE, line = scene.groundY - pl.y * TILE - FEET;
    if (kit === 'dirt_banks' && pl.w <= 3) { img(scene, 'banks.ledge_hop', x, line, DEPTH.platform); continue; } // v0.5.5: hop, no underside
    if (kit === 'whisperwood') { ground(scene, p, x, w, line, H, DEPTH.platform, [], 'platform', [], 117 * S); continue; } // v0.5.36: thick mossy bough (117 px, own underside), no front moss
    if (scene.areaId === 'pilgrims_road' || scene.areaId === 'sunlit_ridge') { ground(scene, 'ridge', x, w, line, H, DEPTH.platform, [], 'platform'); continue; } // v0.5.38b: trail ledges = the ridge's rough limestone slab (own ragged underside), not Solhaven's corbel balconies
    ground(scene, p, x, w, line, H, DEPTH.platform, [[x + CAP, x + w - CAP]], 'platform');
    const uy = line + TOP_H - 16 * S;
    img(scene, `${p}.platform_under_left`, x - 12 * S, uy, DEPTH.under); // v0.5.5: its art starts ~12 kit px in from the rounded cap; shift left to sit flush
    run(scene, `${p}.platform_under_mid`, x + 128 * S, uy, w - 256 * S, 96 * S, DEPTH.under);
    img(scene, `${p}.platform_under_right`, x + w - 192 * S, uy, DEPTH.under);
  }
}

/** v0.5.54: iron chains hang in shrines and ruins (Solhaven's stone, Pilgrim's Ascent, the shrine rooms). */
const CHAIN_AREAS = new Set(['solhaven', 'pilgrims_road', 'sunlit_ridge', 'weeping_grotto', 'windcrest_ruins', 'forest_shrine', 'canopy_sanctum', 'shrine_camp']);

/** v0.5.54: every climb is a rope (default), a hanging vine (Whisperwood kit) or an iron chain (shrines / ruins); no runged ladders.
 *  Gameplay (`kind`) is unchanged: only the drawing is chosen here. Rope pieces come from Meadow East's kit, loaded everywhere. */
export function kitClimbs(scene: WorldScene, kit: KitId): void {
  const style = CHAIN_AREAS.has(scene.areaId) ? 'chain' : kit === 'whisperwood' ? 'vine' : 'rope';
  for (const c of scene.climbs) {
    // v0.5.54: vines sit behind the Hero (10) and every mob (8); one explicit depth so they never cover a climber or a passer-by
    if (style === 'vine') {
      vineClimb((k, x, y, w, h, d, ph = x) => run(scene, k, x, y, w, h, d, ph), (k, x, y, d, ox = 0) => img(scene, k, x, y, d, ox), c, FEET, DEPTH.vine);
      continue;
    }
    const bot = c.bottom + 6;
    if (style === 'chain') {
      // v0.5.81: drawn iron links (chains.ts) instead of the grey-tinted rope, which still read as tan rope: an anchor plate and
      // ring on the lip, links down to the floor
      ensureChainTextures(scene);
      const plate = c.top - FEET - 8 * S;
      img(scene, CHAIN_TOP, c.x, plate, DEPTH.climb, 0.5);
      const from = plate + (CHAIN_TOP_H - 4) * S;
      run(scene, CHAIN_MID, c.x - (CHAIN_W / 2) * S, from, CHAIN_W * S, bot - from, DEPTH.climb);
      continue;
    }
    const top = c.top - FEET - 14; // loop sits on the lip, mostly above it
    img(scene, 'east.rope_top', c.x, top, DEPTH.climb, 0.5);
    run(scene, 'east.rope_mid', c.x - 16 * S, top + 128 * S, 32 * S, bot - 96 * S - (top + 128 * S), DEPTH.climb);
    img(scene, 'east.rope_bottom', c.x, bot - 96 * S, DEPTH.climb, 0.5);
  }
}
