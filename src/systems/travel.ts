import type * as P from './Player';
import { AREAS } from '../world/areas';
import { DB } from '../data/db';
import { gateOpen } from './solhaven';

/**
 * v0.5.29 fast travel: free, between Sunfield and the two camps, once the camp has been visited on foot.
 * Offered by the Travel button in Mara's and Bramble's shops and by the Shrine Keeper.
 */
export const TRAVEL_STOPS = ['meadow_town', 'whisperwood_camp', 'shrine_camp', 'solhaven']; // v0.5.37: + Solhaven (Lv 10+)

/** Remember a stop the Hero has stood in (Sunfield is always known). */
export function markVisited(p: P.PlayerData, area: string): void {
  if (!TRAVEL_STOPS.includes(area) || area === 'meadow_town') return;
  p.questFlags ??= {};
  p.questFlags[`visited_${area}`] = true;
}
export const visited = (p: P.PlayerData, area: string): boolean => area === 'meadow_town' || !!p.questFlags?.[`visited_${area}`];

/** Stops the Hero can travel to from `here`. */
export function destinations(p: P.PlayerData, here: string): { id: string; name: string; x: number }[] {
  return TRAVEL_STOPS.filter((a) => a !== here && AREAS[a] && visited(p, a)).map((a) => ({ id: a, name: DB.areas[a]?.name ?? a, x: AREAS[a].spawnX }));
}

/** v0.5.33: the nearest town / camp by walking distance over the area links (BFS). Town when nothing is found. Used by death and the Town Scroll. */
export function nearestStop(from: string, level = 1): string {
  if (TRAVEL_STOPS.includes(from)) return from;
  const hop = AREAS[from]?.secrets?.find((s) => s.to); // v0.5.36: a hidden zone has no links: it counts as the area it opens from
  if (hop && !Object.keys(DB.areas[from]?.links ?? {}).length) return nearestStop(hop.to!, level);
  const seen = new Set([from]);
  let wave = [from];
  while (wave.length) {
    const next: string[] = [];
    for (const a of wave) for (const t of Object.values(DB.areas[a]?.links ?? {})) {
      if (!t || seen.has(t) || !AREAS[t]) continue;
      if (TRAVEL_STOPS.includes(t) && (t !== 'solhaven' || gateOpen(level))) return t; // v0.5.37: a Lv 1-9 Hero never respawns (or scrolls) behind Solhaven's gate
      seen.add(t); next.push(t);
    }
    wave = next;
  }
  return 'meadow_town';
}
