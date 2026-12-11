/**
 * v0.5.2: crowded mob names. When mobs bunch up their `Lv1 Field Mouse` labels used to stack into one unreadable strip.
 * Each frame the labels are visited nearest-to-the-Hero first (a hurt mob counts as nearest, so a targeted foe always
 * reads); a label is shown only if it does not overlap one already shown. Four or five mice together show the nearest
 * one or two names and the rest appear as the pack spreads or the Hero closes in.
 */
import Phaser from 'phaser';
import type { Monster } from '../../entities/Monster';
import { ZOOM } from '../../view';

/**
 * v0.5.2: the real drawn box of an in-world Text. Texts are rendered at ZOOM resolution, so Phaser's own width, displayWidth and
 * getBounds() come out ZOOM times too small; every overlap check on text must use this.
 */
export function textBox(t: Phaser.GameObjects.Text): Phaser.Geom.Rectangle {
  const w = t.displayWidth * ZOOM, h = t.displayHeight * ZOOM;
  return new Phaser.Geom.Rectangle(t.x - w * t.originX, t.y - h * t.originY, w, h);
}

const GAP = 3; // world units of air between two shown labels

export function declutterMobLabels(monsters: Monster[], playerX: number, now: number): void {
  const live = monsters.filter((m) => m.alive && m.visible);
  const rank = (m: Monster) => Math.abs(m.x - playerX) - (m.hp < m.def.hp && now - m.lastHurtAt < 4000 ? 1e5 : 0);
  live.sort((a, b) => rank(a) - rank(b));
  const shown: Phaser.Geom.Rectangle[] = [];
  for (const m of live) {
    const box = textBox(m.label);
    Phaser.Geom.Rectangle.Inflate(box, GAP / 2, GAP / 2);
    const hit = shown.some((o) => Phaser.Geom.Rectangle.Overlaps(o, box));
    m.label.setVisible(!hit);
    if (!hit) shown.push(box);
  }
}
