/**
 * v0.5.90 (issue #251): Searing Slash (internal id `flame_cleave`, so saves keep ranks, bar slots and quest progress).
 * One target only: the nearest live enemy in front within the old Flame Cleave reach. The effect is the painted slash
 * arc turned to fire (`searing_slash` in systems/fxChibi.ts), tilted into a diagonal cut and laid over that target.
 */
import type Phaser from 'phaser';
import { ART } from '../../view';
import { hasSheet, LAND_FRAME, playSheet, SHEETS } from '../../systems/fxChibi';
import * as Fx from '../../systems/CombatFx';

export { pickSearingTarget, SEARING_REACH, type SlashTarget } from './searingTarget';

/** ms after the cast at which the slash meets its target (the arc's fullest frame). */
export const SEARING_HIT_MS = (LAND_FRAME.searing_slash ?? 2) * SHEETS.searing_slash.frameMs;

const TILT = 22; // degrees, clockwise when facing right: a downward diagonal cut (mirrored when facing left)
const SCALE = 0.85;
const FRONT: [number, number] = [165, -4]; // art px from the swing centre to the leading edge of the land frame

/** Play the fiery slash so its leading edge crosses (x, y), the target's body. Falls back to a fire bloom without the art. */
export function playSearingSlash(scene: Phaser.Scene, x: number, y: number, facing: number): void {
  const f = facing < 0 ? -1 : 1;
  if (!hasSheet(scene, 'searing_slash')) { scene.time.delayedCall(SEARING_HIT_MS, () => Fx.fireBloom(scene, x, y)); return; }
  const a = (TILT * Math.PI) / 180, k = ART * SCALE;
  const fx = (FRONT[0] * Math.cos(a) - FRONT[1] * Math.sin(a)) * k;
  const fy = (FRONT[0] * Math.sin(a) + FRONT[1] * Math.cos(a)) * k;
  playSheet(scene, 'searing_slash', x - f * fx, y - fy, f, { scale: SCALE, angle: TILT });
}
