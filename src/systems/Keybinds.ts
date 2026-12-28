/**
 * v0.5.26: rebindable keys. Movement (arrows, Space), E, X and menu keys are fixed; the rest can be changed in Esc > Keybindings.
 * Stored under its own localStorage key, so a New game keeps them. Keys are Phaser KeyCodes names ('F', 'ONE', 'SHIFT').
 */
export type BindAction = 'attack' | 'dash' | 'jump' | 'skill1' | 'skill2' | 'skill3' | 'skill4' | 'skill5' | 'skill6' | 'skill7';

/** Hotbar slot i (0..6) is driven by action `skill${i + 1}`: attacks 0-2, buffs 3-4, consumables 5-6. */
export const slotAction = (i: number): BindAction => `skill${i + 1}` as BindAction;

export const DEFAULT_BINDS: Record<BindAction, string> = {
  attack: 'F', dash: 'SHIFT', jump: 'SPACE', // v0.5.45: Jump is rebindable
  skill1: 'A', skill2: 'S', skill3: 'D',
  skill4: 'ONE', skill5: 'TWO',
  skill6: 'Q', skill7: 'W',
};

/** Rows of the Keybindings window, in order. */
export const BIND_ROWS: { action: BindAction; label: string }[] = [
  { action: 'attack', label: 'Basic attack' },
  { action: 'skill1', label: 'Attack skill 1' }, { action: 'skill2', label: 'Attack skill 2' }, { action: 'skill3', label: 'Attack skill 3' },
  { action: 'skill4', label: 'Buff 1' }, { action: 'skill5', label: 'Buff 2' },
  { action: 'skill6', label: 'Consumable 1' }, { action: 'skill7', label: 'Consumable 2' },
  { action: 'dash', label: 'Dash' }, { action: 'jump', label: 'Jump' },
];

const STORE = 'meadows.keybinds';
const WORDS: Record<string, string> = { ONE: '1', TWO: '2', THREE: '3', FOUR: '4', FIVE: '5', SIX: '6', SEVEN: '7', EIGHT: '8', NINE: '9', ZERO: '0', SHIFT: 'Shift', SPACE: 'Space' };
const DIGITS = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'];
/** Letters the menus use (I C K J T L E M X), so they stay out of rebinding. */
const RESERVED = new Set(['I', 'C', 'K', 'J', 'T', 'L', 'E', 'M', 'X']);

/** Phaser key name for a KeyboardEvent, or null for keys that cannot be bound (letters, digits and Shift only). */
export function keyNameOf(e: { code: string }): string | null {
  const m = /^Key([A-Z])$/.exec(e.code);
  if (m) return RESERVED.has(m[1]) ? null : m[1];
  const d = /^Digit([0-9])$/.exec(e.code);
  if (d) return DIGITS[Number(d[1])];
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') return 'SHIFT';
  if (e.code === 'Space') return 'SPACE';
  return null;
}
export const isReserved = (e: { code: string }): boolean => { const m = /^Key([A-Z])$/.exec(e.code); return !!m && RESERVED.has(m[1]); };
export const keyLabel = (name: string): string => WORDS[name] ?? name;

let binds: Record<BindAction, string> | null = null;
const listeners = new Set<() => void>();

function load(): Record<BindAction, string> {
  const out = { ...DEFAULT_BINDS };
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORE) : null;
    const o = raw ? JSON.parse(raw) as Partial<Record<BindAction, string>> : {};
    for (const a of Object.keys(out) as BindAction[]) if (typeof o[a] === 'string') out[a] = o[a]!;
    // a hand-edited / corrupt file with a duplicate falls back to the defaults
    if (new Set(Object.values(out)).size !== Object.keys(out).length) return { ...DEFAULT_BINDS };
  } catch { /* defaults */ }
  return out;
}
function save(): void { try { localStorage.setItem(STORE, JSON.stringify(binds)); } catch { /* ignore */ } }

export function getBinds(): Record<BindAction, string> { return (binds ??= load()); }
export const bindOf = (a: BindAction): string => getBinds()[a];
/** Label of hotbar slot i's key ('A', '1', ...). */
export const slotKey = (i: number): string => keyLabel(bindOf(slotAction(i)));
/** The hotbar slot (0..6) a pressed key name drives, or -1. */
export function slotOfKey(name: string): number {
  for (let i = 0; i < 7; i++) if (bindOf(slotAction(i)) === name) return i;
  return -1;
}
export function onBindsChange(fn: () => void): void { listeners.add(fn); }

/** Bind `action` to `key`. A key another action already uses is swapped over to this action's old key. */
export function setBind(action: BindAction, key: string): void {
  const b = getBinds();
  const other = (Object.keys(b) as BindAction[]).find((a) => a !== action && b[a] === key);
  if (other) b[other] = b[action];
  b[action] = key;
  save(); listeners.forEach((f) => f());
}
export function resetBinds(): void { binds = { ...DEFAULT_BINDS }; save(); listeners.forEach((f) => f()); }
