import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { parseLine, chatTalk, portraitUrl } from '../src/ui/dialogue';

describe('v0.5.40 dialogue', () => {
  it('line tags set expression and speaker, and are stripped', () => {
    expect(parseLine('Hello.', 'pell')).toEqual({ text: 'Hello.', npc: 'pell', expr: 'neutral' });
    expect(parseLine('[happy] Hello.', 'pell')).toEqual({ text: 'Hello.', npc: 'pell', expr: 'happy' });
    expect(parseLine('[mara:worried] Careful.', 'pell')).toEqual({ text: 'Careful.', npc: 'mara', expr: 'worried' });
  });
  it('every portrait file exists for the 12 NPCs', () => {
    for (const id of ['pell', 'mara', 'calden', 'wren', 'ila', 'tamsin', 'bramble', 'shrine_keeper', 'orion', 'torin', 'lyra', 'kestrel'])
      for (const e of ['neutral', 'happy', 'worried'] as const) expect(existsSync(`public${portraitUrl(id, e)}`)).toBe(true);
  });
  it('chat rotates so the same greeting is not repeated', () => {
    const a = chatTalk('pell')!.pages.join('|'), b = chatTalk('pell')!.pages.join('|');
    expect(a).not.toBe(b);
  });
});
