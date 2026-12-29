import type * as P from './Player';
import { isActive, isDone, state } from './quests/state';

/**
 * v0.5.100: Windcrest Ruins rules (pure; no Phaser). Keeper Tomas's arc: The Cold Watch (journal + 30 lynxes), Stones That
 * Remember (20 Hearth-Rune Fragments, the core in the brazier: pale ember), The Elder Cairn (the mini-boss, then the beacon).
 * Every visible state is read from the quest log and two quest flags, so it persists in saves and survives reloads.
 */
export const WINDCREST = 'windcrest_ruins';
export const WATCH = 'ql_wc_watch';
export const STONES = 'ql_wc_stones';
export const ELDER = 'ql_wc_elder';
/** Lynxes The Cold Watch asks for; when they are down Tomas climbs to the shelter. */
export const WATCH_LYNXES = 30;
/** Areas that see the relit beacon's distant tower behind their hills. */
export const BEACON_VIEW_AREAS = ['pilgrims_road', 'sunlit_ridge'];
/** Secret spots (AreaGeometry.secrets ids) the arc reads. */
export const JOURNAL_ID = 'watch_journal';
export const BRAZIER_ID = 'beacon_brazier';

const flag = (p: P.PlayerData, k: string) => !!p.questFlags?.[k];

/** Tomas has moved up to the Watchman's Shelter (for good): the lynx hunt is finished. */
export function tomasAtShelter(p: P.PlayerData): boolean {
  if (isDone(p, WATCH)) return true;
  const s = state(p, WATCH);
  return isActive(p, WATCH) && s.step >= 3 && (s.kills?.wild_lynx ?? 0) >= WATCH_LYNXES;
}
/** The shelter shows its lit art once Tomas keeps it. */
export const shelterLit = tomasAtShelter;
/** The mended core sits in the brazier (a pale ember), from the end of Stones That Remember. */
export const emberLit = (p: P.PlayerData): boolean => flag(p, 'wc_ember') || isDone(p, STONES);
/** The Windcrest Beacon burns: the gloom has lifted. */
export const beaconLit = (p: P.PlayerData): boolean => flag(p, 'wc_beacon') || isDone(p, ELDER);
/** The Elder Cairn is awake in the arena: from The Elder Cairn's fight step on (and for good after it). */
export function elderAwake(p: P.PlayerData): boolean {
  return isDone(p, ELDER) || (isActive(p, ELDER) && state(p, ELDER).step >= 2 && !state(p, ELDER).pending);
}

/** Should this area's spawn of `mobId` be left out right now? */
export const skipWindcrestSpawn = (p: P.PlayerData, areaId: string, mobId: string): boolean => areaId === WINDCREST && mobId === 'elder_cairn' && !elderAwake(p);

/** Is NPC `id` standing in `areaId` now? Tomas waits in Solhaven, then keeps the shelter. Every other NPC: yes. */
export function npcHere(p: P.PlayerData, areaId: string, id: string): boolean {
  if (id !== 'keeper_tomas') return true;
  return areaId === WINDCREST ? tomasAtShelter(p) : !tomasAtShelter(p);
}

/** Quest steps the arc drives from a landmark. */
export interface ArcHooks { advance: (line: string, msg?: string) => void; complete: (line: string) => void; toast: (msg: string, kind: 'info' | 'rare') => void; emit: (ev: string) => void }

/** Inspect the journal or the brazier. Returns false for any other spot. */
export function inspectWindcrest(p: P.PlayerData, id: string, h: ArcHooks): boolean {
  if (id === JOURNAL_ID) {
    if (isActive(p, WATCH) && state(p, WATCH).step === 2 && !state(p, WATCH).pending) {
      h.toast('The last entry is short: “Fire low tonight. The stones are restless.”', 'rare');
      h.advance(WATCH, `The Cold Watch: Defeat ${WATCH_LYNXES} Wild Lynxes in Windcrest Ruins.`);
      return true;
    }
    h.toast(isDone(p, WATCH) || tomasAtShelter(p) ? 'The watch journal. Tomas has started a new page.' : 'An old watch journal, its pages stiff with cold.', 'info');
    return true;
  }
  if (id !== BRAZIER_ID) return false;
  if (beaconLit(p)) { h.toast('The beacon burns high. The whole summit is warm.', 'info'); return true; }
  if (isActive(p, STONES) && state(p, STONES).step === 3) {
    p.questFlags ??= {};
    p.questFlags.wc_ember = true;
    h.toast('The core settles into the brazier. A pale ember wakes.', 'rare');
    h.emit('wc-ember');
    h.complete(STONES);
    return true;
  }
  if (isActive(p, ELDER) && state(p, ELDER).step === 3) {
    p.questFlags ??= {};
    p.questFlags.wc_beacon = true;
    h.toast('The beacon roars alight. The gloom lifts from the summit.', 'rare');
    h.emit('wc-beacon');
    h.advance(ELDER, 'The beacon burns. Return to Keeper Tomas at the Watchman’s Shelter.');
    return true;
  }
  h.toast(emberLit(p) ? (elderAwake(p) ? 'The ember is pale. Something on the summit will not let it grow.' : 'A pale ember glows in the old brazier.') : 'A cold iron brazier, black with old soot.', 'info');
  return true;
}

/** The Elder Cairn's quest kill moves the quest straight to the beacon (no walk back first). */
export const KILL_ADVANCE: Record<string, string> = { [`${ELDER}:2`]: 'The Elder Cairn falls still. Relight the beacon.' };

/** One Ancient Relic on the Hero's first Elder Cairn win (dropped on the ground, rare). */
export function firstWinRelic(p: P.PlayerData, monsterId: string): boolean {
  if (monsterId !== 'elder_cairn' || flag(p, 'wc_elder_relic')) return false;
  p.questFlags ??= {};
  p.questFlags.wc_elder_relic = true;
  return true;
}
