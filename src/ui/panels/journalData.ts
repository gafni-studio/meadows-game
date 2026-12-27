/** v0.5.41: pure data for the open-book journal: tabs, counts and zone grouping (no DOM, so tests can run it). */
import { DB } from '../../data/db';
import { AREAS } from '../../world/areas';
import * as Q from '../../systems/Quests';
import type { PlayerData } from '../../systems/Player';

export type JTab = 'active' | 'available' | 'done';
export const JTABS: { id: JTab; label: string }[] = [{ id: 'active', label: 'Active' }, { id: 'available', label: 'Available' }, { id: 'done', label: 'Completed' }];

/** The region a quest belongs to: the first area that holds its giver (Sunfield for the town folk). */
export function zoneOf(line: string): string {
  const giver = Q.rowsOf(line)[0]?.giver;
  const id = giver ? Object.keys(AREAS).find((a) => AREAS[a].npcs.some((n) => n.id === giver)) : undefined;
  return (id && DB.areas[id]?.name) || 'Wanderings';
}

export type JStatus = 'ready' | 'progress' | 'available' | 'done';
export const statusOf = (p: PlayerData, e: Q.JournalEntry): JStatus =>
  e.status === 'done' ? 'done' : e.status === 'available' ? 'available' : Q.readyToTurnIn(p, e.line) ? 'ready' : 'progress';

export const tabOf = (e: Q.JournalEntry): JTab => e.status;

export function tabCounts(entries: Q.JournalEntry[]): Record<JTab, number> {
  const c: Record<JTab, number> = { active: 0, available: 0, done: 0 };
  for (const e of entries) c[tabOf(e)]++;
  return c;
}

export interface ZoneGroup { zone: string; entries: Q.JournalEntry[] }
/** The entries of one tab, grouped by zone (the current zone first, then first-seen order, quests keep their order inside). */
export function groupByZone(entries: Q.JournalEntry[], tab: JTab, here?: string): ZoneGroup[] {
  const groups: ZoneGroup[] = [];
  for (const e of entries.filter((x) => tabOf(x) === tab)) {
    const zone = zoneOf(e.line);
    (groups.find((g) => g.zone === zone) ?? groups[groups.push({ zone, entries: [] }) - 1]).entries.push(e);
  }
  const at = groups.findIndex((g) => g.zone === here); // the player's current zone leads the list
  if (at > 0) groups.unshift(...groups.splice(at, 1));
  return groups;
}

/** Selection order as the list shows it (the arrow keys walk this). */
export const flatLines = (groups: ZoneGroup[]): string[] => groups.flatMap((g) => g.entries.map((e) => e.line));
