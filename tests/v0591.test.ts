/** v0.5.91 (#261, #264): hybrid Hunter tooltips as a stat share; the Cold Altar tracker names the relight step; no key prompts in objectives. */
import { describe, it, expect } from 'vitest';
import { tab } from '../src/data/db';
import * as P from '../src/systems/Player';
import * as Pa from '../src/systems/Passives';
import { trackerHtml } from '../src/ui/panels/tracker';
import { freshHero } from './helpers';

describe('v0.5.91', () => {
  it('Spot Weakness reads as a share of the INT modifier, current -> next rank', () => {
    const { p } = freshHero();
    expect(Pa.preview(p, 'spot_weakness')).toBe('Adds 20% of your INT modifier to melee attack');
    p.passiveRanks = { ...(p.passiveRanks ?? {}), spot_weakness: 2 };
    expect(Pa.preview(p, 'spot_weakness')).toBe('Adds 30% → 40% of your INT modifier to melee attack');
    expect(Pa.preview(p, 'hunters_spirit')).toContain('SPI modifier');
  });
  it('the tracker shows the relight step once the seals and candle are in the bag', () => {
    const { p } = freshHero();
    p.questLog = { ql_cold_shrine: { step: 5, done: false } };
    P.addItem(p, 'shrine_wax_seal', 3); P.addItem(p, 'prayer_candle_stub', 1);
    expect(trackerHtml(p)).toContain('Relight the altar in the Forest Shrine');
  });
  it('no quest objective carries a key prompt', () => {
    const rows = [...tab('skill_quests'), ...tab('starter_quests')] as { objective?: string | null }[];
    for (const r of rows) expect(r.objective ?? '').not.toMatch(/\(E\b|\(Up\b|press E/i);
  });
});
