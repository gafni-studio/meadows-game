/** v0.5.3: which items an active quest step asks for (collect or defeat-and-gather): these are picked up on their own. */
import type * as P from '../Player';
import { COLLECT, PREVIEW } from './maps';
import { state } from './state';

export function questWants(p: P.PlayerData, itemId: string): boolean {
  for (const map of [COLLECT, PREVIEW]) {
    for (const [key, items] of Object.entries(map)) {
      if (!(itemId in items)) continue;
      const [line, step] = key.split(':');
      const s = state(p, line);
      if (!s.done && s.step === Number(step)) return true;
    }
  }
  return false;
}

/** The Path of the Warrior errand step (defeat mice and gather twigs). */
export const TWIG_STEP = { line: 'ql_warrior', step: 4 };

/** v0.5.3: while the twig errand is active and the bag holds fewer than 10 Twigs, every Field Mouse kill drops one. */
export function twigBonus(p: P.PlayerData, monsterId: string, rolledTwigs: number): number {
  if (monsterId !== 'field_mouse') return 0;
  const s = state(p, TWIG_STEP.line);
  if (s.done || s.step !== TWIG_STEP.step) return 0;
  return (p.inventory.twig ?? 0) + rolledTwigs < 10 ? 1 : 0;
}
