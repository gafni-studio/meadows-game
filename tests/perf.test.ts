import { describe, it, expect } from 'vitest';
import { percentile, setPerf, resetPerf, perfFrame, perfSummary } from '../src/systems/Perf';

describe('Perf collector (v0.5.21a)', () => {
  it('percentile picks the nearest rank', () => {
    const s = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(percentile(s, 0.5)).toBe(5);
    expect(percentile(s, 0.99)).toBe(10);
    expect(percentile([], 0.5)).toBe(0);
  });

  it('counts long frames and keeps the last 30 samples', () => {
    setPerf(true);
    resetPerf();
    const ctx = () => ({ area: 'a', moving: false, climbing: false, combat: false, mobs: 0 });
    for (let i = 0; i < 100; i++) perfFrame(16, ctx);
    for (let i = 0; i < 40; i++) perfFrame(i % 2 ? 60 : 40, ctx);
    const s = perfSummary();
    expect(s.frames).toBe(140);
    expect(s.over33).toBe(40);
    expect(s.over50).toBe(20);
    expect(s.lastLong).toHaveLength(30);
    setPerf(false);
    resetPerf();
  });

  it('records nothing while off', () => {
    setPerf(false);
    resetPerf();
    perfFrame(100, () => ({ area: 'a', moving: false, climbing: false, combat: false, mobs: 0 }));
    expect(perfSummary().frames).toBe(0);
  });
});

describe('v0.5.77 render perf rules', async () => {
  const { bufferScale } = await import('../src/renderScale');
  const { sortNearlySorted } = await import('../src/phaserPatches');

  it('back buffer matches the shown size, never above 1080p, 720p when embedded', () => {
    expect(bufferScale(1920, 1, false)).toBe(1);
    expect(bufferScale(1280, 2, false)).toBe(1);          // 2560 device px -> capped at 1920
    expect(bufferScale(1280, 1, false)).toBeCloseTo(2 / 3, 1);
    expect(bufferScale(960, 2, true)).toBeCloseTo(0.7, 5); // itch.io embed: 2/3 snapped up to 0.70
    expect(bufferScale(300, 1, false)).toBe(0.4);           // floor
    expect(bufferScale(960, 2, true, true)).toBe(1);        // ?res=full
  });

  it('nearly-sorted display lists are fixed stably; a shuffle is left to the full sort', () => {
    const l = [0, 1, 2, 5, 3, 3, 4].map((d, i) => ({ _depth: d, i }));
    expect(sortNearlySorted(l)).toBe(true);
    expect(l.map((o) => o._depth)).toEqual([0, 1, 2, 3, 3, 4, 5]);
    expect(l.filter((o) => o._depth === 3).map((o) => o.i)).toEqual([4, 5]); // stable
    const r = Array.from({ length: 100 }, (_, i) => ({ _depth: 100 - i }));
    expect(sortNearlySorted(r)).toBe(false);
    expect(r[0]._depth).toBe(100); // untouched
  });
});

describe('v0.5.86 zone entry and fill rules', async () => {
  const { washTint } = await import('../src/scenes/world/veilWash');
  const { portalNeighbors } = await import('../src/world/neighbors');

  it('the Veil wash multiplies a vertex tint per channel and keeps its alpha', () => {
    expect(washTint(0x80ffffff, 0xc4 / 255, 0xd2 / 255, 0xee / 255)).toBe(0x80c4d2ee);
    expect(washTint(0xff804020, 0.5, 0.5, 0.5)).toBe(0xff402010);
  });

  it('warms the areas behind the actual portals and hidden entrances', () => {
    expect(portalNeighbors('veil_glade').sort()).toEqual(['shrine_camp', 'whisperwood_camp']);
    expect(portalNeighbors('meadow_east')).toEqual(expect.arrayContaining(['meadow_town', 'dirt_banks_west', 'whisperwood']));
    expect(portalNeighbors('meadow_east')).not.toContain('meadow_east');
  });
});

describe('v0.5.91 performance settings (issue #266)', async () => {
  const { parsePerfSettings, effectiveSwitches, activeSwitches } = await import('../src/perfSwitches');
  const { bufferScale } = await import('../src/renderScale');

  it('switches only count while the readout is on; defaults are today', () => {
    expect(parsePerfSettings(null)).toEqual({ show: false, cap: true, half: false, single: false });
    expect(parsePerfSettings('{bad')).toEqual({ show: false, cap: true, half: false, single: false });
    const s = { show: false, cap: false, half: true, single: true };
    expect(activeSwitches(s)).toEqual([]);
    expect(effectiveSwitches({ ...s, show: true })).toEqual({ cap: false, half: true, single: true });
    expect(bufferScale(960, 2, true, false, true)).toBeCloseTo(0.35, 5); // itch embed at half: 672x378
  });
});
