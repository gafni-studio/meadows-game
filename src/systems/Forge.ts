/**
 * v0.5.38: Master Torin's forge (Solhaven). Pilgrim's gear is crafted for copper and materials (data/forge_recipes.json).
 * Opens once Hides for the Forge is done. Pure rules; the window is ui/panels/upgrade.ts.
 */
import { DB, tab } from '../data/db';
import { makeGear } from './Gear';
import type { PlayerData } from './Player';
import { addGear, canCarry, owned, removeItem } from './Player';
import { isDone } from './quests/state';
import { pay, walletCopper } from './currency';

interface Row { id: string; item_id: string; level: number; copper: number; materials: string }
export const FORGE_LINE = 'ql_pa_hides';

export interface Need { id: string; name: string; have: number; need: number; ok: boolean }
export interface Recipe { id: string; itemId: string; level: number; copper: number; mats: [string, number][] }

export const RECIPES: Recipe[] = tab<Row>('forge_recipes').map((r) => ({
  id: r.id, itemId: r.item_id, level: r.level, copper: r.copper,
  mats: r.materials.split(',').map((m) => m.trim().split(':')).map(([id, n]) => [id, Number(n)] as [string, number]),
}));

/** Torin shows his forge recipes only after the Hides for the Forge quest. */
export const forgeOpen = (p: PlayerData): boolean => isDone(p, FORGE_LINE);

export interface Plan { recipe: Recipe; needs: Need[]; levelOk: boolean; copperOk: boolean; ok: boolean }
export function planFor(p: PlayerData, id: string): Plan | null {
  const recipe = RECIPES.find((r) => r.id === id);
  if (!recipe) return null;
  const needs = recipe.mats.map(([m, n]) => ({ id: m, name: DB.items[m]?.name ?? m, have: owned(p, m), need: n, ok: owned(p, m) >= n }));
  const levelOk = p.level >= recipe.level, copperOk = walletCopper(p) >= recipe.copper; // v0.5.91: Silver counts, as in shops
  return { recipe, needs, levelOk, copperOk, ok: levelOk && copperOk && needs.every((n) => n.ok) };
}

/** Pay and forge one piece. Returns an error line or null. */
export function craft(p: PlayerData, id: string): string | null {
  if (!forgeOpen(p)) return 'Torin has not shown you his work yet';
  const plan = planFor(p, id);
  if (!plan) return 'No such recipe';
  if (!plan.levelOk) return `Needs level ${plan.recipe.level}`;
  if (!plan.copperOk) return `Need ${plan.recipe.copper} Copper`;
  const miss = plan.needs.find((n) => !n.ok);
  if (miss) return `Need more ${miss.name}`;
  if (!canCarry(p, plan.recipe.itemId, true)) return 'Your bag is full';
  if (!pay(p, plan.recipe.copper)) return `Need ${plan.recipe.copper} Copper`;
  for (const [m, n] of plan.recipe.mats) removeItem(p, m, n);
  addGear(p, makeGear(plan.recipe.itemId, { mode: 'random' }));
  return null;
}
