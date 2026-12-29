import Phaser from 'phaser';
import { TILE } from '../../data/assumptions';
import { ART, NAME_K, ZOOM } from '../../view';
import type { WorldScene } from '../WorldScene';
import { secretGone } from './ridgeProps';

/**
 * v0.5.36: hidden landmarks (AreaGeometry.secrets): the Hollow Oak, the Ruined Arch and the Lantern Shrine.
 * No portal ring and no label: only a tiny shimmer and an "E" prompt while the Hero stands at one.
 * Up or E enters (`to`) or inspects (no `to`). The prop itself is drawn by kitProps.
 */
export interface SecretSpot { id: string; x: number; y: number; to?: string; arriveX?: number; arriveY?: number; glow: Phaser.GameObjects.Arc; quiet?: boolean }

/** How close (world units) the Hero must stand: right at the landmark. */
const NEAR_X = 40, NEAR_Y = 48;

export function buildSecrets(scene: WorldScene): void {
  scene.secrets = [];
  for (const s of scene.geo.secrets ?? []) {
    if (secretGone(s.id)) continue; // v0.5.101: a spot whose quest is over (Torin's cart)
    const y = scene.groundY - (s.y ?? 0) * TILE;
    // the shimmer sits low in the doorway / on the shrine's lamp, hidden until the Hero is near
    const glow = scene.add.circle(s.x * TILE, y - (s.prop === 'lantern_shrine' ? 46 : s.prop === 'forest_shrine_altar' ? 40 : 22), 3, 0xfff2a8, 0.9).setDepth(3).setVisible(false);
    scene.tweens.add({ targets: glow, alpha: 0.25, scale: 1.8, yoyo: true, repeat: -1, duration: 700 });
    if (s.label) { // v0.5.37: a sealed spoke arch is named over its top (the gate art is 442 kit px tall)
      scene.worldLabels.push(scene.add.text(s.x * TILE, y + 4 - 442 * ART - 4, s.label, { fontFamily: 'monospace', fontSize: '11px', color: '#ffd7a0', stroke: '#000', strokeThickness: 3 })
        .setOrigin(0.5, 1).setScale(NAME_K / ZOOM).setDepth(4));
    }
    scene.secrets.push({ id: s.id, x: s.x * TILE, y, to: s.to, arriveX: s.arriveX, arriveY: s.arriveY, glow, quiet: s.quiet });
  }
}

export function nearSecret(scene: WorldScene): SecretSpot | undefined {
  const p = scene.player;
  return scene.secrets.find((s) => Math.abs(s.x - p.x) < NEAR_X && Math.abs(s.y - p.y) < NEAR_Y);
}

/** Show the shimmer only at the spot the Hero is at. */
export function updateSecrets(scene: WorldScene): void {
  const here = nearSecret(scene);
  for (const s of scene.secrets) s.glow.setVisible(s === here && !s.quiet); // v0.5.49: a quiet secret never shimmers
}
