/**
 * v0.5.34: world signs with a caption (the Stag's Hollow signpost in Whisperwood Camp) and the boss respawn shrine
 * (a small altar with a countdown to the boss's return, in the Stag's Hollow). Drawn from code; no art needed.
 */
import Phaser from 'phaser';
import { TILE } from '../../data/assumptions';
import { ART, NAME_K, ZOOM } from '../../view';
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

let shrine: { boss: string; label: Phaser.GameObjects.Text; glow: Phaser.GameObjects.Image } | null = null;

/** Soft round spirit light (a hard filled circle read as a flat white disc). */
const GLOW = 'fx.shrine_glow';
function glowTexture(scene: WorldScene): void {
  if (scene.textures.exists(GLOW)) return;
  const n = 64, c = scene.textures.createCanvas(GLOW, n, n);
  if (!c) return;
  const ctx = c.getContext();
  const g = ctx.createRadialGradient(n / 2, n / 2, 1, n / 2, n / 2, n / 2);
  g.addColorStop(0, 'rgba(225,248,255,1)');
  g.addColorStop(0.3, 'rgba(160,220,255,0.7)');
  g.addColorStop(1, 'rgba(120,190,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, n, n);
  c.refresh();
}

/** The altar: two stones and a flame that is lit while the boss is away. */
export function buildBossShrine(scene: WorldScene, groundY: number): void {
  shrine = null;
  const bs = scene.geo.bossShrine;
  if (!bs) return;
  const x = bs.x * TILE, gy = groundY - groundAt(scene.geo, bs.x) * TILE;
  // Painted mossy stone from the decor set (the code-drawn grey blocks read as placeholders).
  const stone = scene.add.image(x, gy, 'decor.rock_large').setOrigin(0.5, 1).setScale(ART).setDepth(2.5);
  const top = gy - stone.displayHeight;
  glowTexture(scene);
  const glow = scene.add.image(x, top - 12, GLOW).setDepth(2.6).setBlendMode(Phaser.BlendModes.ADD).setScale(0.75).setAlpha(0.95);
  scene.worldLabels.push(txt(scene, x, top - 24, (DB.monsters[bs.boss]?.name ?? bs.boss) + ' Shrine', '#d8f0ff'));
  const label = txt(scene, x, top - 36, '', '#ffe9a0');
  scene.tweens.add({ targets: glow, scale: 1.3, alpha: 0.5, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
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
  shrine.glow.setTint(left > 0 ? 0x8a9aaa : 0xffffff).setAlpha(left > 0 ? 0.35 : 0.95);
}
