/**
 * v0.5.53: Hunter is a skill tree in the Skills window (K), a single path of timed passives taught by Wren:
 * Nature / Elemental / Spiritual Tracking (category drop rate) and Hunter's Luck (bonus drop roll). Meditation (Ila's passive
 * essence) and the separate `T` window are gone. Every rate, bonus and timer below is a constant or a JSON row.
 * A fourth passive tree is planned at `NEXT_TREE_LEVEL`; the Skills window shows its slot.
 */
import { DB, tab, descOf } from '../data/db';
import * as P from './Player';
import { Game } from './GameState';
import * as Q from './Quests';

export interface PassiveNode {
  id: string; tree_id: string; name: string; effect_type: string; effect_per_rank: string;
  max_rank: number; upgrade_time_per_rank?: string | null; status?: string | null;
  notes?: string; desc?: string; description?: string;
}
interface CostRow { node_id: string; rank: number; material_id: string; quantity: number }
export interface Cost { itemId: string; qty: number }
export interface Upgrade { nodeId: string; targetRank: number; startedAt: number; doneAt: number }

const NODES = tab<PassiveNode>('passive_nodes');
const COSTS = tab<CostRow>('passive_costs');

export type TreeId = 'nature' | 'elemental';
/** The Hunter path, in tree order. v0.5.65: + Spiritual Tracking; v0.5.84: + the three hybrid passives; v0.5.89: Hunter's Luck is the root. */
export const HUNTER_NODES = ['hunters_luck', 'nature_eff_drops', 'elemental_eff_drops', 'spiritual_eff_drops', 'light_footed', 'spot_weakness', 'hunters_spirit'];
/**
 * v0.5.89: the Hunter tree. Hunter's Luck is the root; two paths branch from it (the Tracking line and the hybrid passives).
 * A node needs the previous node on its path at rank 1+ to train. Ranks already learned keep working without it (old saves).
 * v0.5.96: Spot Weakness and Hunter's Spirit are standalone (`HUNTER_STANDALONE`); they keep their spots on the bottom row.
 */
export const HUNTER_PREV: Record<string, string> = {
  nature_eff_drops: 'hunters_luck', elemental_eff_drops: 'nature_eff_drops', spiritual_eff_drops: 'elemental_eff_drops',
  light_footed: 'hunters_luck',
};
/** v0.5.96 (#273): standalone nodes: no previous node, no line in; trainable from rank 0 with the tree open and the level gate met. */
export const HUNTER_STANDALONE = ['spot_weakness', 'hunters_spirit'];
/** v0.5.89: the two paths from the root, in order (the panel draws one row each). */
export const HUNTER_PATHS: string[][] = [
  ['nature_eff_drops', 'elemental_eff_drops', 'spiritual_eff_drops'],
  ['light_footed', 'spot_weakness', 'hunters_spirit'],
];
/** v0.5.53: the next passive tree (not built yet) opens its tab at this level. */
export const NEXT_TREE_LEVEL = 15;
/** v0.5.53: ids of the retired Meditation nodes (kept in passive_nodes.json as deprecated; saves are cleaned in migratePassives). */
const MEDITATION_NODES = ['nature_prod', 'elemental_prod'];

const SUB_CAT: Record<string, TreeId | 'spiritual'> = {
  wood: 'nature', hide: 'nature', stone: 'nature',
  earth: 'elemental', fire: 'elemental', ice: 'elemental', lightning: 'elemental',
  holy: 'spiritual', soul: 'spiritual', curse: 'spiritual', arcane: 'spiritual',
};

export function node(id: string): PassiveNode | undefined {
  return NODES.find((n) => n.id === id);
}
export function isLive(id: string): boolean {
  return HUNTER_NODES.includes(id) && (node(id)?.status ?? '') !== 'deprecated';
}
export function liveNodes(): PassiveNode[] {
  return HUNTER_NODES.map((id) => node(id)).filter((n): n is PassiveNode => !!n && isLive(n.id));
}

// ───────────────────────── tuning ─────────────────────────
/** Category material + essence drop rate per rank (Tracking). */
export const TRACKING_PER_RANK = 0.04;
/** Chance per rank of a bonus drop roll on any kill (Hunter's Luck). */
export const LUCK_PER_RANK = 0.02;

/** The quest line that opens the Hunter tree. */
const HUNT_LINE = 'ql_hunt_3';

export interface Unlocks { hunting?: boolean; meditation?: boolean; elemental?: boolean }

