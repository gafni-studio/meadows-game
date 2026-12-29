import { deferBackdrop } from './backdrops';
import Phaser from 'phaser';
import { TILE } from '../../data/assumptions';
import { ART } from '../../view';
import type { WorldScene } from '../WorldScene';

/**
 * v0.5.6: Whisperwood on the painted kit (art-direction/chibi/env/whisperwood/KIT.md): bog and vines live here;
 * kit.ts calls in. Moss ground, branches and the backdrop use the common kit code under the `wood` prefix.
 * Visuals only. Positions are world units, S world units per kit px.
 */
const S = ART;
const TILES = ['ground_top', 'ground_top_256', 'ground_fill', 'ground_fill_256', 'ground_cap_left', 'ground_cap_right', 'ground_fill_cap_left', 'ground_fill_cap_right',
  'grass_front', 'vine_top', 'vine_mid', 'vine_bottom', 'bog_bed', 'bog_bed_cap_left', 'bog_bed_cap_right', 'bog_front', 'bog_front_cap_left', 'bog_front_cap_right'];

export function preloadWood(scene: Phaser.Scene): void {
  for (const n of TILES) scene.load.image(`wood.${n}`, `art/wood/${n}.png`);
  // v0.5.36: the thick mossy bough pieces (caps 64 x 117, mid 256 tiles seamlessly) load under the platform_* keys kit.ts draws ledges with.
  for (const n of ['left', 'mid', 'right']) scene.load.image(`wood.platform_${n}`, `art/wood/branch_bough_${n}_v2.png`);
  deferBackdrop('wood.sky', 'art/wood/sky.jpg'); // v0.5.45: loaded per area
  deferBackdrop('wood.far', 'art/wood/far-trees-v2.png');
  deferBackdrop('wood.near', 'art/wood/near-trees-v2.png');
}

export const bogSpans = (scene: WorldScene): [number, number][] =>
  (scene.geo.water ?? []).filter((w) => w.kind === 'bog').map((w): [number, number] => [w.x * TILE, (w.x + w.w) * TILE]);

/** v0.5.63: per-span surface lift (kit px above the walking line); a lower value wades the Hero ankle-deep. */
export const bogLifts = (scene: WorldScene): number[] =>
  (scene.geo.water ?? []).filter((w) => w.kind === 'bog').map((w) => w.lift ?? 28);

type Run = (key: string, x: number, y: number, w: number, h: number, depth: number, phaseX?: number) => Phaser.GameObjects.TileSprite;
type Img = (key: string, x: number, y: number, depth: number) => Phaser.GameObjects.Image;

/** Wet soil in place of ground_top over the bog; x phase is ground_fill's (world x), so it runs on into the fill. */
export function bogBed(run: Run, img: Img, spans: [number, number][], line: number, depth: number): void {
  for (const [a, b] of spans) {
    img('wood.bog_bed_cap_left', a, line, depth);
    run('wood.bog_bed', a + 128 * S, line, b - a - 256 * S, 96 * S, depth, 0);
    img('wood.bog_bed_cap_right', b - 128 * S, line, depth);
  }
}

/** Murky water in front of characters, top 28 kit px above the walking line. No moss tips over it. */
export function bogFront(run: Run, img: Img, spans: [number, number][], line: number, depth: number, lifts: number[] = []): void {
  spans.forEach(([a, b], i) => {
    const y = line - (lifts[i] ?? 28) * S;
    // v0.5.102: the end caps also ramp in alpha, so the water's surface line fades in over the bank instead of starting hard
    img('wood.bog_front_cap_left', a, y, depth).setAlpha(0, 1, 0, 1);
    run('wood.bog_front', a + 96 * S, y, b - a - 192 * S, 80 * S, depth, 0);
    img('wood.bog_front_cap_right', b - 96 * S, y, depth).setAlpha(1, 0, 1, 0);
  });
}

/** Vine: knot 20 kit px above the upper walking line, tiled middle, foot ~19 px under the lower line. */
export function vineClimb(run: Run, img: (key: string, x: number, y: number, depth: number, ox?: number) => Phaser.GameObjects.Image,
  c: { x: number; top: number; bottom: number }, feet: number, depth: number): void {
  const top = c.top - feet - 20 * S;
  const footY = c.bottom - feet + 19 * S - 96 * S;
  img('wood.vine_top', c.x, top, depth, 0.5);
  run('wood.vine_mid', c.x - 32 * S, top + 128 * S, 64 * S, footY - (top + 128 * S), depth);
  img('wood.vine_bottom', c.x, footY, depth, 0.5);
}
