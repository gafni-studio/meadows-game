/**
 * Ila's bench. v0.5.53: a flat 10-for-1 swap between common materials (materials no longer belong to a family):
 * hand over 10 of any one common material, take 1 of any other common material.
 */
import { DB } from '../data/db';
import * as P from './Player';
import { Game } from './GameState';
import * as Q from './Quests';

export const SWAP_IN = 10;
export const SWAP_OUT = 1;

/** Common crafting materials, in item-table order (quest items are `misc`, essences are not materials). */
export function commonMaterials(): string[] {
  return Object.values(DB.items).filter((it) => it.item_type === 'material' && it.rarity === 'common').map((it) => it.id);
}
export const isCommon = (id: string): boolean => commonMaterials().includes(id);

export function maxBatches(p: P.PlayerData, give: string): number {
  return isCommon(give) ? Math.floor((p.inventory[give] ?? 0) / SWAP_IN) : 0;
}

/** Swap `batches` times: 10× `give` for 1× `get` each. Returns an error line or null. */
export function swap(p: P.PlayerData, give: string, get: string, batches = 1): string | null {
  if (!isCommon(give) || !isCommon(get)) return 'Only common materials';
  if (give === get) return 'Pick a different material';
  const n = Math.max(1, Math.floor(batches));
  if (maxBatches(p, give) < n) return `Need ${SWAP_IN * n}× ${DB.items[give].name}`;
  P.removeItem(p, give, SWAP_IN * n);
  P.addItem(p, get, SWAP_OUT * n);
  Game.toast(`Swapped ${SWAP_IN * n}× ${DB.items[give].name} for ${SWAP_OUT * n}× ${DB.items[get].name}`, 'loot', get);
  Q.onExchange(p);
  Game.changed();
  Game.save();
  return null;
}
