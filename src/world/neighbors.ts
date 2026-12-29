import { DB } from '../data/db';
import { AREAS, AREA_ALIAS } from './areas';

/** v0.5.86: pure: the areas an area's portals and hidden entrances lead to (what `scenes/world/warmup.ts` prepares in the background). */
export function portalNeighbors(id: string): string[] {
  const to = [...Object.values(DB.areas[id]?.links ?? {}), ...(AREAS[id]?.secrets ?? []).map((s) => s.to ?? '')];
  return [...new Set(to.map((a) => AREA_ALIAS[a] ?? a))].filter((a) => a && a !== id && !!AREAS[a]);
}