/** The Hunter tab opens once Wren's hunt (ql_hunt_3) is done. */
export function hunterUnlocked(p: P.PlayerData): boolean {
  return !!p.passiveUnlock?.hunting || Q.isDone(p, HUNT_LINE);
}
export function nodeUnlocked(p: P.PlayerData, id: string): boolean {
  return isLive(id) && hunterUnlocked(p);
}
/** Why a node can't be trained (for the panel), or null. */
export function lockReason(p: P.PlayerData, id: string): string | null {
  if (!nodeUnlocked(p, id)) return "Finish Wren's hunt at Whisperwood Camp (A Hunter's Start).";
  const prev = prevReason(p, id); // v0.5.89
  if (prev) return prev;
  return P.gateReason(p, gateOf(id)); // v0.5.84
}
/** v0.5.89: "Learn X first" while the previous node on this node's path is untrained, else null. Blocks training only, never a learned rank. */
export function prevReason(p: P.PlayerData, id: string): string | null {
  const prev = HUNTER_PREV[id];
  return prev && rankOf(p, prev) < 1 ? `Learn ${node(prev)?.name ?? prev} first` : null;
}
/** v0.5.84: the level / attribute gate of a Hunter passive (unlock_requirements, target_type "passive"), or null. */
export function gateOf(id: string): P.Gate | null { return P.gateFor('passive', id); }
/** Rank that counts in play: 0 while the tree is closed or the gate is unmet (ranks are kept). */
export function activeRank(p: P.PlayerData, id: string): number {
  return nodeUnlocked(p, id) && P.gateMet(p, gateOf(id)) ? rankOf(p, id) : 0;
}
/** Test console / debug: open the Hunter tree. */
export function unlock(p: P.PlayerData, _what = 'hunting'): string {
  p.passiveUnlock ??= {};
  p.passiveUnlock.hunting = true;
  Game.changed();
  Game.save();
  return 'Unlocked the Hunter tree';
}

/**
 * Old saves: Meditation is gone. Its ranks and the essence-per-hour clock are dropped, an upgrade in progress is refunded,
 * and the Hunter tree opens for anyone who had Hunting (ranks, a Hunting upgrade, ql_hunt_3 or, before v0.5.29, ql_mist).
 * Safe to run on every load.
 */
export function migratePassives(p: P.PlayerData): void {
  const ranks = p.passiveRanks ?? {};
  const up = [p.passiveUpgrade, p.huntUpgrade].filter((x): x is Upgrade => !!x);
  const has = (id: string) => (ranks[id] ?? 0) > 0 || up.some((u) => u.nodeId === id);
  const u: Unlocks = p.passiveUnlock ?? {};
  if (HUNTER_NODES.some(has) || Q.isDone(p, HUNT_LINE)) u.hunting = true;
  // v0.5.29: saves from before the Hunting chain that already met Wren (ql_mist done) keep Hunting. New games carry `hunt_gate` from the start.
  p.questFlags ??= {};
  if (!p.questFlags.hunt_gate) { if (Q.isDone(p, 'ql_mist')) u.hunting = true; p.questFlags.hunt_gate = true; }
  // v0.5.53: an in-progress Meditation upgrade is refunded; a Hunting one in the old shared slot moves to its own.
  if (p.passiveUpgrade) {
    if (MEDITATION_NODES.includes(p.passiveUpgrade.nodeId)) {
      for (const c of nextCost(p.passiveUpgrade.nodeId, p.passiveUpgrade.targetRank)) {
        if (c.itemId === 'copper_coin') p.coins += c.qty; else P.addItem(p, c.itemId, c.qty);
      }
    } else if (!p.huntUpgrade) p.huntUpgrade = p.passiveUpgrade;
    p.passiveUpgrade = undefined;
  }
  for (const id of MEDITATION_NODES) delete ranks[id];
  p.passiveRanks = ranks;
  p.passiveFrac = {};
  p.passiveAt = undefined;
  p.passiveUnlock = { hunting: !!u.hunting };
}

export function upgradeOf(p: P.PlayerData): Upgrade | undefined { return p.huntUpgrade; }

export function rankOf(p: P.PlayerData, id: string): number { return p.passiveRanks?.[id] ?? 0; }

/** v0.2.6: a node whose every rank 1..max lists its own recipe (a Copper row at each rank). No 1.6× scaling. v0.5.84: up to its own max rank (5-rank nodes). */
const EXPLICIT = new Set(
  [...new Set(COSTS.map((r) => r.node_id))].filter((id) =>
    Array.from({ length: node(id)?.max_rank ?? 10 }, (_, i) => i + 1).every((rk) => COSTS.some((r) => r.node_id === id && r.rank === rk && r.material_id === 'copper_coin'))),
);

