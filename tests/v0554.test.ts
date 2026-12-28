/** v0.5.54: quest-item protection, Live Ember re-grant, save hardening. */
import { describe, it, expect } from 'vitest';
import * as Q from '../src/systems/Quests';
import * as P from '../src/systems/Player';
import { freshHero } from './helpers';
import { isQuestItem } from '../src/systems/quests/wants';
import { sanitizeSave, parseImport } from '../src/systems/Save';

describe('v0.5.54', () => {
  it('quest-only items are protected', () => {
    const { p } = freshHero();
    expect(isQuestItem(p, 'live_ember')).toBe(true);
    expect(isQuestItem(p, 'stag_tine')).toBe(true);
  });
  it('Calden re-grants a lost Live Ember once Cinderback is down', () => {
    const { p } = freshHero();
    p.questLog = { ql_hot: { step: 3, done: false, killed: true } };
    Q.talk(p, 'calden');
    expect(p.inventory.live_ember).toBe(1);
    Q.talk(p, 'calden');
    expect(p.inventory.live_ember).toBe(1);
  });
  it('addItem rejects qty <= 0; sanitize fixes NaN / negative values and orphan gear', () => {
    const { p } = freshHero();
    P.addItem(p, 'live_ember', 0); P.addItem(p, 'live_ember', -3);
    expect(p.inventory.live_ember).toBeUndefined();
    p.coins = NaN; p.xp = -5; p.hp = NaN;
    p.gearItems.x = { uid: 'x', itemId: 'gone_item', container: 'bag' } as never;
    sanitizeSave(p);
    expect([p.coins, p.xp, p.hp]).toEqual([0, 0, 1]);
    expect(p.gearItems.x).toBeUndefined();
  });
  it('import rejects bad JSON cleanly', () => {
    expect(parseImport('{nope')).toEqual({ ok: false, error: 'Not a valid save file' });
    expect(parseImport('{"a":1}').ok).toBe(false);
  });
});
