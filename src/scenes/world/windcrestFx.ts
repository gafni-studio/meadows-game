import type Phaser from 'phaser';

/** v0.5.104: Windcrest's painted effect strips (public/art/windcrest; horizontal, bottom-centre, about 10 fps loops). */
export const STRIPS: Record<string, { w: number; h: number; n: number }> = {
  beacon_fire_strip: { w: 180, h: 260, n: 8 }, beacon_ember_strip: { w: 70, h: 80, n: 6 }, ground_wave_strip: { w: 200, h: 110, n: 6 },
};

/** A strip's looping animation (texture `wc.<name>`, created once per game). */
export function stripAnim(scene: Phaser.Scene, name: string): string {
  const key = `wc.${name}`;
  if (!scene.anims.exists(key)) scene.anims.create({ key, frames: scene.anims.generateFrameNumbers(key, { start: 0, end: STRIPS[name].n - 1 }), frameRate: 10, repeat: -1 });
  return key;
}
