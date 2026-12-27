import { describe, expect, it } from 'vitest';
import { newPlayer } from '../src/systems/Player';
import { migrateMaterials } from '../src/systems/migrateMaterials';
import { DB } from '../src/data/db';

describe('v0.5.31/32 save migration', () => {
  it('old material ids merge into their replacements and dead items vanish', () => {
    const p = newPlayer();
    p.inventory = { twig: 4, fur: 3, branch: 2, bark: 5, dry_root: 2, tough_root: 3, pebble: 6, clay: 2, stone_chunk: 1, earth_grit: 4, earth_shard: 1, copper_nail: 2, toad_gland: 3, moss_fiber: 2, heartwood: 1, iron_ore: 1, lost_button: 2, wool: 7 };
    p.storage = { pebble: 5, stone: 2, broken_twig: 1 };
    p.bagSlots = ['twig', 'fur', 'pebble', 'clay', null, 'iron_ore'];
    migrateMaterials(p);
    expect(p.inventory).toEqual({ fur: 7, wood: 13, stone: 9, earth_shard: 5, metal_scrap: 2, fiber: 5, iron_ore: 1, wool: 7 }); // v0.5.39: Bark/Root/Log -> Wood; Iron Ore is a live material again
    expect(p.storage).toEqual({ stone: 7 });
    expect(p.bagSlots).toEqual(['fur', null, 'stone', null, null, 'iron_ore']);
    for (const id of Object.keys(p.inventory)) expect(DB.items[id], id).toBeTruthy();
  });
});
