import { TILE } from '../../data/assumptions';

/**
 * v0.5.38: the Amber Shrine Moth's flight loop. It hovers low over its surface and every `periodMs` lifts up to `tiles`
 * tiles and settles back, so a melee Hero can always reach it. Pure: the lift above the lowest point, in world units.
 */
export interface Dip { tiles: number; periodMs: number }

export function dipLift(dip: Dip, nowMs: number, phase = 0): number {
  const t = (nowMs / dip.periodMs) * Math.PI * 2 + phase;
  return (0.5 - 0.5 * Math.cos(t)) * dip.tiles * TILE; // 0 at the low point, `tiles` at the top
}
