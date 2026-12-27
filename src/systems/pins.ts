/**
 * v0.5.41: which active quests the HUD tracker shows. At most MAX_PINS, so Solhaven never grows a wall of text.
 * `pins` is the ordered list; `pinSeen` lists the active quests the tracker already considered. Only a quest not yet seen
 * (newly accepted) is auto-pinned, and only while there is room, so a slot the player frees stays open for the quest they pick.
 * Old saves have neither field: the first MAX_PINS active quests are pinned the first time the tracker draws.
 */
import type { PlayerData } from './Player';

export const MAX_PINS = 3;

/** Bring the pins in line with the active quests: drop finished ones, auto-pin newly accepted ones while there is room. Returns true if anything changed. */
export function syncPins(p: PlayerData, active: string[]): boolean {
  const before = JSON.stringify([p.pins, p.pinSeen]);
  const live = new Set(active);
  const pins = (p.pins ?? []).filter((l) => live.has(l)).slice(0, MAX_PINS);
  const seen = new Set((p.pinSeen ?? []).filter((l) => live.has(l)));
  for (const l of active) {
    if (seen.has(l)) continue;
    seen.add(l);
    if (pins.length < MAX_PINS && !pins.includes(l)) pins.push(l);
  }
  p.pins = pins;
  p.pinSeen = [...seen];
  return JSON.stringify([p.pins, p.pinSeen]) !== before;
}

export const isPinned = (p: PlayerData, line: string): boolean => !!p.pins?.includes(line);

/** Pin or unpin an active quest. Returns 'full' when the tracker already holds MAX_PINS (unpin one first). */
export function togglePin(p: PlayerData, line: string): 'pinned' | 'unpinned' | 'full' {
  const pins = p.pins ?? [];
  if (pins.includes(line)) {
    p.pins = pins.filter((l) => l !== line);
    return 'unpinned';
  }
  if (pins.length >= MAX_PINS) return 'full';
  p.pins = [...pins, line];
  return 'pinned';
}
