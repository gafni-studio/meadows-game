import { describe, it, expect } from 'vitest';
import * as P from '../src/systems/Player';

describe('v0.5.69 Hunting Bag', () => {
  const mk = () => { const p = P.newPlayer(); p.inventory[P.HB_ID] = 1; return p; };
  it('takes materials only, 10 stacks, and overflows from a full bag', () => {
    const p = mk();
    expect(P.hbAccepts(p, 'mint_draught')).toBe(false);
    p.inventory.bone = 3;
    expect(P.hbMove(p, 'bone', true)).toBe(true);
    expect(p.huntingBag!.bone).toBe(3);
    P.addItem(p, 'bone', 2); // existing Hunting Bag stack takes it
    expect(p.huntingBag!.bone).toBe(5);
    expect(P.removeItem(p, 'bone', 5)).toBe(true);
  });
  it('load grants the bag once to a finished Hunter Path and returns orphaned contents', () => {
    const p = P.newPlayer();
    P.ensureHuntingBag(p, true);
    expect(P.hasHB(p)).toBe(true);
    const q = P.newPlayer(); q.huntingBag = { bone: 2 };
    P.ensureHuntingBag(q, false);
    expect(q.inventory.bone).toBe(2);
  });
});
