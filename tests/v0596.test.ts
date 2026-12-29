/** v0.5.96 (#273): standalone Hunter nodes; no key prompts in starter quest text; Hide Boots upgrade cost in line. */
import { describe, it, expect } from 'vitest';
import { tab } from '../src/data/db';
import * as P from '../src/systems/Player';
import * as Pa from '../src/systems/Passives';
import * as R from '../src/systems/upgradeRecipe';

describe('v0.5.96', () => {
  it('Spot Weakness and Hunter\'s Spirit need no other node; old ranks are kept', () => {
    const p = P.newPlayer();
    p.passiveUnlock = { hunting: true };
    p.passiveRanks = {};
    for (const id of Pa.HUNTER_STANDALONE) {
      expect(Pa.HUNTER_PREV[id]).toBeUndefined();
      expect(Pa.prevReason(p, id)).toBeNull();
      expect(Pa.lockReason(p, id) ?? '').not.toMatch(/first$/); // only the level / stat gate can stop it
    }
    const old = P.newPlayer();
    old.passiveUnlock = { hunting: true };
    old.passiveRanks = { spot_weakness: 2, hunters_spirit: 1 };
    Pa.migratePassives(old);
    expect(Pa.rankOf(old, 'spot_weakness')).toBe(2);
    expect(Pa.rankOf(old, 'hunters_spirit')).toBe(1);
  });
  it('no starter quest objective or blurb carries a key prompt', () => {
    for (const r of tab('starter_quests') as { objective?: string | null; desc?: string | null }[])
      expect(`${r.objective ?? ''} ${r.desc ?? ''}`).not.toMatch(/\([A-Z]\)|press [A-Z]\b/);
  });
  it('Hide Boots +0 to +3 costs about what the other Lv 3 hide pieces cost', () => {
    const k3 = (id: string) => [1, 2, 3].reduce((a, t) => a + R.stepKills(R.recipeFor(id), t), 0);
    expect(k3('hide_boots')).toBeLessThanOrEqual(k3('hide_vest') * 1.1);
  });
});
