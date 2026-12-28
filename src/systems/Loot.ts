import { dropsFor, DB } from '../data/db';
import { LOOT } from '../data/assumptions';
import { isGear, makeGear, GearInstance } from './Gear';
import { dropMulFor, luckChance } from './Passives';
import * as P from './Player';
import { questDropsFor } from './quests/items';

/** v0.2.9: the most of any one item (Copper excepted) a single kill can drop. */
export const MAX_STACK_PER_KILL = 3;

export interface RolledDrop { itemId: string; qty: number; rare: boolean; inst?: GearInstance; bonus?: boolean; instances?: GearInstance[] }

/** Quantity between lo and hi, weighted toward lo (r^skew): with 1-4, P(1) ≈ 50%, P(4) ≈ 13%. */
export function rollQty(lo: number, hi: number): number {
  if (hi <= lo) return lo;
  return lo + Math.min(hi - lo, Math.floor(Math.pow(Math.random(), LOOT.qtySkew) * (hi - lo + 1)));
}

/**
 * Each drop_tables row is an independent roll (drop_rate is a percent, min_qty-max_qty a low-weighted range).
 * rateMul (console `droprate`) affects chance AND quantity:
 *   chance = drop_rate × rateMul;
 *   above 1×, max_qty grows by LOOT.maxQtyPerMul per extra 1×, and chance overflowing 100%
 *   becomes a bonus roll. Gear always yields one instance per successful roll (stats rolled now, magic ~1/12);
 *   a bonus roll spawns a second instance.
 */
export function rollDrops(monsterId: string, rateMul = 1, player?: P.PlayerData): RolledDrop[] {
  const out = rollOnce(monsterId, rateMul, player);
  // v0.5.11 Hunter's Luck: a chance for a bonus roll through the same table (rares and gear included).
  if (player && Math.random() < luckChance(player)) {
    const extra = rollOnce(monsterId, rateMul, player);
    for (const d of extra) d.bonus = true;
    out.push(...extra);
  }
  return out;
}

/** v0.5.36: the Cracked Lantern drops only until it is held, in a quest, or restored. */
const lanternSpent = (p: P.PlayerData) => (p.inventory.cracked_lantern ?? 0) > 0 || (p.questLog?.ql_secret_lantern?.step ?? 0) >= 1 || !!p.questLog?.ql_secret_lantern?.done;

function rollOnce(monsterId: string, rateMul: number, player?: P.PlayerData): RolledDrop[] {
  const out: RolledDrop[] = [];
  const extra = Math.max(0, rateMul - 1);
  for (const row of dropsFor(monsterId)) {
    if (row.unlock_requirement_id) continue;
    if (!DB.items[row.item_id]) continue;
    if (player && row.item_id === 'cracked_lantern' && lanternSpent(player)) continue; // v0.5.36: one Cracked Lantern, once
    const cat = player ? dropMulFor(player, row.item_id) : 1;
    const chance = row.drop_rate * rateMul * cat;
    if (Math.random() * 100 >= chance) continue;
    if (isGear(row.item_id)) {
      const n = 1 + (chance > 100 && Math.random() * 100 < chance - 100 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const inst = makeGear(row.item_id, { mode: 'random' }); // includes magic roll
        out.push({ itemId: row.item_id, qty: 1, rare: inst.magic || row.drop_rate < 1, inst });
      }
      continue;
    }
    const lo = row.min_qty ?? 1;
    const hi = Math.round((row.max_qty ?? lo) * (1 + extra * LOOT.maxQtyPerMul));
    let qty = rollQty(lo, Math.max(lo, hi));
    if (chance > 100 && Math.random() * 100 < chance - 100) qty += rollQty(lo, Math.max(lo, hi));
    // v0.2.9: nothing but Copper drops more than 3 from one kill (the console's droprate bonus is exempt).
    if (row.item_id !== 'copper_coin' && rateMul <= 1) qty = Math.min(qty, MAX_STACK_PER_KILL);
    out.push({ itemId: row.item_id, qty, rare: row.drop_rate < 1 });
  }
  // v0.5.53: quest-only items drop while their quest step is active
  if (player) for (const [item, rate, lo, hi] of questDropsFor(player, monsterId)) {
    if (!DB.items[item] || Math.random() * 100 >= rate) continue;
    out.push({ itemId: item, qty: rollQty(lo, hi), rare: false });
  }
  return out;
}
