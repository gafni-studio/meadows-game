/**
 * v0.5.38: code-drawn Crescent Cleave: a gold fan of rays out of the Hero's blade with a flash at the tip and a few warm motes.
 * No painted sheet yet (the spec has no art for it); the damage and knockback are in WorldScene.resolveStrike.
 */
import Phaser from 'phaser';

export function sunburstFx(scene: Phaser.Scene, x: number, y: number, facing: number, reach = 100): void {
  const add = Phaser.BlendModes.ADD;
  const fan = scene.add.graphics().setDepth(12).setBlendMode(add);
  for (let i = -2; i <= 2; i++) {
    const a = (facing > 0 ? 0 : Math.PI) + i * 0.26 * facing;
    fan.lineStyle(i === 0 ? 5 : 3, i === 0 ? 0xfff0b0 : 0xffc860, 0.9).beginPath()
      .moveTo(x + Math.cos(a) * 18, y + Math.sin(a) * 18).lineTo(x + Math.cos(a) * reach, y + Math.sin(a) * reach * 0.8).strokePath();
  }
  scene.tweens.add({ targets: fan, alpha: 0, scaleX: 1.06, duration: 260, ease: 'Quad.easeOut', onComplete: () => fan.destroy() });
  const flash = scene.add.circle(x + facing * reach * 0.8, y, 8, 0xffe8a0, 0.9).setDepth(12).setBlendMode(add);
  scene.tweens.add({ targets: flash, scale: 3, alpha: 0, duration: 240, onComplete: () => flash.destroy() });
  for (let i = 0; i < 8; i++) {
    const m = scene.add.circle(x + facing * (24 + Math.random() * reach * 0.7), y + (Math.random() - 0.5) * 40, 1.8, 0xffd870, 0.9).setDepth(12).setBlendMode(add);
    scene.tweens.add({ targets: m, y: m.y - 16 - Math.random() * 12, alpha: 0, duration: 380 + Math.random() * 200, onComplete: () => m.destroy() });
  }
}
