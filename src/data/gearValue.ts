/**
 * v0.5.91 (issue #258): what a gear piece is worth, from its internal gear level (`gear.level`, never shown).
 * Pure numbers, no data access: db.ts feeds in the row. One buy value per piece (curve over level × slot factor,
 * fitted to the v0.5.90 shop prices); every piece sells for half of it. Magic and Unique premiums and the bonus per
 * upgrade step grow with the level instead of the old flat tables.
 */
export interface ValueRow { slot: string; level?: number; defense?: number; weapon_damage?: number; unique?: boolean }

/** Small-slot (boots / gloves) value at gear level L: ~x1.55 a level up to Lv 9 (22 / 53 / 200 / 755), then x1.25. */
export function levelCurve(level: number): number {
  const L = Math.max(1, level);
  return L <= 9 ? 22 * Math.pow(1.555, L - 1) : 22 * Math.pow(1.555, 8) * Math.pow(1.25, L - 9);
}

/** Slot factors, fitted to Cloth (22-35), the Leather set (200-450), Short Sword 30, Oak Wand 80 and Greatsword 400. */
export const SLOT_FACTOR: Record<string, number> = { weapon: 1.4, torso: 1.9, legs: 1.4, head: 1.1, boots: 1, gloves: 1 };

/** Clean shop numbers (PR #270 review): multiples of 5 under 100, of 10 under 1,000, of 50 above (30, 75, 240, 1,150). */
export const roundPrice = (n: number): number => { const step = n >= 1000 ? 50 : n >= 100 ? 10 : 5; return Math.max(step, Math.round(n / step) * step); };

/** Starter armor (no defense) keeps its token price: it sells for 1 Copper. */
const TOKEN_VALUE = 2;

/** The curve price of a piece (a shop row with a fixed price, like the Briar Staff, wins over this). */
export function gearBuyValue(g: ValueRow): number {
  if (g.slot !== 'weapon' && !(Number(g.defense) > 0)) return TOKEN_VALUE;
  return roundPrice(levelCurve(g.level ?? 1) * (SLOT_FACTOR[g.slot] ?? 1));
}

/** Copper per upgrade step and Essence share one scale: today's Lv 1 numbers, +15% per gear level. */
export const costScale = (level: number): number => 1 + 0.15 * (Math.max(1, level) - 1);

/** Sell bonus per upgrade step: 15 Copper at Lv 1, on the cost scale, so it always stays below the Copper the step cost (20+). */
export const upgradeBonus = (level: number): number => Math.round(15 * costScale(level));

/** Unique premium on top of half the value: 360 at Lv 4, 480 at Lv 7, 600 at Lv 10 (was a flat 450-800). */
export const uniquePremium = (level: number): number => 200 + 40 * Math.max(1, level);

/** Magic premium per bonus line: 75 at Lv 3 (one line ~105 total, two ~180, was 120 / 200 floors). */
export const magicPremium = (level: number, lines: number): number => (30 + 15 * Math.max(1, level)) * Math.min(2, Math.max(1, lines));
