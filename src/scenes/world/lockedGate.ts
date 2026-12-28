import Phaser from 'phaser';
import { gateOpen } from '../../systems/solhaven';
import { Game } from '../../systems/GameState';
import type { WorldScene } from '../WorldScene';

/**
 * v0.5.53: Solhaven's gate looks locked below Lv 10: iron bars, crossbars and a padlock sealed inside the arch, and no portal ring.
 * `frame` is the painted arch; the opening is measured from it (see solhaven_gate.png: sides ~27%/73% of the width, springline ~33% from the top).
 * A slow timer lifts the bars when the Hero reaches the level while standing here.
 */
export function lockedGate(scene: WorldScene, frame: Phaser.GameObjects.Image, ring: Phaser.GameObjects.Image, label: Phaser.GameObjects.Text, openText: string): void {
  const w = frame.displayWidth, h = frame.displayHeight;
  const cx = frame.x, base = frame.y;
  const left = cx - w * 0.23, right = cx + w * 0.23, r = (right - left) / 2;
  const spring = base - h * 0.62, floor = base - h * 0.04;
  const top = (x: number) => spring - Math.sqrt(Math.max(0, r * r - (x - cx) ** 2)) + 2;
  const g = scene.add.graphics().setDepth(2.6);
  g.fillStyle(0x14110f, 0.55).fillRect(left, spring, right - left, floor - spring).fillEllipse(cx, spring, right - left, r * 2 * 0.98); // dark inside, so the bars read
  g.lineStyle(3, 0x2b2b30, 1);
  const bars = 7;
  for (let i = 0; i <= bars; i++) {
    const x = left + ((right - left) * i) / bars;
    g.lineBetween(x, top(x), x, floor);
    g.lineStyle(1, 0x8d8f99, 0.6).lineBetween(x - 1, top(x), x - 1, floor).lineStyle(3, 0x2b2b30, 1); // a thin highlight
  }
  for (const yy of [spring + (floor - spring) * 0.25, spring + (floor - spring) * 0.75]) g.lineStyle(4, 0x2b2b30, 1).lineBetween(left, yy, right, yy);
  const ly = spring + (floor - spring) * 0.5; // padlock: body + shackle
  g.lineStyle(3, 0xb89a3c, 1).strokeCircle(cx, ly - 7, 6);
  g.fillStyle(0xd7b449, 1).fillRoundedRect(cx - 8, ly - 4, 16, 13, 2);
  g.fillStyle(0x3a2d10, 1).fillCircle(cx, ly + 2, 2);
  const apply = (open: boolean) => {
    g.setVisible(!open);
    ring.setVisible(open);
    label.setText(open ? openText : 'Gate is locked');
  };
  apply(gateOpen(Game.player.level));
  scene.time.addEvent({ delay: 500, loop: true, callback: () => apply(gateOpen(Game.player.level)) });
}