export function nextCost(id: string, nextRank: number): Cost[] {
  const n = node(id);
  if (!n || nextRank < 1 || nextRank > (n.max_rank ?? 10)) return [];
  if (EXPLICIT.has(id)) return COSTS.filter((r) => r.node_id === id && r.rank === nextRank).map((r) => ({ itemId: r.material_id, qty: r.quantity }));
  const scale = Math.pow(1.6, nextRank - 1);
  const at1 = COSTS.filter((r) => r.node_id === id && r.rank === 1);
  const atRank = COSTS.filter((r) => r.node_id === id && r.rank === nextRank);
  const override = new Set(nextRank === 1 ? [] : atRank.map((r) => r.material_id));
  const out: Cost[] = [];
  for (const row of at1) {
    if (override.has(row.material_id)) continue;
    out.push({ itemId: row.material_id, qty: Math.max(1, Math.round(row.quantity * scale)) });
  }
  if (nextRank > 1) for (const row of atRank) out.push({ itemId: row.material_id, qty: row.quantity });
  return out;
}

function canAfford(p: P.PlayerData, costs: Cost[]): boolean {
  return costs.every((c) => (c.itemId === 'copper_coin' ? p.coins : P.owned(p, c.itemId)) >= c.qty);
}
function pay(p: P.PlayerData, costs: Cost[]): boolean {
  if (!canAfford(p, costs)) return false;
  for (const c of costs) {
    if (c.itemId === 'copper_coin') p.coins -= c.qty;
    else P.removeItem(p, c.itemId, c.qty);
  }
  return true;
}

export function startUpgrade(p: P.PlayerData, id: string, now = Date.now()): string | null {
  settle(p, now, true);
  if (!isLive(id)) return 'Not available yet';
  const why = lockReason(p, id); // v0.5.84: the quest, then the level / attribute gate
  if (why) return why;
  const n = node(id)!;
  settle(p, now, true); // v0.5.65: a legacy timed upgrade from an old save finishes first
  const cur = rankOf(p, id);
  const max = n.max_rank ?? 10;
  if (cur >= max) return 'Already at max rank';
  const costs = nextCost(id, cur + 1);
  if (!costs.length) return 'No cost listed';
  if (!pay(p, costs)) return 'Missing materials';
  // v0.5.65: training is instant: costs are paid, the rank is granted on the spot (no real-time clock).
  p.passiveRanks ??= {};
  p.passiveRanks[id] = cur + 1;
  Game.toast(`${n.name} reached rank ${cur + 1}`, 'rare');
  Game.changed();
  Game.save();
  return null;
}

/** v0.5.65: finish a leftover timed upgrade from an old save at once (nothing waits any more). Safe to call often. */
export function settle(p: P.PlayerData, _now = Date.now(), silent = false): void {
  p.passiveRanks ??= {};
  const up = p.huntUpgrade;
  if (!up) return;
  p.passiveRanks[up.nodeId] = up.targetRank;
  if (!silent) Game.toast(`${node(up.nodeId)?.name ?? up.nodeId} reached rank ${up.targetRank}`, 'rare');
  p.huntUpgrade = undefined;
}

export function setRank(p: P.PlayerData, id: string, rank: number): string {
  if (!isLive(id)) return `Unknown node ${id}`;
  p.passiveRanks ??= {};
  p.passiveRanks[id] = Math.max(0, Math.min(node(id)?.max_rank ?? 10, rank));
  if (p.passiveRanks[id] > 0) unlock(p);
  Game.changed();
  Game.save();
  return `${node(id)?.name ?? id} rank ${p.passiveRanks[id]}`;
}

/** Category of an item for efficiency bonuses, or null. */
export function categoryOf(itemId: string): TreeId | 'spiritual' | null {
  if (itemId === 'nature_essence') return 'nature';
  if (itemId === 'elemental_essence') return 'elemental';
  if (itemId === 'spirit_essence') return 'spiritual';
  const it = DB.items[itemId];
  if (!it) return null;
  const sub = it.subtype_id as string | null;
  if (sub && SUB_CAT[sub]) return SUB_CAT[sub];
  return null;
}

/** Extra drop-rate multiplier from efficiency nodes (1 = no bonus). */
export function dropMulFor(p: P.PlayerData, itemId: string): number {
  const cat = categoryOf(itemId);
  if (!cat) return 1;
  const nid = cat === 'nature' ? 'nature_eff_drops' : cat === 'elemental' ? 'elemental_eff_drops' : 'spiritual_eff_drops'; // v0.5.65
  const r = rankOf(p, nid);
  return 1 + TRACKING_PER_RANK * r;
}

