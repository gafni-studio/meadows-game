import Phaser from 'phaser';
import { ASSUME } from '../../data/assumptions';
import { Game } from '../../systems/GameState';
import { Puppet, hideHost, mirror } from '../../anim/Puppet';
import { HERO_CLIPS, HERO_HEIGHT, HERO_HOLD } from '../../anim/clipMap';
import { hasRig } from '../../anim/assets';
import type { WorldScene } from '../WorldScene';

/** v0.4.0: the Hero is drawn by his rig; the physics sprite stays as the invisible truth. */
export function buildHero(scene: WorldScene): void {
  if (!hasRig('hero')) return;
  hideHost(scene.player);
  scene.heroPuppet = new Puppet(scene, 'hero', HERO_HEIGHT, 10);
  scene.heroPuppet.play(HERO_CLIPS.stand);
}

export function heroAttack(scene: WorldScene): void {
  scene.heroPuppet?.play(HERO_CLIPS.attack, { restart: true, once: true });
}
export function heroHurt(scene: WorldScene): void {
  scene.heroPuppet?.play(HERO_CLIPS.hurt, { restart: true, once: true });
}

/** Per frame: pick the Hero's clip from what he is doing, then draw him and the NPCs. */
export function updatePuppets(scene: WorldScene, delta: number): void {
  const h = scene.heroPuppet;
  if (h) {
    const body = scene.player.body as Phaser.Physics.Arcade.Body;
    mirror(h, scene.player, scene.playerBaseScale);
    const busy = h.busy && (h.name === HERO_CLIPS.attack || h.name === HERO_CLIPS.hurt);
    if (Game.dead) h.play(HERO_CLIPS.hurt);
    else if (!busy) {
      const vx = Math.abs(body.velocity.x);
      if (scene.climbing) {
        // Gap: no climb clip yet. Walk while moving on the ladder, hold a stride when still.
        if (Math.abs(body.velocity.y) > 1) h.play(HERO_HOLD.climb.clip); else h.play(HERO_HOLD.climb.clip, { holdAt: 0 });
      } else if (!body.blocked.down) h.play(HERO_HOLD.air.clip, { holdAt: HERO_HOLD.air.atMs });
      else if (vx > 8 && HERO_CLIPS.move) h.play(HERO_CLIPS.move, { speed: Math.min(1.5, Math.max(0.6, vx / ASSUME.playerSpeed)) });
      else h.play(HERO_CLIPS.stand);
    }
    h.update(delta, scene.player.x, scene.player.y);
  }
  // NPCs: talk while their conversation is open (the nearest one, as for E), else idle.
  const near = Game.talking ? scene.npcs.find((n) => Math.abs(n.x - scene.player.x) < 40) : undefined;
  for (const n of scene.npcs) {
    if (!n.puppet) continue;
    const talk = near === n && n.clips.talk;
    n.puppet.play(talk ? n.clips.talk : n.clips.stand);
    n.puppet.update(delta, n.x, scene.groundY + 4);
  }
}
