/**
 * Test/cheat console commands (enabled by DEV_CONSOLE in src/config.ts).
 * Any command that changes the game marks the save as `cheated`.
 */
import { DB, f, xpToNext } from '../data/db';
import { whatDrops, itemsInfo } from './consoleInfo';
import * as Sk from './Skills';
import { whoDrops, isGear, displayName, makeGear } from './Gear';
import { AREAS } from '../world/areas';
import { Game } from './GameState';
import { resetAndReload } from './Save';
import * as P from './Player';
import * as Q from './Quests';
import * as Pa from './Passives';
import { setPerf, resetPerf, perfSummary, perfText, perfSave, perfSelectText } from './Perf';

type Cmd = { usage: string; help: string; run: (args: string[]) => string; cheat?: boolean };

const num = (s: string | undefined, name: string): number => {
  const n = Number(s);
  if (s === undefined || !Number.isFinite(n)) throw new Error(`${name} must be a number`);
  return n;
};
const scene = () => {
  if (!Game.scene) throw new Error('World not ready');
  return Game.scene;
};

/** v0.5.59: `id (Display Name)` for every area, read from map_layout. */
function areaList(): string { return Object.keys(AREAS).map((k) => `${k} (${DB.areas[k]?.name ?? k})`).join(', '); }

export const COMMANDS: Record<string, Cmd> = {
  whodrops: {
    usage: 'whodrops <item>', help: 'List monsters (and area) that drop an item, with chance and qty. Partial names ok.',
    run: ([...parts]) => {
      const q = parts.join(' ');
      if (!q) throw new Error('Usage: whodrops <item id or name>');
      return whoDrops(q);
    },
  },
  whatdrops: {
    usage: 'whatdrops <monster>', help: 'List a monster\'s full drop list with rates and qty. Partial names ok.',
    run: ([...parts]) => whatDrops(parts.join(' ')),
  },
  items: {
    usage: 'items [category]', help: 'List item categories, or the item names in one category.',
    run: ([...parts]) => itemsInfo(parts.join(' ')),
  },
  help: {
    usage: 'help', help: 'List commands',
    run: () => Object.values(COMMANDS).map((c) => `${c.usage.padEnd(24)} ${c.help}`).join('\n'),
  },
  xp: {
    usage: 'xp <n>', help: 'Gain n XP (levels up normally)', cheat: true,
    run: ([n]) => {
      const lv = P.gainXp(Game.player, Math.max(0, Math.floor(num(n, 'n'))));
      if (lv) Game.scene?.levelUpFx(lv);
      Q.onLevel(Game.player);
      return `+${n} XP → level ${Game.player.level}, ${Game.player.xp}/${xpToNext(Game.player.level)}`;
    },
  },
  level: {
    usage: 'level <n>', help: 'Set level (grants/removes ability points per level)', cheat: true,
    run: ([n]) => {
      const p = Game.player;
      const target = Math.max(1, Math.floor(num(n, 'n')));
      const delta = target - p.level;
      p.level = target;
      p.xp = 0;
      p.unspent = Math.max(0, p.unspent + delta * f('player_points_per_level'));
      p.hp = P.maxHp(p); p.mp = P.maxMp(p);
      Q.onLevel(p);
      return `Level ${p.level}, ${p.unspent} unspent points`;
    },
  },
  copper: {
    usage: 'copper <n>', help: 'Add n Copper Coin (negative to remove)', cheat: true,
    run: ([n]) => { Game.player.coins = Math.max(0, Game.player.coins + Math.floor(num(n, 'n'))); return `Copper: ${Game.player.coins}`; },
  },
  item: {
    usage: 'item <id> [qty]', help: 'Add an item by items.id', cheat: true,
    run: ([id, q, flag]) => {
      if (!id || !DB.items[id]) {
        const hits = Object.keys(DB.items).filter((k) => !id || k.includes(id)).slice(0, 12);
        throw new Error(`Unknown item. ${hits.length ? 'Try: ' + hits.join(', ') : ''}`);
      }
      const magic = q === 'magic' || flag === 'magic';
      const qty = q && q !== 'magic' ? Math.max(1, Math.floor(num(q, 'qty'))) : 1;
      if (isGear(id)) {
        const names: string[] = [];
        for (let i = 0; i < qty; i++) {
          const g = makeGear(id, { mode: 'random', magic: magic ? true : undefined });
          P.addGear(Game.player, g);
          names.push(displayName(g));
        }
        return `+${qty} ${names.join(', ')}`;
      }
      P.addItem(Game.player, id, qty);
      Q.onItem(Game.player, id);
      return `+${qty} ${DB.items[id].name}`;
    },
  },
  rank: {
    usage: 'rank <skill> [n]', help: 'Set a skill rank (default +1, 0-10)', cheat: true,
    run: ([id, n]) => {
      const hits = Object.keys(DB.skills).filter((k) => !id || k.includes(id) || DB.skills[k].name.toLowerCase().includes((id ?? '').toLowerCase()));
      if (!id || !DB.skills[id]) throw new Error(`Unknown skill. Try: ${hits.slice(0, 8).join(', ')}`);
      const p = Game.player;
      const cur = Sk.rankOf(p, id);
      const target = n == null ? cur + 1 : Math.max(0, Math.min(DB.skills[id].max_rank ?? 10, Math.floor(num(n, 'n'))));
      p.skillRanks[id] = target;
      if (target >= 1) {
        const bar = Sk.barOf(p);
        if (!bar.includes(id)) { const i = bar.findIndex((x) => !x); if (i >= 0) bar[i] = id; }
        const line = Q.lineOfSkill(id);
        if (line && !Q.isDone(p, line)) Q.markDone(p, line);
      }
      return `${DB.skills[id].name} rank ${target} (${Sk.rankPreview(id, target)})`;
    },
  },
  train: {
    usage: 'train <skill>', help: 'Pay the real cost and train the next rank', cheat: true,
    run: ([id]) => {
      if (!id || !DB.skills[id]) throw new Error('Unknown skill (see rank)');
      const err = Sk.train(Game.player, id);
      if (err) throw new Error(err);
      return `Trained ${DB.skills[id].name} to rank ${Sk.rankOf(Game.player, id)}`;
    },
  },
  hp: {
    usage: 'hp <n>', help: 'Set current HP', cheat: true,
    run: ([n]) => { const p = Game.player; p.hp = Math.max(1, Math.min(P.maxHp(p), num(n, 'n'))); return `HP ${Math.round(p.hp)}/${P.maxHp(p)}`; },
  },
  maxhp: {
    usage: 'maxhp <n>', help: 'Bonus max HP (0 to clear)', cheat: true,
    run: ([n]) => { const p = Game.player; p.cheats.maxHp = Math.floor(num(n, 'n')); p.hp = P.maxHp(p); return `Max HP ${P.maxHp(p)} (bonus ${p.cheats.maxHp})`; },
  },
  atk: {
    usage: 'atk <n>', help: 'Bonus attack (0 to clear)', cheat: true,
    run: ([n]) => { const p = Game.player; p.cheats.atk = Math.floor(num(n, 'n')); return `Attack ${P.attack(p)} (bonus ${p.cheats.atk})`; },
  },
  def: {
    usage: 'def <n>', help: 'Bonus defense (0 to clear)', cheat: true,
    run: ([n]) => { const p = Game.player; p.cheats.def = Math.floor(num(n, 'n')); return `Defense ${P.defense(p)} (bonus ${p.cheats.def})`; },
  },
  attr: {
    usage: 'attr <str|agi|int|vit> <n>', help: 'Set a base attribute (vit = SPI)', cheat: true,
    run: ([k, n]) => {
      const key = ({ str: 'STR', agi: 'AGI', int: 'INT', vit: 'SPI', spi: 'SPI' } as Record<string, P.Stat>)[(k ?? '').toLowerCase()];
      if (!key) throw new Error('Usage: attr <str|agi|int|vit> <n>');
      const p = Game.player;
      p.stats[key] = Math.max(0, Math.floor(num(n, 'n')));
      p.hp = Math.min(p.hp, P.maxHp(p));
      return `${k.toLowerCase()} (${key}) = ${p.stats[key]}`;
    },
  },
  god: {
    usage: 'god', help: 'Toggle invulnerability', cheat: true,
    run: () => { const c = Game.player.cheats; c.god = !c.god; return `God mode ${c.god ? 'ON' : 'OFF'}`; },
  },
  heal: {
    usage: 'heal', help: 'Full HP and MP', cheat: true,
    run: () => { const p = Game.player; p.hp = P.maxHp(p); p.mp = P.maxMp(p); return 'Healed'; },
  },
  kill: {
    usage: 'kill', help: 'Kill all monsters in this area (XP + drops)', cheat: true,
    run: () => {
      const s = scene();
      let n = 0;
      for (const m of s.monsters) if (m.alive) { m.kill(); s.onKill(m); n++; }
      return `Killed ${n}`;
    },
  },
  tp: {
    usage: 'tp <area>', help: `Teleport by id or name (${areaList()})`, cheat: true,
    run: (args) => {
      // v0.5.59: ids and display names come from map_layout, so renamed areas never go stale.
      const a = args.join(' ').toLowerCase().replace(/[’']/g, '');
      const ids = Object.keys(AREAS);
      const norm = (k: string) => (DB.areas[k]?.name ?? '').toLowerCase().replace(/[’']/g, '');
      const area = ids.find((k) => k === a || norm(k) === a) ?? ids.find((k) => a && (k.startsWith(a) || norm(k).startsWith(a)));
      if (!area) throw new Error(`Unknown area. Areas: ${areaList()}`);
      scene().travel(area);
      return `→ ${DB.areas[area]?.name ?? area}`;
    },
  },
  spawn: {
    usage: 'spawn <monsterId> [n]', help: 'Spawn monsters next to you', cheat: true,
    run: ([id, n]) => {
      if (!id || !DB.monsters[id]) throw new Error(`Unknown monster. Try: ${Object.keys(DB.monsters).join(', ')}`);
      const s = scene();
      const count = n ? Math.min(30, Math.max(1, Math.floor(num(n, 'n')))) : 1;
      for (let i = 0; i < count; i++) void s.spawnReady(id, s.player.x + 120 + i * 40);
      return `Spawned ${count} ${DB.monsters[id].name}`;
    },
  },
  droprate: {
    usage: 'droprate <multiplier>', help: 'Multiply all drop chances (1 = normal)', cheat: true,
    run: ([m]) => { const v = Math.max(0, num(m, 'multiplier')); Game.player.cheats.dropMul = v; return `Drop rate ×${v}`; },
  },
  passive: {
    usage: 'passive [list|rank|unlock|finish|wait] [id|hours]', help: 'List or drive the Hunter tree (unlock, rank <id> [n], finish training, wait hours)', cheat: true,
    run: ([op, a, b]) => {
      const p = Game.player;
      Pa.settle(p, Date.now(), true);
      if (!op || op === 'list') {
        const up = p.huntUpgrade;
        return Pa.liveNodes().map((n) => `${n.id}  ${n.name}  r${Pa.rankOf(p, n.id)}`).join('\n')
          + (up ? `\ntraining ${up.nodeId} → r${up.targetRank} in ${Pa.formatDur(Math.max(0, up.doneAt - Date.now()))}` : '');
      }
      if (op === 'unlock') return Pa.unlock(p);
      if (op === 'finish') return Pa.finishUpgrade(p);
      if (op === 'wait') return Pa.waitHours(p, Number(a));
      if (op === 'rank') {
        if (!a) throw new Error('Usage: passive rank <nodeId> [n]');
        return Pa.setRank(p, a, Number(b ?? 1));
      }
      throw new Error('Usage: passive [list|rank|unlock|finish|wait] …');
    },
  },
  quest: {
    usage: 'quest [list|start|step|complete] [line]', help: 'List or drive skill questlines (ql_weight, ql_blood, ql_crack, ql_hot, ql_dirt_path)', cheat: true,
    run: ([op, line]) => {
      const p = Game.player;
      if (!op || op === 'list') {
        return Q.journal(p).map((e) => `${e.line}  ${e.name}  [${e.status}${e.status === 'active' ? ' step ' + e.step : ''}]`).join('\n') || 'No quests.';
      }
      if (!line) throw new Error('Usage: quest start|step|complete <line>');
      if (op === 'start') { Q.start(p, line); return `Started ${Q.lineName(line)}`; }
      if (op === 'step') return Q.cheatComplete(p, line, true);
      if (op === 'complete') return Q.cheatComplete(p, line);
      throw new Error('Usage: quest [list|start|step|complete] [line]');
    },
  },
  perf: {
    usage: 'perf on|off|report|save|copy|reset', help: 'Frame-time collector (off by default; ?perf=1 starts it on). save downloads the full report as a JSON file; copy puts the JSON summary on the clipboard (or shows it selected for Cmd/Ctrl+C)',
    run: ([op]) => {
      if (op === 'on') { setPerf(true); return 'perf on'; }
      if (op === 'off') { setPerf(false); return 'perf off'; }
      if (op === 'reset') { resetPerf(); return 'perf reset'; }
      if (op === 'report' || !op) return perfText();
      if (op === 'save') return `saving ${perfSave()}`;
      if (op === 'copy') {
        const json = JSON.stringify(perfSummary(), null, 2);
        const fallback = () => perfSelectText(json);
        if (navigator.clipboard?.writeText) navigator.clipboard.writeText(json).catch(fallback);
        else fallback();
        return `copied (if the browser allowed it; otherwise the text is shown selected, press Cmd/Ctrl+C):\n${json}`;
      }
      throw new Error('Usage: perf on|off|report|save|copy|reset');
    },
  },
  reset: {
    usage: 'reset', help: 'Erase the save and restart',
    run: () => { resetAndReload(); return 'Save erased, reloading…'; },
  },
};

/** Run one console line. Returns output text; throws on error. */
export function runCommand(line: string): string {
  const [name, ...args] = line.trim().split(/\s+/);
  if (!name) return '';
  const cmd = COMMANDS[name.toLowerCase()];
  if (!cmd) throw new Error(`Unknown command "${name}". Type help.`);
  const out = cmd.run(args);
  if (cmd.cheat) {
    Game.player.cheated = true;
    P.clampVitals(Game.player);
    Game.changed();
    if (name !== 'reset') Game.save();
  }
  return out;
}
