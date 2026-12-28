import { Game } from '../../systems/GameState';
import { isDone } from '../../systems/quests/state';
import type * as P from '../../systems/Player';
import type { WorldScene } from '../WorldScene';

/**
 * v0.5.74: The Cold Altar. The Forest Shrine has no Wraiths until the altar is relit: only Frost Moths drift there.
 * Relighting it (quest step 5) raises three ambush Wraiths around the altar with a brief purple pulse and a faint tremor,
 * and from then on the ordinary Forest Shrine Wraiths haunt the map (they spawn with the area).
 */
export const wraithsHaunt = (p: P.PlayerData): boolean => !!p.questFlags?.shrine_relit || isDone(p, 'ql_cold_shrine');

/** Should this spawn zone's mob be left out of the area right now? */
export const skipSpawn = (areaId: string, mobId: string): boolean => areaId === 'forest_shrine' && mobId === 'wraith' && !wraithsHaunt(Game.player);

const AMBUSH = 3;

export function initColdAltar(scene: WorldScene): void {
  if (scene.areaId !== 'forest_shrine') return;
  const onRelit = () => ambush(scene);
  Game.events.on('altar-relit', onRelit);
  scene.events.once('shutdown', () => Game.events.off('altar-relit', onRelit));
}

function ambush(scene: WorldScene): void {
  const altar = scene.secrets.find((s) => s.id === 'cold_altar');
  if (!altar) return;
  const cam = scene.cameras.main;
  cam.flash(260, 70, 20, 110, false); // dark purple, short
  cam.shake(380, 0.0012); // a faint tremor, not a lurch
  const ring = scene.add.circle(altar.x, altar.y - 8, 10, 0x7a3fc0, 0.5).setDepth(9).setStrokeStyle(2, 0xb48cff, 0.9);
  scene.tweens.add({ targets: ring, scale: 9, alpha: 0, duration: 700, ease: 'Sine.easeOut', onComplete: () => ring.destroy() });
  for (let i = 0; i < AMBUSH; i++) {
    scene.time.delayedCall(250 + i * 300, () => { void scene.spawnReady('wraith', altar.x + (i - 1) * 64); });
  }
}
