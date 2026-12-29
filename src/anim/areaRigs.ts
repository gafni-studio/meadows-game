// v0.4.3: which rigs an area needs, so only those load before play. The rest arrive in the background.
import { DB } from '../data/db';
import { AREAS } from '../world/areas';
import { MOB_RIGS, NPC_RIGS } from './clipMap';

/** The Hero's rig (v0.5.76: he climbs on it too) plus every NPC and mob that can appear in the area (spawns and named foes). */
export function rigsForArea(areaId: string): string[] {
  const geo = AREAS[areaId];
  const ids = new Set<string>(['hero']);
  for (const n of geo?.npcs ?? []) if (NPC_RIGS[n.id]) ids.add(n.id);
  const mobs = [...Object.keys(DB.areas[areaId]?.spawns ?? {}), ...(geo?.namedSpawns ?? []).map((n) => n.id)];
  for (const m of mobs) if (MOB_RIGS[m]) ids.add(MOB_RIGS[m].rig);
  return [...ids];
}

/** Rig ids for one monster (the F2 spawner and clip viewer load these before they need them). */
export const rigsForMob = (monsterId: string): string[] => (MOB_RIGS[monsterId] ? [MOB_RIGS[monsterId].rig] : []);

/** Every other area's rigs, nearest area first (left-to-right order of the world), for background loading. */
export function backgroundRigs(areaId: string, order: string[]): string[][] {
  const at = Math.max(0, order.indexOf(areaId));
  return order.map((a, i) => [Math.abs(i - at), a] as const).filter(([, a]) => a !== areaId && AREAS[a])
    .sort((x, y) => x[0] - y[0]).map(([, a]) => rigsForArea(a));
}
