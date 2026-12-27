/** v0.5.41: HUD tracker pins (cap, auto-pin, persistence) and the open-book journal grouping. */
import { describe, it, expect } from 'vitest';
import * as Q from '../src/systems/Quests';
import * as Pins from '../src/systems/pins';
import { trackedObjectives } from '../src/ui/panels/tracker';
import { groupByZone, tabCounts, zoneOf, flatLines } from '../src/ui/panels/journalData';
import { freshHero } from './helpers';

const LINES = ['ql_intro', 'ql_warrior', 'ql_magician', 'ql_warm_coat', 'ql_dirt_path'];
function heroWith(n: number) {
  const { p } = freshHero();
  for (const l of LINES.slice(0, n)) Q.start(p, l, true);
  return p;
}

describe('pinned tracker', () => {
  it('shows at most 3 quests and counts the rest', () => {
    const p = heroWith(5);
    const { shown, more } = trackedObjectives(p);
    expect(shown.length).toBe(3);
    expect(more).toBe(2);
  });
  it('auto-pins a newly accepted quest only while there is room, and respects an unpin', () => {
    const p = heroWith(2);
    trackedObjectives(p);
    expect(p.pins).toEqual(['ql_intro', 'ql_warrior']);
    expect(Pins.togglePin(p, 'ql_intro')).toBe('unpinned');
    Q.start(p, 'ql_magician', true);
    trackedObjectives(p);
    expect(p.pins).toEqual(['ql_warrior', 'ql_magician']); // the unpinned quest stays off
    Q.start(p, 'ql_warm_coat', true);
    Q.start(p, 'ql_dirt_path', true);
    trackedObjectives(p);
    expect(p.pins!.length).toBe(3);
    expect(Pins.togglePin(p, 'ql_intro')).toBe('full');
  });
  it('leaves a manually freed slot open (no refill from older active quests)', () => {
    const p = heroWith(5);
    trackedObjectives(p);
    Pins.togglePin(p, 'ql_intro');
    trackedObjectives(p);
    expect(p.pins!.length).toBe(2);
    expect(Pins.togglePin(p, 'ql_dirt_path')).toBe('pinned');
  });
  it('survives a save round trip, and an old save (no pins) defaults to the first three', () => {
    const p = heroWith(4);
    trackedObjectives(p);
    Pins.togglePin(p, 'ql_warrior');
    const back = JSON.parse(JSON.stringify(p));
    expect(back.pins).toEqual(p.pins);
    expect(back.pinSeen).toEqual(p.pinSeen);
    const old = heroWith(4);
    delete old.pins; delete old.pinSeen;
    expect(trackedObjectives(old).shown.map((o) => o.line)).toEqual(LINES.slice(0, 3));
  });
  it('drops a pin when its quest is no longer active', () => {
    const p = heroWith(2);
    trackedObjectives(p);
    Pins.syncPins(p, ['ql_warrior']);
    expect(p.pins).toEqual(['ql_warrior']);
  });
});

describe('journal grouping', () => {
  it('splits entries across tabs with counts and groups each tab by zone', () => {
    const p = heroWith(3);
    const entries = Q.journal(p);
    const c = tabCounts(entries);
    expect(c.active).toBeGreaterThanOrEqual(3);
    expect(c.active + c.available + c.done).toBe(entries.length);
    const groups = groupByZone(entries, 'active');
    expect(flatLines(groups).length).toBe(c.active);
    for (const g of groups) for (const e of g.entries) expect(zoneOf(e.line)).toBe(g.zone);
    expect(new Set(groups.map((g) => g.zone)).size).toBe(groups.length);
  });
  it('keeps secret quests out of the journal until triggered', () => {
    const { p } = freshHero();
    const lines = Q.journal(p).map((e) => e.line);
    expect(lines.filter((l) => /secret|hollow|arch|lantern_shrine/.test(l))).toEqual([]);
  });
});
