// v0.5.78: Alder Chapel (area id shrine_camp) + the Cold Altar lore pages.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { DB } from '../src/data/db';
import { AREAS } from '../src/world/areas';
import { CHAPEL_PIECES, CHAPEL_OVERLAYS } from '../src/scenes/world/chapel';
import { destinations } from '../src/systems/travel';
import { freshHero } from './helpers';
import qd from '../data/quest_dialogue.json';

const layout = JSON.parse(readFileSync('public/art/chapel/layout.json', 'utf8'));

describe('v0.5.78 Alder Chapel', () => {
  it('keeps the id shrine_camp but shows Alder Chapel in travel', () => {
    expect(DB.areas.shrine_camp.name).toBe('Alder Chapel');
    const { p } = freshHero();
    p.questFlags = { ...(p.questFlags ?? {}), visited_shrine_camp: true };
    expect(destinations(p, 'meadow_town').find((d) => d.id === 'shrine_camp')?.name).toBe('Alder Chapel');
  });

  it('has no tent or campfire, the fern at 5.5, and the Keeper by the door facing west', () => {
    const g = AREAS.shrine_camp;
    expect(g.decor.some((d) => d.slot === 'deco.tent' || d.slot === 'deco.campfire')).toBe(false);
    expect(g.decor.filter((d) => d.slot === 'deco.fern').map((d) => d.x)).toContain(5.5);
    const k = g.npcs.find((n) => n.id === 'shrine_keeper')!;
    expect(k.x).toBeGreaterThanOrEqual(14.5); expect(k.x).toBeLessThanOrEqual(15);
    expect(k.face).toBe('west');
  });

  it('places the art exactly as public/art/chapel/layout.json says', () => {
    for (const l of layout.placements) {
      const p = CHAPEL_PIECES.find((c) => c.id === l.id)!;
      expect(p, l.id).toBeTruthy();
      expect(`${p.file}.png`).toBe(l.file);
      expect([p.x, p.depth, !!p.flipX, !!p.shadow, p.yOff ?? 0]).toEqual([l.x, l.depth, !!l.flipX, !!l.shadow, l.yOffset ?? 0]);
    }
    expect(CHAPEL_OVERLAYS.map((o) => [o.parent, `${o.file}.png`, o.x, o.y, o.frameWidth, o.frameHeight, o.durationsMs]))
      .toEqual(layout.overlays.map((o: Record<string, unknown>) => [o.parent, o.file, o.x, o.y, o.frameWidth, o.frameHeight, o.durationsMs]));
    for (const f of [...CHAPEL_PIECES, ...CHAPEL_OVERLAYS].map((c) => c.file)) expect(existsSync(`public/art/chapel/${f}.png`), f).toBe(true);
  });

  it('tells the Cold Altar lore in story voice, with no key prompts', () => {
    const pages = qd.rows.filter((r) => r.key.startsWith('ql_cold_shrine:')).flatMap((r) => r.lines).join(' ');
    expect(pages).not.toMatch(/\bPress\b|\bE or Up\b|\bE \/ Up\b/);
    for (const beat of ['woodcutters', 'ring', 'Veil Glade', 'under this floor', 'never name the guardian', 'Orion']) expect(pages).toContain(beat);
  });

  it('no Shrine Keeper page mentions a fire (the chapel has none)', () => {
    const pages = qd.rows.filter((r) => r.key.startsWith('ql_shrine_')).flatMap((r) => r.lines).join(' ');
    expect(pages).not.toMatch(/\bfire\b/i);
  });
});
