import { Game } from '../../systems/GameState';
import { SCREEN_H, ZOOM } from '../../view';
import type { WorldScene } from '../WorldScene';

/**
 * #211: the bottom dialogue box covered the lower body of NPCs on the base ground (Kestrel and Torin in Solhaven).
 * While a conversation is open the view eases up just far enough that the speaker's feet clear the box's top edge;
 * it settles back when the talk ends. The camera may then look below the world's bottom, so the kit's base ground
 * fill is drawn FILL_BELOW units deeper (kit.ts) and never shows sky.
 */
export const MAX_LIFT = 120; // world units
export const FILL_BELOW = MAX_LIFT + 8;
const FOLLOW_Y = 60; // WorldScene's startFollow offset
const MARGIN = 10; // screen px between the feet and the box
const SPEED = 0.25; // world units per ms

const lifts = new WeakMap<WorldScene, number>();

/** feetAtRest: where an NPC's feet sit on screen when the camera rests on the base ground (NPCs stand at groundY + 4). */
function wanted(feetAtRest: number): number {
  if (!Game.talking) return 0;
  const el = document.getElementById('p-dialog');
  if (!el || !el.offsetHeight) return 0;
  const top = el.offsetParent?.id === 'ui' ? el.offsetTop : SCREEN_H - 34 - el.offsetHeight; // stage px (#ui is 1920x1080, scaled as a whole)
  return Math.max(0, Math.min(MAX_LIFT, (feetAtRest + MARGIN - top) / ZOOM));
}

export function updateTalkFrame(scene: WorldScene, delta: number): void {
  const cur = lifts.get(scene) ?? 0;
  const b = scene.physics.world.bounds;
  const target = wanted(SCREEN_H - (b.height - scene.groundY - 4) * ZOOM);
  if (Math.abs(target - cur) < 0.05) return;
  const step = SPEED * delta;
  const lift = target > cur ? Math.min(target, cur + step) : Math.max(target, cur - step);
  lifts.set(scene, lift);
  const cam = scene.cameras.main;
  cam.setBounds(0, 0, b.width, b.height + lift);
  cam.followOffset.y = FOLLOW_Y - lift;
}
