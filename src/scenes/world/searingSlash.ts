/**
 * v0.5.90 (issue #251): Searing Slash (internal id `flame_cleave`, so saves keep ranks, bar slots and quest progress).
 * One target only: the nearest live enemy in front within the old Flame Cleave reach. The effect is a bold fire slash
 * painted in code (`world/searingSheet.ts`, sheet `searing_slash`) whose centre sits on that target's mid-body.
 * PR #252 fix round: the recoloured slash arc read as a thin wire above the target; replaced by the dedicated sheet.
 */
import type Phaser from 'phaser';
import { LAND_FRAME, playSheet, SHEETS } from '../../systems/fxChibi';
import * as Fx from '../../systems/CombatFx';
import { ensureSearingSheet } from './searingSheet';

export { pickSearingTarget, SEARING_REACH, type SlashTarget } from './searingTarget';

/** ms after the cast at which the slash meets its target (the full cut). */
export const SEARING_HIT_MS = (LAND_FRAME.searing_slash ?? 2) * SHEETS.searing_slash.frameMs;

/** The sheet's cut is ~62 world units long at scale 1; sized to the target's height (a 45-unit mob = 1). */
const BASE_H = 45, MIN_S = 0.7, MAX_S = 1.25;

/**
 * Play the fiery slash centred on (x, y), the target's mid-body (or just in front of the Hero with no target).
 * `bodyH` is the target's visible height in world units. Mirrored when facing left; draws in front of mobs.
 */
export function playSearingSlash(scene: Phaser.Scene, x: number, y: number, facing: number, bodyH = BASE_H): void {
  const f = facing < 0 ? -1 : 1;
  if (!ensureSearingSheet(scene)) { scene.time.delayedCall(SEARING_HIT_MS, () => Fx.fireBloom(scene, x, y)); return; }
  const scale = Math.min(MAX_S, Math.max(MIN_S, bodyH / BASE_H));
  playSheet(scene, 'searing_slash', x, y, f, { scale });
}
