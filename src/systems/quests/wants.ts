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

/** v0.5.54: items that only exist for a quest (step-1 handovers and kill rewards), with the line each belongs to.
 *  v0.5.69: once that line is done the item is plain junk again and can be dropped. */
const QUEST_ONLY = new Map<string, string>([
  ...Object.entries(STEP1_ITEM).map(([line, item]) => [item, line] as [string, string]),
  ['live_ember', 'ql_hot'], ['stag_tine', 'ql_antlers'],
]);

/** v0.5.54: true for an item the player must keep: a quest-only item whose quest is not finished, or anything an active step still asks for. */
export function isQuestItem(p: P.PlayerData, itemId: string): boolean {
  const line = QUEST_ONLY.get(itemId);
  return (line !== undefined && !state(p, line).done) || questWants(p, itemId);
}
