import Phaser from 'phaser';
import { TILE } from '../../data/assumptions';
import { ART } from '../../view';
import type { WorldScene } from '../WorldScene';

/**
 * v0.5.5: Dirt Banks West (riverbank) and East (cave) on the painted Dirt Banks kit
 * (art-direction/chibi/env/dirt-banks/KIT.md). Pieces unique to this kit: ledge_hop, root ladder, river.
 * Visuals only; kit.ts calls in here. Positions are world units, S world units per kit px.
 */
const S = ART;
const BANKS_TILES = ['ground_top', 'ground_top_256', 'ground_fill', 'ground_fill_256', 'ground_cap_left', 'ground_cap_right', 'ground_fill_cap_left', 'ground_fill_cap_right',
  'platform_mid', 'platform_left', 'platform_right', 'platform_under_mid', 'platform_under_left', 'platform_under_right', 'grass_front', 'ledge_hop',
  'root_top', 'root_mid', 'root_bottom', 'river_bed', 'river_bed_cap_left', 'river_bed_cap_right', 'river_front_ripple_f0', 'river_front_ripple_f1', 'river_front_ripple_f2', 'river_front_ripple_f3', 'river_lip',
  'river_front_cap_left_f0', 'river_front_cap_left_f1', 'river_front_cap_left_f2', 'river_front_cap_left_f3',
  'river_front_cap_right_f0', 'river_front_cap_right_f1', 'river_front_cap_right_f2', 'river_front_cap_right_f3'];

/** East (the cave) draws its tiles, ledges and props tinted so the sunlit clay sits in the cave light. */
export const CAVE_TINT = 0xd8b4b0;
/** v0.5.37: Solhaven's golden-twilight tints (ground tiles, sky, hills). */
export const SOL_TINT = 0xffe3b8, SOL_SKY_TINT = 0xffcf9a, SOL_HILL_TINT = 0xffc58c;
export const caveTint = (scene: WorldScene): number | undefined => (scene.geo.kit === 'dirt_banks' && scene.geo.ambient === 'cave' ? CAVE_TINT : scene.geo.kit === 'solhaven' ? SOL_TINT : undefined);

export function preloadBanks(scene: Phaser.Scene): void {
  for (const n of BANKS_TILES) scene.load.image(`banks.${n}`, `art/banks/${n}.png`);
  for (const n of ['far', 'near']) scene.load.image(`banks.${n}`, `art/banks/${n}.png`);
  scene.load.image('banks.cave', 'art/banks/cave.jpg');
}

/** River x ranges (world units): the base ground uses river_bed there and no front grass. */
export const riverSpans = (scene: WorldScene): [number, number][] =>
  (scene.geo.water ?? []).filter((w) => w.kind === 'river').map((w): [number, number] => [w.x * TILE, (w.x + w.w) * TILE]);

type Run = (key: string, x: number, y: number, w: number, h: number, depth: number, phaseX?: number) => Phaser.GameObjects.TileSprite;
type Img = (key: string, x: number, y: number, depth: number, ox?: number, oy?: number) => Phaser.GameObjects.Image;

/** river_bed (wet sand) with crossfade caps in place of ground_top; x phase is ground_fill's (world x). */
export function riverBed(run: Run, img: Img, spans: [number, number][], line: number, depth: number): void {
  for (const [a, b] of spans) {
    img('banks.river_bed_cap_left', a, line, depth);
    run('banks.river_bed', a + 128 * S, line, b - a - 256 * S, 96 * S, depth, 0);
    img('banks.river_bed_cap_right', b - 128 * S, line, depth);
  }
}

/** The water in front of characters: ripple frames f0-f3 at ~6 fps, caps, and the pebble lip at its foot. */
export function riverFront(scene: WorldScene, run: Run, img: Img, spans: [number, number][], line: number, depth: number): void {
  const waves: Phaser.GameObjects.TileSprite[] = [];
  const capsL: Phaser.GameObjects.Image[] = [], capsR: Phaser.GameObjects.Image[] = [];
  const top = line - 20 * S; // v0.5.21: water sits 8 kit px lower
  for (const [a, b] of spans) {
    capsL.push(img('banks.river_front_cap_left_f0', a, top, depth));
    // v0.5.21: middle run starts at phase a + 96 S and its width snaps to a multiple of the 512 S tile, so the
    // animated caps join with no step; the right cap sits flush at the run's right edge.
    const w = Math.max(512 * S, Math.round((b - a - 192 * S) / (512 * S)) * 512 * S);
    waves.push(run('banks.river_front_ripple_f0', a + 96 * S, top, w, 80 * S, depth, a + 96 * S));
    capsR.push(img('banks.river_front_cap_right_f0', a + 96 * S + w, top, depth));
    run('banks.river_lip', a + 64 * S, line + 24 * S, b - a - 128 * S, 36 * S, depth, 0);
  }
  // v0.5.7: river_front_ripple_f0..f3 move the far surface line itself (up to ~10 kit px), so the old sideways drift
  // is gone: it would slide the tile phase away from the end caps and show a step at the joins. 12 ticks/s, frame every 2nd.
  let tick = 0;
  scene.time.addEvent({ delay: 1000 / 12, loop: true, callback: () => {
    tick++;
    const key = `banks.river_front_ripple_f${(tick >> 1) % 4}`;
    if (tick % 2 !== 0) return;
    const f = (tick >> 1) % 4;
    for (const w of waves) w.setTexture(key);
    for (const c of capsL) c.setTexture(`banks.river_front_cap_left_f${f}`);
    for (const c of capsR) c.setTexture(`banks.river_front_cap_right_f${f}`);
  } });
}

/** Root ladder: knot over the lip (top 26 px above the upper walking line), tiled middle, foot ~19 px under the lower line. */
export function rootClimb(run: Run, img: Img, c: { x: number; top: number; bottom: number }, feet: number, depth: number): void {
  const top = c.top - feet - 26 * S;
  const footY = c.bottom - feet + 19 * S - 112 * S;
  img('banks.root_top', c.x, top, depth, 0.5);
  run('banks.root_mid', c.x - 32 * S, top + 128 * S, 64 * S, footY - (top + 128 * S), depth);
  img('banks.root_bottom', c.x, footY, depth, 0.5);
}
