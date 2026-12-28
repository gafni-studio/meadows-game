/** v0.5.42: unified menu bar, rarity styling, gear diff, skill upgrade checks. */
import { describe, it, expect } from 'vitest';
import { MENU_TABS, menuTabsHtml, cycleMenu, isMenuPanel } from '../src/ui/menuTabs';
import { rarityOf, gearChips, lockBadge } from '../src/ui/gearDiff';
import { makeGear } from '../src/systems/Gear';
import * as Sk from '../src/systems/Skills';
import { freshHero } from './helpers';

describe('menu tab bar', () => {
  it('has the five menus with hotkeys, marks the active one and cycles', () => {
    expect(MENU_TABS.map((t) => t.key)).toEqual(['C', 'I', 'K', 'J', '']); // Esc closes menus, so Settings has no badge
    expect(menuTabsHtml('skills')).toMatch(/data-menu="skills" role="tab" class="mtab on"/);
    expect(cycleMenu('pause', 1)).toBe('stats');
    expect(cycleMenu('stats', -1)).toBe('pause');
    expect(isMenuPanel('shop')).toBe(false);
  });
});

describe('rarity and gear diff', () => {
  it('quest items are amber, rare materials rare, plain gear common', () => {
    expect(rarityOf('strawberry', null, true)).toBe('quest');
    expect(rarityOf('strawberry')).toBe('common');
    const g = makeGear('short_sword'); g.magic = false; // v0.5.47: rolls can come out magic; pin it
    expect(rarityOf(g.itemId, g)).toBe('common');
    g.magic = true;
    expect(rarityOf(g.itemId, g)).toBe('uncommon');
  });
  it('diffs a better weapon against the worn one (+X) and a worse one (-X)', () => {
    const a = makeGear('short_sword'), b = makeGear('short_sword');
    a.weaponDamage = 10; b.weaponDamage = 7; a.statMultiplier = 1; b.statMultiplier = 1;
    const atk = (x: typeof a, w: typeof a) => gearChips(x, w).find((c) => c.key === 'atk')!;
    expect(atk(a, b).diff).toBe(3);
    expect(atk(b, a).diff).toBe(-3);
    expect(gearChips(a, null).find((c) => c.key === 'atk')!.diff).toBe(0);
  });
  it('lists a stat lost against the worn piece as a red loss', () => {
    const worn = makeGear('short_sword'), plain = makeGear('short_sword');
    worn.affixes = [{ stat: 'STR', value: 1 }] as typeof worn.affixes; plain.affixes = [];
    const str = gearChips(plain, worn).find((c) => c.label === 'STR')!;
    expect(str.value).toBe(0);
    expect(str.diff).toBe(-1);
  });
  it('shows a lock badge only when the requirement is unmet', () => {
    const { p } = freshHero();
    p.stats.STR = 0;
    expect(lockBadge(p, 'short_sword')).toMatch(/^Needs \d+ STR$/);
    p.stats.STR = 50;
    expect(lockBadge(p, 'short_sword')).toBeNull();
  });
});

describe('skill upgrade check', () => {
  it('cannot afford a rank without the materials', () => {
    const { p } = freshHero();
    const costs = Sk.nextCost('power_strike', 1);
    expect(Sk.canAfford(p, costs)).toBe(costs.length === 0);
  });
});
