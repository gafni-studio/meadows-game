/**
 * v0.5.41: which active quests the HUD tracker shows. At most MAX_PINS, so Solhaven never grows a wall of text.
 * `pins` is the ordered list; `unpinned` remembers quests the player took off on purpose, so auto-pin leaves them alone.
 * Old saves have neither field: the first MAX_PINS active quests are pinned the first time the tracker draws.
 */
import type { PlayerData } from './Player';

export const MAX_PINS = 3;

/** Bring the pins in line with the active quests: drop finished ones, auto-pin new ones while there is room. Returns true if anything changed. */
export function syncPins(p: PlayerData, active: string[]): boolean {
  const before = JSON.stringify([p.pins, p.unpinned]);
  const live = new Set(active);
  const pins = (p.pins ?? []).filter((l) => live.has(l)).slice(0, MAX_PINS);
  const unpinned = (p.unpinned ?? []).filter((l) => live.has(l));
  for (const l of active) {
    if (pins.length >= MAX_PINS) break;
    if (!pins.includes(l) && !unpinned.includes(l)) pins.push(l);
  }
  p.pins = pins;
  p.unpinned = unpinned;
  return JSON.stringify([p.pins, p.unpinned]) !== before;
}

export const isPinned = (p: PlayerData, line: string): boolean => !!p.pins?.includes(line);

/** Pin or unpin an active quest. Returns 'full' when the tracker already holds MAX_PINS (unpin one first). */
export function togglePin(p: PlayerData, line: string): 'pinned' | 'unpinned' | 'full' {
  const pins = p.pins ?? [];
  if (pins.includes(line)) {
    p.pins = pins.filter((l) => l !== line);
    p.unpinned = [...new Set([...(p.unpinned ?? []), line])];
    return 'unpinned';
  }
  if (pins.length >= MAX_PINS) return 'full';
  p.pins = [...pins, line];
  p.unpinned = (p.unpinned ?? []).filter((l) => l !== line);
  return 'pinned';
}
