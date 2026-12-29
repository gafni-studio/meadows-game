import { describe, it, expect } from 'vitest';
import * as Q from '../src/systems/Quests';
import { jumpToStep } from '../src/systems/quests/debug';
import { clipNames, viewerCharacters } from '../src/ui/debugMenu';
import { freshHero } from './helpers';

describe('v0.4.1 debug menu', () => {
  it('jumps to every step of every quest line, with its dependencies done', () => {
    for (const line of Q.allLines()) for (const r of Q.rowsOf(line)) {
      const { p } = freshHero();
      jumpToStep(p, line, r.step);
      expect(Q.state(p, line)).toMatchObject({ step: r.step, done: false });
    }
  });
  it('Path of the Warrior needs the intro done; Magician needs the Warrior path', () => {
    const { p } = freshHero();
    jumpToStep(p, 'ql_magician', 2);
    expect(Q.isDone(p, 'ql_warrior')).toBe(true);
    expect(Q.isDone(p, 'ql_intro')).toBe(true);
  });
  it('the clip viewer lists every character with clips', () => {
    expect(viewerCharacters().length).toBe(1 + 13 + 29); // v0.5.100: + Keeper Tomas, Wild Lynx, Cairn Golem, Elder Cairn // Hero (v0.5.81: climbs on the main rig, the back-view climb rig is gone from the list), twelve NPCs (with Wren, Bramble, the Shrine Keeper and Solhaven's four), every mob (v0.5.39: 24 after the four removals; v0.5.44: + Crag Ram, Ridge Hawk)
    expect(clipNames('hero')).toEqual(expect.arrayContaining(['jump', 'fall', 'land', 'slash', 'smash', 'death', 'sit', 'cheer']));
    for (const c of viewerCharacters()) expect(clipNames(c.id).length).toBeGreaterThan(1);
    expect(clipNames('hero')).toContain('run_1');
  });
});
