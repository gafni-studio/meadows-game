/** v0.5.3: which items an active quest step asks for (collect or defeat-and-gather): these are picked up on their own. */
import type * as P from '../Player';
import { COLLECT, PREVIEW, STEP1_ITEM } from './maps';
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

/** v0.5.54: items that only exist for a quest (step-1 handovers and kill rewards): never dropped or sold. */
const QUEST_ONLY = new Set<string>([...Object.values(STEP1_ITEM), 'live_ember', 'stag_tine']);

/** v0.5.54: true for an item the player must keep: quest-only items, or anything an active step still asks for. */
export function isQuestItem(p: P.PlayerData, itemId: string): boolean {
  return QUEST_ONLY.has(itemId) || questWants(p, itemId);
}
