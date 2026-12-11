/**
 * v0.4.1: debug menu support. Put a quest line on a chosen step "as if the Hero had played up to it":
 * the lines it depends on are done (found from the first row's `trigger` text), and the Hero's level
 * meets the line's level trigger. Items a step needs are not handed out.
 */
import type * as P from '../Player';
import { Game } from '../GameState';
import { autoBind, barOf } from '../Bar';
import * as Q from '../Quests';
import { setState } from './state';
import { GRANT_RANK } from './maps';

/** Dependencies the trigger text does not name outright. */
const EXTRA_DEPS: Record<string, string[]> = { ql_magician: ['ql_warrior'] };

export function depsOf(line: string): string[] {
  const trig = Q.rowsOf(line)[0]?.trigger ?? '';
  const named = Q.allLines().filter((l) => l !== line && trig.includes(Q.lineName(l)));
  return [...new Set([...named, ...(EXTRA_DEPS[line] ?? [])])];
}

function finish(p: P.PlayerData, line: string, seen: Set<string>): void {
  if (seen.has(line)) return;
  seen.add(line);
  for (const d of depsOf(line)) finish(p, d, seen);
  raiseLevel(p, line);
  Q.markDone(p, line);
  const skill = Q.rowsOf(line).slice(-1)[0]?.unlock_skill;
  if (skill && GRANT_RANK.has(line) && (p.skillRanks[skill] ?? 0) < 1) { p.skillRanks[skill] = 1; autoBind(barOf(p), skill); }
}

function raiseLevel(p: P.PlayerData, line: string): void {
  const lv = Number(/level (\d+)/.exec(Q.rowsOf(line)[0]?.trigger ?? '')?.[1] ?? 0);
  if (lv > p.level) p.level = lv;
}

/** Set `line` to `step` (1-based). Returns a short message. */
export function jumpToStep(p: P.PlayerData, line: string, step: number): string {
  if (!Q.row(line, step)) return `No step ${step} in ${line}`;
  const seen = new Set([line]);
  for (const d of depsOf(line)) finish(p, d, seen);
  raiseLevel(p, line);
  setState(p, line, { step, done: false, dummyHits: 0 });
  Game.events.emit('quest', line);
  Game.changed();
  return `${Q.lineName(line)}: step ${step}`;
}
