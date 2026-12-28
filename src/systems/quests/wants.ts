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
