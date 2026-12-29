/**
 * Old-save steps for the Solhaven quests (moved out of Quests.ts `migrateQuests` in v0.5.101). Pure: log, flags and pins only.
 * Each block runs once per save (its flag); new characters start with every flag set (Player.ts), so nothing runs for them.
 */
import type { QuestLog } from './state';

/** v0.5.101 (#274): the five ram and hawk quests that were cut. Finished entries stay in the log (harmless; no row shows them). */
export const CUT_LINES = ['ql_sol_bounty', 'ql_sol_forge', 'ql_pa_road', 'ql_sol_lamps', 'ql_sol_embers'];
/** v0.5.101: the four kept quests whose steps or counts changed. */
const CHANGED_V0596 = ['ql_sol_cloaks', 'ql_pa_hides', 'ql_sol_reagent', 'ql_pa_hawks'];

export interface MigrateSave { questLog?: QuestLog; questFlags: Record<string, boolean>; pins?: string[]; pinSeen?: string[] }

export function migrateSolhaven(p: MigrateSave): void {
  const log = (p.questLog ??= {}), flags = p.questFlags;
  // v0.5.92: the Solhaven quests now hunt Solhaven's own rams and hawks at new levels. A changed line still in progress goes back
  // to being offered (the nook back to undiscovered); finished lines stay finished. Clear the Pilgrim's Road and Hawks over the
  // Ridge kept their hunts, so their progress stays.
  if (!flags.solhaven_v0591) {
    for (const line of ['ql_sol_bounty', 'ql_sol_forge', 'ql_sol_reagent', 'ql_sol_cloaks', 'ql_pa_hides', 'ql_sol_lamps', 'ql_sol_embers', 'ql_sol_nook'])
      if (log[line] && !log[line].done) delete log[line];
    flags.solhaven_v0591 = true;
  }
  // v0.5.101 (#274): nine ram and hawk quests became four. A cut quest in progress disappears (tracker, pins, journal); a changed
  // one in progress goes back to being offered (offerAll re-offers it). Finished quests, an open forge and rewards all stay.
  if (!flags.ridge_v0596) {
    for (const line of [...CUT_LINES, ...CHANGED_V0596]) if (log[line] && !log[line].done) delete log[line];
    const gone = (l: string) => CUT_LINES.includes(l) || (CHANGED_V0596.includes(l) && !log[l]);
    if (p.pins) p.pins = p.pins.filter((l) => !gone(l));
    if (p.pinSeen) p.pinSeen = p.pinSeen.filter((l) => !gone(l));
    flags.ridge_v0596 = true;
  }
}
