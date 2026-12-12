import Phaser from 'phaser';
import { ART } from '../../view';
import { TILE } from '../../data/assumptions';
import { caveTint } from './banks';
import type { KitId } from './kit';
import type { WorldScene } from '../WorldScene';

/**
 * v0.4.2: chibi props (art-direction/chibi/env/decor, copied to public/art/decor) for Meadow West and Town.
 * Native size like the tiles. `x` is in kit px along the world (1 tile = 102.4 px), the same numbers as the
 * layout table in meadow-town/KIT.md. Anchor bottom-centre, base on the physics ground (16 kit px below the
 * walking line, so the front grass lip overlaps it). Solid props sit behind characters; props never sit on a
 * portal, an NPC's spot or a ladder.
 */
const PROPS = ['barrel', 'bush_berries', 'bush_round', 'cottage_blue', 'cottage_red', 'cottage_thatch', 'crate', 'fence', 'flowers_pink', 'flowers_white',
  'lamp_post', 'practice_post_v3', 'practice_post_v3_hit1', 'practice_post_v3_hit2', 'practice_post_v3_hit3', 'rock_large', 'rocks_small', 'bank_rock', 'clod', 'river_stones', 'shop_goods', 'shop_market', 'signpost', 'tree_blossom', 'tree_round', 'tree_tall', 'well'];

type Prop = [name: string, x: number];

const LAYOUT: Partial<Record<KitId, Prop[]>> = {
  // Layout table of meadow-town/KIT.md (4800 px street). Pell, Mara, Calden, Ila and Tamsin stand at its x values.
  meadow_town: [
    ['fence', 250], ['signpost', 380], ['cottage_red', 640], ['lamp_post', 1040], ['shop_goods', 1240], ['crate', 1350], ['barrel', 1410],
    ['well', 1800], ['tree_round', 2150], ['fence', 2420], ['cottage_blue', 2700], ['shop_market', 3220], ['barrel', 3335], ['lamp_post', 3500],
    ['tree_blossom', 3720], ['cottage_thatch', 4080], ['signpost', 4520], ['fence', 4620],
  ],
  // Light field set (meadow-west proof): fence and signpost by the west portal, a tall tree, a bush and flowers
  // along the path, rocks near the east portal. West is 9421 px wide; the low ledge and its ladder are at 3891-4531.
  meadow_west: [
    ['flowers_pink', 220], ['fence', 330], ['signpost', 485], ['tree_tall', 760], ['bush_round', 880], ['flowers_white', 960],
    ['bush_berries', 1900], ['tree_tall', 2500], ['flowers_pink', 3050], ['bush_round', 3400],
    ['flowers_white', 5150], ['tree_tall', 5700], ['bush_berries', 6500], ['flowers_pink', 6900], ['fence', 7300], ['tree_tall', 7900],
    ['bush_round', 8300], ['rock_large', 8930], ['rocks_small', 9040], ['flowers_white', 8700],
  ],
};

export function preloadProps(scene: Phaser.Scene): void {
  for (const n of PROPS) scene.load.image(`decor.${n}`, `art/decor/${n}.png`);
}

/** World-unit x of a layout px value. */
export const kitX = (px: number) => px * ART;

/** v0.5.5: Dirt Banks keeps the area's decor slots and positions; each slot is now a painted prop. */
const BANKS_SLOT: Record<string, string> = { 'deco.rock': 'bank_rock', 'deco.clod': 'clod', 'deco.sign': 'signpost', 'deco.bush': 'bush_round', 'deco.tree_round': 'tree_round' };
/** A few stones along the river (West only; optional in the spec). x in tiles. */
const RIVER_STONES = [22, 47, 75, 98];

export function kitProps(scene: WorldScene, kit: KitId, physTop: number): void {
  if (kit === 'dirt_banks') {
    const tint = caveTint(scene);
    const put = (name: string, x: number, y: number, depth = 1.6) => {
      const i = scene.add.image(x * TILE, physTop - y * TILE, `decor.${name}`).setOrigin(0.5, 1).setScale(ART).setDepth(depth); // base 16 kit px under the walking line
      if (tint !== undefined) i.setTint(tint);
    };
    for (const d of scene.geo.decor) if (BANKS_SLOT[d.slot]) put(BANKS_SLOT[d.slot], d.x, d.y ?? 0);
    if (!tint) for (const x of RIVER_STONES) put('river_stones', x, -2, 10.6); // v0.5.5: in front of the water (depth 10.5), resting on the pebble lip
  }
  for (const [name, px] of LAYOUT[kit] ?? []) {
    scene.add.image(kitX(px), physTop, `decor.${name}`).setOrigin(0.5, 1).setScale(ART).setDepth(1.6);
  }
  // v0.5.4: practice post v3 (219x198 canvas, art leans right). Placed at the area's postX; wobbles on each counted hit.
  if (scene.postX !== null) scene.postImg = scene.add.image(scene.postX, physTop, 'decor.practice_post_v3').setOrigin(0.5, 1).setScale(ART).setDepth(1.6);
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
