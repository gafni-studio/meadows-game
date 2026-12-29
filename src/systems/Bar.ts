/**
 * Equip slots (v0.2.7). Eight slots in three groups:
 * v0.5.26: seven slots: attack 0-2, buff 3-4, consumable 5-6; their keys come from `Keybinds` (defaults A S D / 1 2 / Q W).
 * (v0.2.7 had eight: attack 1-4, buff 5-6, potion Q / G.)
 * A skill only fits its own group (skills.type: active → attack, buff → buff); consumables go in potion slots.
 * Old saves had six mixed slots; migrateBar sorts them into the new groups.
 */
import { DB } from '../data/db';
import type { PlayerData } from './Player';

export type SlotGroup = 'attack' | 'buff' | 'potion';
export const BAR_SIZE = 7;
const OLD_BAR_SIZE = 8; // v0.5.26: the 4th attack slot was dropped
export const GROUP_SLOTS: Record<SlotGroup, number[]> = { attack: [0, 1, 2], buff: [3, 4], potion: [5, 6] };

export function slotGroup(i: number): SlotGroup { return i < 3 ? 'attack' : i < 5 ? 'buff' : 'potion'; }

/** Which group an id belongs in: a skill by its type, a consumable as a potion, otherwise null. */
export function idGroup(id: string | null | undefined): SlotGroup | null {
  if (!id) return null;
  const s = DB.skills[id];
  if (s) return s.type === 'passive' ? null : s.type === 'buff' ? 'buff' : 'attack'; // v0.5.84: path passives never sit on the bar
  if (DB.items[id]?.item_type === 'consumable') return 'potion';
  return null;
}

export function defaultBar(): (string | null)[] { return new Array(BAR_SIZE).fill(null); } // v0.5.45: consumable quick-slots start empty

export function isHotbarItem(id: string | null | undefined): boolean {
  return !!id && !!DB.items[id] && DB.items[id].item_type === 'consumable';
}
export function isHotbarSkill(id: string | null | undefined): boolean {
  return !!id && !!DB.skills[id] && DB.skills[id].type !== 'passive';
}

/** Put an id in the first empty slot of its group. Returns the slot, or -1 if the group is full / it is already bound. */
export function autoBind(bar: (string | null)[], id: string): number {
  if (bar.includes(id)) return bar.indexOf(id);
  const g = idGroup(id);
  if (!g) return -1;
  for (const i of GROUP_SLOTS[g]) if (!bar[i]) { bar[i] = id; return i; }
  return -1;
}

/** Sort an old six-slot bar (skills and potions mixed) into the grouped layout. */
export function migrateBar(p: PlayerData): void {
  let old = p.skillBar;
  // v0.5.26: the eight-slot bar loses its 4th attack slot; that skill becomes unslotted (still known, rebind it in K)
  if (old && old.length === OLD_BAR_SIZE) old = p.skillBar = [...old.slice(0, 3), ...old.slice(4)];
  if (old && old.length === BAR_SIZE) {
    // v0.2.9: sort anything sitting in the wrong kind of slot (attacks in attacks, buffs in buffs, potions in potions)
    const wrong: string[] = [];
    old.forEach((id, i) => { if (id && idGroup(id) !== slotGroup(i)) { wrong.push(id); old[i] = null; } });
    for (const id of wrong) autoBind(old, id);
    return;
  }
  const next: (string | null)[] = new Array(BAR_SIZE).fill(null);
  for (const id of old ?? []) if (id) autoBind(next, id);
  p.skillBar = next;
}

export function barOf(p: PlayerData): (string | null)[] {
  migrateBar(p);
  return p.skillBar;
}

/** Bind an id to a slot of the right group. Returns an error message, or null on success. */
export function assignBar(p: PlayerData, slot: number, id: string | null): string | null {
  const bar = barOf(p);
  if (slot < 0 || slot >= BAR_SIZE) return 'No such slot';
  if (id) {
    const g = idGroup(id);
    if (g !== slotGroup(slot)) {
      return g === 'attack' ? 'Attacks go in the attack slots' : g === 'buff' ? 'Buffs go in the buff slots' : g === 'potion' ? 'Potions go in the consumable slots' : 'Cannot be bound';
    }
    const i = bar.indexOf(id);
    if (i >= 0) bar[i] = bar[slot]; // swap if already bound
  }
  bar[slot] = id;
  return null;
}
