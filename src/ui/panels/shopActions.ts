/**
 * v0.5.76: the shop window's Buy and Sell clicks, moved out of Hud.ts (a pure move plus the v0.5.76 rules in
 * `systems/shop.ts`: one-time stock, quest-starter extras). The Hud passes its toast and the selection to clear.
 */
import { DB, shopPrice } from '../../data/db';
import { Game } from '../../systems/GameState';
import * as P from '../../systems/Player';
import * as C from '../../systems/currency';
import * as Q from '../../systems/Quests';
import * as Shop from '../../systems/shop';
import { isGear, makeGear } from '../../systems/Gear';
import { isQuestItem } from '../../systems/quests/wants';
import { playSfx } from '../../systems/Sfx';
import { BUY_MAX, clampQty } from '../buyQty';

type Toast = (msg: string, kind: string) => void;

/** Buy `qty` of `id` from `vendor`. Returns true when the tile left the shelf (one-time stock sold): clear the selection. */
export function shopBuy(id: string, qty: unknown, vendor: string, toast: Toast): boolean {
  const p = Game.player;
  const price = shopPrice(id, vendor);
  const gear = isGear(id);
  const cap = Shop.stockCap(p, id, vendor, BUY_MAX); // v0.5.76: one-time stock: one, and none once sold
  const want = clampQty(qty, cap); // v0.5.63: N units, N * price
  if (cap < 1) toast('Sold out', 'warn');
  else if (price !== null && !P.canCarry(p, id, gear)) toast(`Inventory full (${P.bagUsed(p)}/${P.BAG_CAP})`, 'warn');
  else if (price !== null && gear && want > P.BAG_CAP - P.bagUsed(p)) toast(`Inventory full (${P.bagUsed(p)}/${P.BAG_CAP})`, 'warn');
  else if (price !== null && C.pay(p, price * want)) {
    if (gear) for (let i = 0; i < want; i++) P.addGear(p, makeGear(id, { mode: 'typical', magic: false })); else P.addItem(p, id, want);
    toast(`Bought ${want > 1 ? `${want}× ` : ''}${DB.items[id].name}`, 'loot'); playSfx('buy');
    for (let i = 0; i < want; i++) Q.onAction(p, 'buy', id);
    Shop.markBought(p, id, vendor);
    Game.saveSoon();
    return Shop.soldOut(p, id, vendor);
  } else toast('Not enough copper', 'warn');
  return false;
}

/** Sell `qty` of `id` (or the gear piece `uid`). Returns 'none' to clear the selection, 'more' when the stack is still there, or null. */
export function shopSell(id: string, qty: unknown, uid: string | undefined, toast: Toast): 'none' | 'more' | null {
  const p = Game.player;
  if (Shop.isQuestStarter(id) ? Shop.starterSellable(p, id) < 1 : isQuestItem(p, id)) { toast('Quest item: keep it', 'warn'); return null; } // v0.5.54
  const unit = Shop.sellPrice(p, id, uid ? P.inst(p, uid) : undefined);
  const n = uid ? 1 : Math.max(1, Math.min(Number(qty) || 1, Shop.isQuestStarter(id) ? Shop.starterSellable(p, id) : p.inventory[id] ?? 0)); // v0.5.76: the quest's copy stays
  const ok = unit !== null && (uid ? !!P.removeGear(p, uid) : P.removeItem(p, id, n));
  if (!ok || unit === null) return null;
  p.coins += unit * n; toast(`Sold ${DB.items[id].name}${n > 1 ? ` ×${n}` : ''} for ${C.priceText(unit * n)}`, 'loot'); playSfx('sell'); Game.saveSoon();
  // v0.5.45: safe selling: once the tile is gone nothing is selected, so a fast double click cannot sell the next item
  return uid || !(p.inventory[id] > 0) || Shop.sellPrice(p, id) === null ? 'none' : 'more';
}
