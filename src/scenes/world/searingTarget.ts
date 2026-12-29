/** v0.5.90 (issue #251): Searing Slash's target rule, Phaser-free so the tests can import it. */

/** The old wide-swing reach (110 + the mob's half width, 70 up or down, a little behind the Hero still counts). */
export const SEARING_REACH = 110;
const BEHIND = 20, DY = 70;

export interface SlashTarget { alive: boolean; x: number; y: number; halfW: number }

/** The one enemy Searing Slash hits, or null. Nearest by distance among those in front and in reach. */
export function pickSearingTarget<T extends SlashTarget>(mobs: Iterable<T>, ox: number, oy: number, facing: number, reach = SEARING_REACH): T | null {
  let best: T | null = null, bestD = Infinity;
  for (const m of mobs) {
    if (!m.alive) continue;
    const dx = m.x - ox, dy = Math.abs(m.y - oy);
    if (!(dx * facing > -BEHIND && Math.abs(dx) <= reach + m.halfW && dy < DY)) continue;
    const d = Math.hypot(dx, dy);
    if (d < bestD) { best = m; bestD = d; }
  }
  return best;
}
