import { describe, expect, it } from 'vitest';
import { fillColumn, matte, opaqueFrom } from '../src/scenes/world/groundMatte';

// v0.5.102 (#276 review): a raised step's strip and caps lose their dirt so the shared fill shows up to the grass.
describe('v0.5.102 ground lip matte', () => {
  it('lifts the fill off, keeps a darkened fill as a black shade and paint as painted; picks the fill slice', () => {
    const brown = [120, 80, 40, 255], green = [40, 160, 30, 255], shade = [60, 40, 20, 255], clear = [0, 0, 0, 0];
    const fill = { w: 4, h: 1, d: [...brown, ...brown, ...[200, 180, 150, 255], ...brown] };
    // 2x2 piece over fill columns 2-3: grass tip on a clear sky, then a row of [pebble-as-fill, darkened fill]
    const piece = { w: 2, h: 2, d: [...green, ...clear, ...[200, 180, 150, 255], ...shade] };
    expect(opaqueFrom(piece)).toBe(1);
    expect(fillColumn(piece, fill, () => 0, 1)).toBe(2);
    const m = matte(piece, fill, 2, () => 0, 1);
    expect([...m.slice(0, 4)]).toEqual(green); // above `from`: as painted
    expect(m[11]).toBe(0); // the fill itself: lifted off
    expect([...m.slice(12, 16)]).toEqual([0, 0, 0, 128]); // half-dark fill: a black shade
  });
});
