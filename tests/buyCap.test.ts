import { describe, it, expect } from 'vitest';
import * as P from '../src/systems/Player';
import { buyMax } from '../src/ui/buyQty';
import * as Shop from '../src/systems/shop';
import { DB, shopPrice } from '../src/data/db';
import { setState } from '../src/systems/quests/state';
import dialogue from '../data/quest_dialogue.json';

// v0.5.68: shop multi-buy never passes the 35-slot bag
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

// v0.5.76: one-time stock (Book of a Hero) and quest-starter extras

describe('v0.5.76 shop rules', () => {
  it('Book of a Hero: 2 Silver, one at a time, gone from that shop for good after one purchase', () => {
    const p = P.newPlayer();
    expect(shopPrice('book_of_a_hero', 'bramble')).toBe(2000);
    expect(shopPrice('briar_staff', 'bramble')).toBe(1000);
    expect(Shop.stockCap(p, 'book_of_a_hero', 'bramble', 99)).toBe(1);
    Shop.markBought(p, 'book_of_a_hero', 'bramble');
    expect(Shop.soldOut(p, 'book_of_a_hero', 'bramble')).toBe(true);
    expect(Shop.stockCap(p, 'book_of_a_hero', 'bramble', 99)).toBe(0);
    expect(Shop.soldOut(p, 'book_of_a_hero', 'solhaven_future')).toBe(false); // tracked per shop
    expect(Shop.soldOut(P.newPlayer(), 'book_of_a_hero', 'bramble')).toBe(false); // old saves: no field = not bought
  });

  it('quest starters: not sellable before their line, extras sell after it starts, the needed copy stays', () => {
    const p = P.newPlayer();
    p.inventory.cracked_bank_stone = 3;
    expect(Shop.sellPrice(p, 'cracked_bank_stone')).toBeNull();
    setState(p, 'ql_crack', { step: 1, done: false });
    expect(Shop.starterSellable(p, 'cracked_bank_stone')).toBe(2);
    expect(Shop.sellPrice(p, 'cracked_bank_stone')).toBe(DB.items.cracked_bank_stone.sell_price);
    expect(DB.items.cracked_bank_stone.sell_price).toBeGreaterThan(0);
  });
});

describe('v0.5.76 dialogue has no key prompts', () => {
  it('no "Press E" / key hints in quest dialogue', () => {
    const text = JSON.stringify(dialogue.rows);
    expect(text).not.toMatch(/\bPress [A-Z]\b|\(K\)|\(E\)| E or Up/);
  });
});
