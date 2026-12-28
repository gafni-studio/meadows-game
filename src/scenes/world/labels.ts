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
 * v0.5.9: the pivot is placed with the *nominal* (small) size, but the quad is drawn ZOOM times larger around it (main.ts), so the
 * drawn box starts at x - displayWidth * originX and extends ZOOM * displayWidth to the right / below (it is not centred on the
 * origin). The old centred formula put tags beside their own text.
 */
export function textBox(t: Phaser.GameObjects.Text, out?: Phaser.Geom.Rectangle): Phaser.Geom.Rectangle {
  const w = t.displayWidth * ZOOM, h = t.displayHeight * ZOOM;
  return (out ?? new Phaser.Geom.Rectangle()).setTo(t.x - t.displayWidth * t.originX, t.y - t.displayHeight * t.originY, w, h);
}

// v0.5.54: scratch rects and list for declutterMobLabels (runs ~10x/s)
const pool: Phaser.Geom.Rectangle[] = [];

const GAP = 3; // world units of air between two shown labels

export function declutterMobLabels(monsters: Monster[], playerX: number, now: number): void {
  const live = monsters.filter((m) => m.alive && m.visible && !m.uiCulled && !m.asleep);
  const rank = (m: Monster) => Math.abs(m.x - playerX) - (m.hp < m.def.hp && now - m.lastHurtAt < 4000 ? 1e5 : 0);
  live.sort((a, b) => rank(a) - rank(b));
  let n = 0;
  for (const m of live) {
    const box = textBox(m.label, (pool[n] ??= new Phaser.Geom.Rectangle()));
    Phaser.Geom.Rectangle.Inflate(box, GAP / 2, GAP / 2);
    let hit = false;
    for (let i = 0; i < n; i++) if (Phaser.Geom.Rectangle.Overlaps(pool[i], box)) { hit = true; break; }
    m.label.setVisible(!hit);
    if (!hit) n++;
  }
}
