/**
 * v0.5.34: code-drawn effects for the Spirit skills (Soul Drain, Soul Crush, Spirit Flow). No painted sheets yet:
 * a violet arc with motes pulled toward the Hero, a ring-and-slam burst, and a rising blue swirl.
 */
import Phaser from 'phaser';

type Kind = 'drain' | 'crush' | 'flow';

export function spiritBurst(scene: Phaser.Scene, x: number, y: number, kind: Kind, facing = 1, reach = 90): void {
  const add = Phaser.BlendModes.ADD;
  if (kind === 'drain') {
    const arc = scene.add.graphics().setDepth(12).setBlendMode(add);
    arc.lineStyle(5, 0xb48aff, 0.9).beginPath().arc(x - facing * 20, y, reach * 0.7, facing > 0 ? -0.9 : Math.PI - 0.9 + 0.9, facing > 0 ? 0.9 : Math.PI + 0.9, false).strokePath();
    scene.tweens.add({ targets: arc, alpha: 0, scaleX: 1.12, duration: 240, onComplete: () => arc.destroy() });
    for (let i = 0; i < 7; i++) { // motes drawn back toward the Hero
      const m = scene.add.circle(x + facing * (20 + Math.random() * reach * 0.6), y + (Math.random() - 0.5) * 36, 2.2, 0xd6c0ff, 0.9).setDepth(12).setBlendMode(add);
      scene.tweens.add({ targets: m, x: x - facing * 28, y: y + 4, alpha: 0, duration: 320 + Math.random() * 160, delay: 90, onComplete: () => m.destroy() });
    }
  } else if (kind === 'crush') {
    const ring = scene.add.circle(x, y + 14, 10, 0x9a6aff, 0).setStrokeStyle(4, 0xc8a8ff, 0.95).setDepth(12).setBlendMode(add);
    scene.tweens.add({ targets: ring, scale: Math.max(2, reach / 10), alpha: 0, duration: 340, ease: 'Quad.easeOut', onComplete: () => ring.destroy() });
    const slam = scene.add.rectangle(x, y - 40, 10, 70, 0xe6d8ff, 0.9).setDepth(12).setBlendMode(add);
    scene.tweens.add({ targets: slam, y: y + 12, scaleX: 3, alpha: 0, duration: 160, ease: 'Quad.easeIn', onComplete: () => slam.destroy() });
    scene.cameras.main.shake(120, 0.0016);
  } else {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const m = scene.add.circle(x + Math.cos(a) * 16, y + 20 + Math.sin(a) * 6, 2, 0x8ad0ff, 0.9).setDepth(12).setBlendMode(add);
      scene.tweens.add({ targets: m, y: y - 30, x: x + Math.cos(a + 1.2) * 12, alpha: 0, duration: 600 + i * 30, ease: 'Sine.easeOut', onComplete: () => m.destroy() });
    }
  }
}
