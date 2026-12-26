/**
 * v0.5.34: world signs with a caption (the Stag's Hollow signpost in Whisperwood Camp) and the boss respawn shrine
 * (a small altar with a countdown to the boss's return, in the Stag's Hollow). Drawn from code; no art needed.
 */
import Phaser from 'phaser';
import { TILE } from '../../data/assumptions';
import { NAME_K, ZOOM } from '../../view';
import { groundAt } from '../../world/surface';
import { DB } from '../../data/db';
import type { WorldScene } from '../WorldScene';

const txt = (scene: WorldScene, x: number, y: number, s: string, color: string) =>
  scene.add.text(x, y, s, { fontFamily: 'monospace', fontSize: '11px', color, stroke: '#000', strokeThickness: 3, align: 'center' }).setOrigin(0.5, 1).setScale(NAME_K / ZOOM).setDepth(4);

/** Captions above the area's signposts (`geo.signs`). */
export function buildSigns(scene: WorldScene, groundY: number): void {
  for (const sg of scene.geo.signs ?? []) {
    const gy = groundY - groundAt(scene.geo, sg.x) * TILE;
    scene.worldLabels.push(txt(scene, sg.x * TILE, gy - 72, sg.text, '#ffd7a0'));
  }
}

let shrine: { boss: string; label: Phaser.GameObjects.Text; glow: Phaser.GameObjects.Arc } | null = null;

/** The altar: two stones and a flame that is lit while the boss is away. */
export function buildBossShrine(scene: WorldScene, groundY: number): void {
  shrine = null;
  const bs = scene.geo.bossShrine;
  if (!bs) return;
  const x = bs.x * TILE, gy = groundY - groundAt(scene.geo, bs.x) * TILE;
  scene.add.rectangle(x, gy - 6, 30, 12, 0x6a7468).setStrokeStyle(1, 0x2a3028).setDepth(2.5);
  scene.add.rectangle(x, gy - 16, 20, 8, 0x7c867a).setStrokeStyle(1, 0x2a3028).setDepth(2.5);
  const glow = scene.add.circle(x, gy - 30, 7, 0x9fe0ff, 0.9).setDepth(2.6).setBlendMode(Phaser.BlendModes.ADD);
  scene.tweens.add({ targets: glow, scale: 1.3, alpha: 0.5, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  const name = DB.monsters[bs.boss]?.name ?? bs.boss;
  scene.worldLabels.push(txt(scene, x, gy - 46, `${name} Shrine`, '#d8f0ff'));
  const label = txt(scene, x, gy - 58, '', '#ffe9a0');
  shrine = { boss: bs.boss, label, glow };
  scene.events.once('shutdown', () => { shrine = null; });
}

export const fmtCountdown = (ms: number): string => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Per frame: "returns in 9:42" while the boss is down, "is here" while it lives. */
export function updateBossShrine(scene: WorldScene): void {
  if (!shrine) return;
  const m = scene.monsters.find((q) => q.def.id === shrine!.boss);
  const left = m && m.respawnAt > 0 ? m.respawnAt - scene.time.now : 0;
  const name = DB.monsters[shrine.boss]?.name ?? shrine.boss;
  shrine.label.setText(m && !m.alive && left > 0 ? `${name} returns in ${fmtCountdown(left)}` : `${name} is here`);
  shrine.glow.setFillStyle(left > 0 ? 0x6a7a8a : 0x9fe0ff, left > 0 ? 0.5 : 0.9);
}
