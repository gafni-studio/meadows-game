/** v0.5.3: the one-time "Move ←→ · Jump <key> · Attack <key> · Dash <key> · E talk" hint over the Hero after New game. Gone after ~10 s or the first move. */
import Phaser from 'phaser';
import { Game } from '../../systems/GameState';
import { bindOf, keyLabel } from '../../systems/Keybinds';
import { NAME_K, ZOOM } from '../../view';
import type { WorldScene } from '../WorldScene';

const HINT_MS = 10000;
let live: { t: Phaser.GameObjects.Text; until: number; x0: number } | null = null;

export function updateHint(scene: WorldScene): void {
  if (Game.newGameHint && !live) {
    Game.newGameHint = false; // armed once; a scene restart (area change) never re-shows it
    const t = scene.add.text(scene.player.x, scene.player.y, `Move ←→ · Jump ${keyLabel(bindOf('jump'))} · Attack ${keyLabel(bindOf('attack'))} · Dash ${keyLabel(bindOf('dash'))} · E talk`, { fontFamily: 'monospace', fontSize: '12px', color: '#fff6c2', stroke: '#000', strokeThickness: 3 })
      .setOrigin(0.5, 1).setScale(NAME_K / ZOOM).setDepth(40); // v0.5.3: name-label size
    live = { t, until: Date.now() + HINT_MS, x0: scene.player.x };
  }
  if (!live) return;
  const c = scene.controls;
  const moved = Math.abs(scene.player.x - live.x0) > 3 || c.down('left') || c.down('right') || c.pressed('jump') || c.down('up');
  if (moved || Date.now() > live.until || !live.t.scene) { live.t.destroy(); live = null; return; }
  live.t.setPosition(scene.player.x, scene.player.y - Math.max(scene.player.displayHeight, 50) - 10);
}
