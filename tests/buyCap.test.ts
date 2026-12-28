import { describe, it, expect } from 'vitest';
import * as P from '../src/systems/Player';
import { buyMax } from '../src/ui/buyQty';

// v0.5.67: shop multi-buy never passes the 35-slot bag
describe('shop multi-buy respects BAG_CAP', () => {
  it('new stack blocked at 35/35, existing stack still buyable, gear limited to free slots', () => {
    const p = P.newPlayer();
    p.coins = 1_000_000;
    for (let i = 0; i < P.BAG_CAP - 2; i++) p.inventory[`filler_${i}`] = 1;
    expect(P.bagUsed(p)).toBe(P.BAG_CAP - 2);
    expect(buyMax(p, 'health_potion', 1, true)).toBe(2); // gear needs a slot each
    p.inventory.filler_x = 1; p.inventory.filler_y = 1;
    expect(buyMax(p, 'new_stack_item', 1, false)).toBe(0);
    expect(buyMax(p, 'filler_x', 1, false)).toBeGreaterThan(0);
    expect(buyMax(p, 'any_gear', 1, true)).toBe(0);
  });
});
