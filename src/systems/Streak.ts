/**
 * v0.5.10: kill streak. Kills chained within `windowMs` of each other build a streak; from `start` kills on it grants a small
 * bonus XP% (capped). The badge fades `fadeMs` after the last kill. Pure state + maths so tests need no scene.
 */
export const STREAK = { windowMs: 4000, start: 3, pctPerKill: 2, capPct: 10, fadeMs: 4000 };

let count = 0;
let lastAt = 0;

/** Register a kill at `now` (ms); returns the streak length including it. */
export function registerKill(now: number): number {
  count = now - lastAt > STREAK.windowMs ? 1 : count + 1;
  lastAt = now;
  return count;
}

/** Bonus XP% for a streak of `n` kills: 0 below `start`, then +pctPerKill per kill from the 3rd, capped. */
export function bonusPct(n: number): number {
  return n < STREAK.start ? 0 : Math.min(STREAK.capPct, (n - STREAK.start + 1) * STREAK.pctPerKill);
}

export function resetStreak(): void { count = 0; lastAt = 0; }
