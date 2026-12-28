/** v0.5.59: playtest fixes: Ember in the Scale, hidden future objectives, no literal levels in dialogue. */
import { describe, it, expect } from 'vitest';
import * as Q from '../src/systems/Quests';
import { DB, tab } from '../src/data/db';
import { freshHero } from './helpers';

describe('v0.5.59', () => {
  it('Ember in the Scale: no gate, no skill lock, Fire Shard reward', () => {
    const rows = Q.rowsOf('ql_hot');
    expect(rows.every((r) => !r.gate_level && !r.gate_stat)).toBe(true);
    expect(Q.skillLockedByQuest('flame_cleave')).toBe(false);
    expect(rows[2].reward_items).toBe('elemental_essence x3, fire_shard x1');
  });
  it('journal shows only finished and current steps', () => {
    const { p } = freshHero();
    p.questLog = { ql_hot: { step: 2, done: false } };
    const e = Q.journal(p).find((x) => x.line === 'ql_hot')!;
    expect(e.steps.map((s) => s.n)).toEqual([1, 2]);
  });
  it('no dialogue spells out a level', () => {
    const rows = tab<{ lines: string[] }>('quest_dialogue');
    for (const r of rows) for (const l of r.lines) expect(l).not.toMatch(/\bLevel (three|six|ten|\d+)\b/);
    expect(DB.items.fire_shard).toBeTruthy();
  });
});
