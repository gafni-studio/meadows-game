/** v0.5.42: pure rules for the inventory: tile rarity and the gear diff against what is worn in the slot. */
import { DB } from '../data/db';
import * as P from '../systems/Player';
import * as U from '../systems/Upgrade';
import { isUnique } from '../systems/Gear';
import type { GearInstance } from '../systems/Gear';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'quest';

/** Tile outline: Quest (amber) wins; Unique gear and rare materials are rare, magic gear and uncommon materials uncommon. */
export function rarityOf(itemId: string, piece?: GearInstance | null, isQuest = false): Rarity {
  if (isQuest) return 'quest';
  if (piece) return isUnique(itemId) ? 'rare' : piece.magic ? 'uncommon' : 'common';
  const r = DB.items[itemId]?.rarity;
  return r === 'rare' ? 'rare' : r === 'uncommon' ? 'uncommon' : 'common';
}

export interface Chip { key: string; label: string; value: number; diff: number }

/** Stats a piece gives (weapon damage, magic attack, defense) incl. upgrade bonus, as chips with the delta against `worn`. */
export function gearChips(piece: GearInstance, worn?: GearInstance | null): Chip[] {
  const stats = (g: GearInstance) => ({
    atk: g.weaponDamage > 0 ? Math.floor((g.weaponDamage + U.weaponBonus(g)) * g.statMultiplier) : 0,
    matk: Math.floor(((DB.gear[g.itemId]?.magic_attack ?? 0) + (DB.gear[g.itemId]?.magic_attack ? U.weaponBonus(g) : 0)) * g.statMultiplier),
    def: g.defense > 0 ? g.defense + U.defenseBonus(g) : 0,
  });
  const a = stats(piece), b = worn && worn !== piece ? stats(worn) : null;
  const rows: [string, string, number, number][] = [['atk', 'ATK', a.atk, b?.atk ?? 0], ['matk', 'MATK', a.matk, b?.matk ?? 0], ['def', 'DEF', a.def, b?.def ?? 0]];
  const out: Chip[] = rows.filter(([, , v, o]) => v > 0 || (b && o > 0)).map(([key, label, v, o]) => ({ key, label, value: v, diff: b ? v - o : 0 }));
  for (const af of piece.affixes) {
    const w = b ? worn!.affixes.filter((x) => x.stat === af.stat).reduce((s, x) => s + x.value, 0) : 0;
    out.push({ key: af.stat, label: String(af.stat).toUpperCase(), value: af.value, diff: b ? Math.round((af.value - w) * 100) / 100 : 0 });
  }
  return out;
}

/** The piece worn in the slot this one would take (undefined when the slot is empty or it is the worn piece). */
export function wornFor(p: P.PlayerData, piece: GearInstance): GearInstance | undefined {
  const slot = DB.gear[piece.itemId]?.slot as P.EquipSlot | undefined;
  const w = slot ? P.inst(p, p.equipment[slot]) : undefined;
  return w && w !== piece ? w : undefined;
}

/** "Needs 3 STR" when unmet, else null. */
export const lockBadge = (p: P.PlayerData, itemId: string): string | null => {
  const c = P.canEquip(p, itemId);
  return c.ok ? null : (c.reason ?? 'Locked');
};
