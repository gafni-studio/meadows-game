/**
 * v0.5.76: shop rules the Hud shop window asks about (pure, no DOM):
 *  - one-time stock: an `npc_shop` row with `stock: "once"` can be bought a single time per shop, ever. The flag lives in
 *    `p.shopOnce["<vendor>:<item>"]`, so a later shop (Solhaven) can stock its own copy. Old saves have no field = nothing bought.
 *  - quest-starter items (Cracked Bank Stone, Smoldering Scale): a quest starter until their line has begun. Once it has started
 *    or finished they read as a plain trinket and every copy the quest does not still need sells to any vendor for a few copper
 *    (`items.sell_price`). The rule reads the quest log, so copies already in old saves become sellable with no migration.
 */
import { DB, vendorBuyPrice } from '../data/db';
import type { PlayerData } from './Player';
import { state } from './quests/state';
import { isQuestItem } from './quests/wants';
import type { GearInstance } from './Gear';

// ---------- one-time stock ----------

const onceKey = (vendor: string, itemId: string) => `${vendor}:${itemId}`;

/** The shop's row for this item says it is sold only once. */
export function isOnceStock(itemId: string, vendor: string): boolean {
  return DB.shop.some((s) => s.role === 'sell' && s.item_id === itemId && (s.vendor ?? 'mara') === vendor && s.stock === 'once');
}

/** A one-time item this shop has already sold to the Hero (it is gone from the shelf). */
export function soldOut(p: PlayerData, itemId: string, vendor: string): boolean {
  return isOnceStock(itemId, vendor) && !!p.shopOnce?.[onceKey(vendor, itemId)];
}

/** Most of this item one purchase may take: 1 for one-time stock (0 once it is sold), else `max`. */
export function stockCap(p: PlayerData, itemId: string, vendor: string, max: number): number {
  if (!isOnceStock(itemId, vendor)) return max;
  return soldOut(p, itemId, vendor) ? 0 : Math.min(1, max);
}

/** Record a purchase: one-time stock is struck off this shop for good (kept even after the item is used). */
export function markBought(p: PlayerData, itemId: string, vendor: string): void {
  if (!isOnceStock(itemId, vendor)) return;
  (p.shopOnce ??= {})[onceKey(vendor, itemId)] = true;
}

// ---------- quest-starter items ----------

/** Rare drops that begin a quest line when picked up, and that line. */
export const QUEST_STARTERS: Record<string, string> = { cracked_bank_stone: 'ql_crack', smoldering_scale: 'ql_hot' };

export const isQuestStarter = (itemId: string): boolean => itemId in QUEST_STARTERS;

/** The starter's line has begun (active or finished). */
export function starterLineStarted(p: PlayerData, itemId: string): boolean {
  const line = QUEST_STARTERS[itemId];
  if (!line) return false;
  const s = state(p, line);
  return s.done || s.step >= 1;
}

/** v0.5.76: a starter whose line has not begun yet: the only time it wears the quest look. */
export const starterPending = (p: PlayerData, itemId: string): boolean => isQuestStarter(itemId) && !starterLineStarted(p, itemId);

/** How many of this starter the Hero must keep: one while the line still waits for it to be handed over (step 1). */
function starterKeep(p: PlayerData, itemId: string): number {
  const line = QUEST_STARTERS[itemId];
  const s = state(p, line);
  return !s.done && s.step <= 1 ? 1 : 0;
}

/** Copies a vendor would take now (0 before the line has started). */
export function starterSellable(p: PlayerData, itemId: string): number {
  if (!starterLineStarted(p, itemId)) return 0;
  return Math.max(0, (p.inventory[itemId] ?? 0) - starterKeep(p, itemId));
}

/** Vendor price for the Hero's item, starters included (null = not bought). */
export function sellPrice(p: PlayerData, itemId: string, piece?: GearInstance): number | null {
  if (isQuestStarter(itemId)) return starterSellable(p, itemId) > 0 ? Math.max(1, DB.items[itemId]?.sell_price ?? 0) : null;
  return vendorBuyPrice(itemId, piece);
}

/** Most of a stack the Hero may sell in one go (`isQuestItem` items: none; starters: only the extra copies). */
export function sellMax(p: PlayerData, itemId: string): number {
  if (isQuestStarter(itemId)) return starterSellable(p, itemId);
  return isQuestItem(p, itemId) ? 0 : (p.inventory[itemId] ?? 0);
}
