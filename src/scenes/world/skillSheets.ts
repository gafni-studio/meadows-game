/**
 * v0.5.2: the painted skill effects (public/art/fx-chibi/SKILLS_V2.md). Each sheet's pivot is the Hero's feet and the
 * art is drawn at belt height, so they play at his x and his feet y, flipped about the pivot when he faces left.
 * `HIT_MS` is when the hit lands (start of the hit frame); farther targets are hit as the effect reaches them.
 */
import type Phaser from 'phaser';
import { hasSheet, playSheet, SHEETS, type SheetId } from '../../systems/fxChibi';

// v0.5.90: Searing Slash (id flame_cleave) left this table; its single-target slash is world/searingSlash.ts
export type SkillSheet = 'power_strike' | 'earthbreaker' | 'root_lash';
const ID: Record<SkillSheet, SheetId> = { power_strike: 'power_strike_v2', earthbreaker: 'earthbreaker_v2', root_lash: 'root_lash_v2' };

/** v0.5.2: Earthbreaker's wave is drawn at EB_SCALE so it ends about at its hit range (90 + a mob's half width); it ran ~118 units. */
export const EB_SCALE = 1.0; // v0.5.33: was 0.83, more readable
const EB_REACH = 100;

/** ms into the sheet at which the hit lands (frame 3 = after two frames). */
export const hitMs = (k: SkillSheet): number => 2 * SHEETS[ID[k]].frameMs;

/** When a target `dist` px in front of the Hero is hit by the travelling part of the effect (ms into the sheet). */
export function reachMs(k: 'earthbreaker', dist: number): number {
  const f = SHEETS[ID[k]].frameMs;
  return Math.min(5 * f, 2 * f + (Math.max(0, dist) / EB_REACH) * 3 * f); // wave: frame 3 beside him, up to frame 5
}

export const hasSkillSheet = (scene: Phaser.Scene, k: SkillSheet): boolean => hasSheet(scene, ID[k]);

/** Play the sheet (after `delayMs`) with its pivot at the Hero's feet. False if the art is not loaded. */
export function playSkillSheet(scene: Phaser.Scene, k: SkillSheet, x: number, feetY: number, facing: number, delayMs = 0): boolean {
  return playSheet(scene, ID[k], x, feetY, facing < 0 ? -1 : 1, { delayMs, scale: k === 'earthbreaker' ? EB_SCALE : 1 });
}
