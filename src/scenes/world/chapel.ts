import type Phaser from 'phaser';
import { ART } from '../../view';
import { TILE } from '../../data/assumptions';
import { GROUND_SINK, propShadow } from './kitProps';
import type { WorldScene } from '../WorldScene';

/**
 * v0.5.78: the Alder Chapel (area id `shrine_camp`) replaces the camp tent and campfire. Numbers are copied from
 * public/art/chapel/layout.json (tests/v0577.test.ts keeps them in step). x is in tiles; sprites are bottom-centre,
 * painted at 1x ART, based on the standard decor line (walking line + GROUND_SINK). `yOff` is in art px (+ = down).
 */
export const CHAPEL_AREA = 'shrine_camp';
const DIR = 'art/chapel/';

export interface ChapelPiece { id: string; file: string; x: number; depth: number; flipX?: boolean; shadow?: boolean; yOff?: number }
export const CHAPEL_PIECES: ChapelPiece[] = [
  { id: 'lantern', file: 'alder_lantern_post', x: 7.1, depth: 1.6, flipX: true }, // mirrored: the lantern faces the chapel
  { id: 'votive', file: 'alder_votive_shelf', x: 8.75, depth: 1.65 },
  { id: 'chapel', file: 'alder_chapel', x: 12.2, depth: 1.6, shadow: true },
  { id: 'offering', file: 'alder_offering_table', x: 15.85, depth: 1.65, shadow: true },
  { id: 'path', file: 'alder_flagstones', x: 11.7, depth: 1.7, yOff: -11 }, // just in front of the chapel, raised 3.44 world units
];

/** Flicker / sway strips laid over their (unmirrored) parent. x, y = a frame's top-left from the parent's top-left, art px. */
export interface ChapelOverlay { parent: string; file: string; x: number; y: number; frameWidth: number; frameHeight: number; durationsMs: number[] }
export const CHAPEL_OVERLAYS: ChapelOverlay[] = [
  { parent: 'chapel', file: 'alder_chapel_candles_strip', x: 156, y: 288, frameWidth: 184, frameHeight: 80, durationsMs: [150, 130, 170, 140] },
  { parent: 'votive', file: 'alder_votive_shelf_candles_strip', x: 0, y: 0, frameWidth: 111, frameHeight: 44, durationsMs: [150, 130, 170, 140] },
  { parent: 'chapel', file: 'alder_chapel_bell_strip', x: 212, y: 105, frameWidth: 46, frameHeight: 55, durationsMs: [700, 900, 700, 900] },
];

/** Only the chapel area loads its art (about 0.8 MB). */
export function preloadChapel(scene: Phaser.Scene, areaId: string): void {
  if (areaId !== CHAPEL_AREA) return;
  for (const p of CHAPEL_PIECES) scene.load.image(`chapel.${p.file}`, `${DIR}${p.file}.png`);
  for (const o of CHAPEL_OVERLAYS) scene.load.spritesheet(`chapel.${o.file}`, `${DIR}${o.file}.png`, { frameWidth: o.frameWidth, frameHeight: o.frameHeight });
}

/** Place the chapel and its props on the ground line (`physTop` = the walking line), then start the candle and bell loops. */
export function placeChapel(scene: WorldScene, physTop: number): void {
  if (scene.areaId !== CHAPEL_AREA) return;
  const base = physTop + GROUND_SINK;
  const placed: Record<string, Phaser.GameObjects.Image> = {};
  for (const p of CHAPEL_PIECES) {
    const key = `chapel.${p.file}`;
    if (!scene.textures.exists(key)) continue; // a failed load leaves the clearing bare rather than drawing a missing-texture box
    const img = scene.add.image(p.x * TILE, base + (p.yOff ?? 0) * ART, key).setOrigin(0.5, 1).setScale(ART).setFlipX(!!p.flipX).setDepth(p.depth);
    if (p.shadow) propShadow(scene, img.x, img.y - 3, img.displayWidth * 0.62, Math.max(4, img.displayHeight * 0.045), Math.min(p.depth - 0.05, 1.55)); // v0.5.95: baked
    placed[p.id] = img;
  }
  for (const o of CHAPEL_OVERLAYS) {
    const parent = placed[o.parent], key = `chapel.${o.file}`;
    if (!parent || !scene.textures.exists(key)) continue;
    const left = parent.x - parent.displayWidth / 2, top = parent.y - parent.displayHeight;
    const spr = scene.add.sprite(left + o.x * ART, top + o.y * ART, key, 0).setOrigin(0, 0).setScale(ART).setDepth(parent.depth + 0.001);
    const anim = `chapel.${o.file}`;
    if (!scene.anims.exists(anim)) scene.anims.create({ key: anim, repeat: -1, frames: o.durationsMs.map((duration, frame) => ({ key, frame, duration })) });
    spr.play(anim);
  }
}
