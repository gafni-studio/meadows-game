/**
 * v0.5.2: crowded mob names. When mobs bunch up their `Lv1 Field Mouse` labels used to stack into one unreadable strip.
 * Each frame the labels are visited nearest-to-the-Hero first (a hurt mob counts as nearest, so a targeted foe always
 * reads); a label is shown only if it does not overlap one already shown. Four or five mice together show the nearest
 * one or two names and the rest appear as the pack spreads or the Hero closes in.
 */
import type Phaser from 'phaser';
import type { Monster } from '../../entities/Monster';

const GAP = 3; // world units of air between two shown labels

export function declutterMobLabels(monsters: Monster[], playerX: number, now: number): void {
  const live = monsters.filter((m) => m.alive && m.visible);
  const rank = (m: Monster) => Math.abs(m.x - playerX) - (m.hp < m.def.hp && now - m.lastHurtAt < 4000 ? 1e5 : 0);
  live.sort((a, b) => rank(a) - rank(b));
  const shown: Phaser.GameObjects.Text[] = [];
  for (const m of live) {
    const l = m.label;
    const hit = shown.some((o) => Math.abs(o.x - l.x) < (o.displayWidth + l.displayWidth) / 2 + GAP && Math.abs(o.y - l.y) < Math.max(o.displayHeight, l.displayHeight) + GAP);
    l.setVisible(!hit);
    if (!hit) shown.push(l);
  }
}