// ───────────── v0.5.84 hybrid passives ─────────────
/** Spot Weakness / Hunter's Spirit: share of floor(stat / 2) added to melee Attack, by rank. */
export const HYBRID_ATK_PCT = [20, 30, 40, 50, 60];
/** Light Footed: % cooldown cut per AGI point, by rank, and its cap. */
export const LIGHT_FOOTED_PER_AGI = [0.2, 0.3, 0.4, 0.5, 0.6];
export const LIGHT_FOOTED_CAP = 15;
const atRank = (t: number[], r: number) => (r > 0 ? t[Math.min(t.length, r) - 1] : 0);

/** Melee Attack added by Spot Weakness (INT) and Hunter's Spirit (SPI). Fractional on purpose: rank 1 at low stats is not rounded away. */
export function meleeAtkBonus(p: P.PlayerData): number {
  return (atRank(HYBRID_ATK_PCT, activeRank(p, 'spot_weakness')) * Math.floor(P.statOf(p, 'INT') / 2)
    + atRank(HYBRID_ATK_PCT, activeRank(p, 'hunters_spirit')) * Math.floor(P.statOf(p, 'SPI') / 2)) / 100;
}
/** Attack for melee hits: basic attacks, Power Strike, Earthbreaker, Searing Slash (not Root Lash or the Spirit strikes). */
export function meleeAttack(p: P.PlayerData): number { return P.attack(p) + meleeAtkBonus(p); }
/** Light Footed: % off every skill and spell cooldown (AGI x rank rate, at most 15%). */
export function cooldownCutPct(p: P.PlayerData): number {
  return Math.min(LIGHT_FOOTED_CAP, atRank(LIGHT_FOOTED_PER_AGI, activeRank(p, 'light_footed')) * Math.max(0, P.statOf(p, 'AGI')));
}

/** Chance (0–1) that a kill gets a bonus drop roll. */
export function luckChance(p: P.PlayerData): number {
  return LUCK_PER_RANK * rankOf(p, 'hunters_luck');
}

export function preview(p: P.PlayerData, id: string): string {
  const n = node(id);
  if (!n) return '';
  const r = rankOf(p, id);
  const max = n.max_rank ?? 10;
  // v0.5.84: the hybrid passives show their number at the player's current stats
  // #227: below the gate, at the gate's stat instead (a locked node used to read "+0 melee attack")
  const g = gateOf(id);
  const stat = (st: P.Stat) => { const v = P.statOf(p, st); return g?.stat === st ? Math.max(v, g.value) : v; };
  const hybrid = (rk: number): string | null => {
    if (n.effect_type === 'cooldown') return `-${fmt(Math.min(LIGHT_FOOTED_CAP, atRank(LIGHT_FOOTED_PER_AGI, rk) * Math.max(0, stat('AGI'))))}% cooldowns`;
    return null;
  };
  // #261 (v0.5.93): Spot Weakness / Hunter's Spirit read as a share of the stat's modifier (the flat number moved to hybridNow)
  if (n.effect_type === 'melee_int' || n.effect_type === 'melee_spi') {
    const st = n.effect_type === 'melee_int' ? 'INT' : 'SPI';
    const share = r >= max ? `${atRank(HYBRID_ATK_PCT, r)}%` : r === 0 ? `${atRank(HYBRID_ATK_PCT, 1)}%` : `${atRank(HYBRID_ATK_PCT, r)}% → ${atRank(HYBRID_ATK_PCT, r + 1)}%`;
    return `Adds ${share} of your ${st} modifier to melee attack`;
  }
  if (hybrid(1) !== null) return r >= max ? hybrid(r)! : r === 0 ? hybrid(1)! : `${hybrid(r)} → ${hybrid(r + 1)!.replace(/ .*/, '')}`;
  const pct = (rk: number) => Math.round((n.effect_type === 'luck' ? LUCK_PER_RANK : TRACKING_PER_RANK) * 100 * rk);
  const what = n.effect_type === 'luck' ? 'bonus roll chance' : 'drop rate';
  return r >= max ? `+${pct(r)}% ${what}` : `+${pct(r)}% → +${pct(r + 1)}% ${what}`;
}

const fmt = (x: number) => String(Math.round(x * 10) / 10);

/** #261 (v0.5.93): the small line under a Spot Weakness / Hunter's Spirit preview: what the share is worth now ('' for other nodes). */
export function hybridNow(p: P.PlayerData, id: string): string {
  const n = node(id);
  if (!n || (n.effect_type !== 'melee_int' && n.effect_type !== 'melee_spi')) return '';
  const rk = activeRank(p, id);
  if (!rk) return '';
  return `Now +${fmt((atRank(HYBRID_ATK_PCT, rk) * Math.floor(P.statOf(p, n.effect_type === 'melee_int' ? 'INT' : 'SPI') / 2)) / 100)} melee attack`;
}

export function flavor(n: PassiveNode): string {
  return descOf(n) || n.desc || n.effect_per_rank;
}
