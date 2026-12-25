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
