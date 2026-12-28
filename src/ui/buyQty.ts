/** v0.5.63: shop Buy quantity stepper: pure limits + label (the DOM wiring lives in Hud.ts). */
import type { PlayerData } from '../systems/Player';
import * as P from '../systems/Player';
import * as C from '../systems/currency';
import { iconUrl } from '../art/sprites';

export const BUY_MAX = 99;

/** Most the player can buy now: affordable, and the bag has room (a stack needs one slot, each gear piece its own). 0 = cannot buy. */
export function buyMax(p: PlayerData, id: string, price: number, gear: boolean): number {
  const afford = price > 0 ? Math.floor(C.walletCopper(p) / price) : BUY_MAX;
  const room = gear ? Math.max(0, P.BAG_CAP - P.bagUsed(p)) : P.canCarry(p, id) ? BUY_MAX : 0;
  return Math.max(0, Math.min(BUY_MAX, afford, room));
}

/** Clamp typed / stepped input to 1..max (1 when nothing is buyable, the button is disabled then). */
export function clampQty(raw: unknown, max: number): number {
  const n = Math.floor(Number(String(raw).replace(/\D/g, '')));
  return Math.max(1, Math.min(Math.max(1, max), Number.isFinite(n) ? n : 1));
}

/** v0.5.69: coin icons instead of a trailing `c` (innerHTML, not textContent). */
export const buyLabel = (qty: number, price: number): string => `Buy ${qty} (${C.priceHtml(price * qty, iconUrl)})`;

export function stepperHtml(id: string, qty: number, price: number): string {
  const a = `data-buyfor="${id}" data-price="${price}"`;
  return `<div class="sell-q buy-q"><button class="sq-btn secondary" data-buystep="-1" ${a} aria-label="Fewer">−1</button><input class="buy-n" type="text" inputmode="numeric" maxlength="2" value="${qty}" ${a} aria-label="Quantity"><button class="sq-btn secondary" data-buystep="1" ${a} aria-label="More">+1</button></div>`;
}
