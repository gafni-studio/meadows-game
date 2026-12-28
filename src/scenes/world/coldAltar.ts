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
  if (wraithsHaunt(Game.player)) lightAltar(scene, false); // v0.5.74: lit for good, incl. reloads and saves that finished the quest
  const onRelit = () => { lightAltar(scene, true); ambush(scene); };
  Game.events.on('altar-relit', onRelit);
  scene.events.once('shutdown', () => Game.events.off('altar-relit', onRelit));
}

/** v0.5.74: the relit altar: a warm flame and halo over the prop (no lit art exists; code-drawn, rebuilt on every visit). */
function lightAltar(scene: WorldScene, animate: boolean): void {
  const altar = scene.secrets.find((s) => s.id === 'cold_altar');
  if (!altar || scene.children.getByName('cold_altar_lit')) return;
  const x = altar.x, y = altar.y - 40;
  const halo = scene.add.circle(x, y, 26, 0xffb347, 0.28).setBlendMode(1 /* ADD */).setDepth(1.7).setName('cold_altar_lit');
  const flame = scene.add.ellipse(x, y, 7, 13, 0xffd27a, 0.95).setBlendMode(1 /* ADD */).setDepth(1.71);
  const core = scene.add.ellipse(x, y + 2, 3, 7, 0xfff6d0, 1).setDepth(1.72);
  scene.tweens.add({ targets: [flame, core], scaleY: 1.25, scaleX: 0.85, yoyo: true, repeat: -1, duration: 260, ease: 'Sine.easeInOut' });
  scene.tweens.add({ targets: halo, scale: 1.15, yoyo: true, repeat: -1, duration: 900, ease: 'Sine.easeInOut' });
  if (animate) for (const o of [halo, flame, core]) { const a = o.alpha; o.setAlpha(0); scene.tweens.add({ targets: o, alpha: a, duration: 500 }); }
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
