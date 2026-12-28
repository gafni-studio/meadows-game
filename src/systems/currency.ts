import { type PlayerData, maxHp, maxMp } from './Player';

// v0.5.59: Silver is a second wallet balance next to Copper (1 Silver = 1,000 Copper). Neither uses a bag slot.
export const COPPER_PER_SILVER = 1000;

/** Copper -> Silver. Returns the Silver gained (0 if the wallet cannot afford `n` Silver). */
export function toSilver(p: PlayerData, n: number): number {
  n = Math.floor(n);
  if (!(n > 0) || p.coins < n * COPPER_PER_SILVER) return 0;
  p.coins -= n * COPPER_PER_SILVER;
  p.silver = (p.silver ?? 0) + n;
  return n;
}
/** Silver -> Copper. Returns the Silver spent (0 if not enough). */
export function toCopper(p: PlayerData, n: number): number {
  n = Math.floor(n);
  if (!(n > 0) || (p.silver ?? 0) < n) return 0;
  p.silver = (p.silver ?? 0) - n;
  p.coins += n * COPPER_PER_SILVER;
  return n;
}
/** Total worth in Copper: what a price is checked against. */
export const walletCopper = (p: PlayerData): number => p.coins + (p.silver ?? 0) * COPPER_PER_SILVER;

/** v0.5.59: pay a Copper price from Copper first, then break Silver for the rest. False (and no change) if short. */
export function pay(p: PlayerData, price: number): boolean {
  if (walletCopper(p) < price) return false;
  if (p.coins < price) {
    const need = Math.ceil((price - p.coins) / COPPER_PER_SILVER);
    p.silver = (p.silver ?? 0) - need; p.coins += need * COPPER_PER_SILVER;
  }
  p.coins -= price;
  return true;
}

/** Wallet line: icons + amounts. Silver is hidden at 0 to keep early game clean. */
export function walletHtml(p: PlayerData, icon: (id: string) => string, label = false): string {
  const s = p.silver ?? 0;
  const silver = s > 0 ? `<img src="${icon('silver_coin')}" alt="Silver"> ${s}${label ? ' Silver' : ''} ` : '';
  return `${silver}<img src="${icon('copper_coin')}" alt="Copper"> ${p.coins}${label ? ' Copper' : ''}`;
}

export const BOOK_ID = 'book_of_a_hero';
/** Book of a Hero: clear every allocated attribute and refund the points. Returns the points refunded. */
export function respec(p: PlayerData): number {
  let n = 0;
  for (const k of Object.keys(p.stats) as (keyof PlayerData['stats'])[]) { n += p.stats[k]; p.stats[k] = 0; }
  p.unspent += n;
  p.hp = Math.min(p.hp, maxHp(p)); p.mp = Math.min(p.mp, maxMp(p)); // the STR / INT bonus is gone
  return n;
}
