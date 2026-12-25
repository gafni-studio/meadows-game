/**
 * v0.5.11: the passive tree is two NPC-taught features, each with its own upgrade slot.
 *   Meditation (Ila):  nature_prod, elemental_prod: passive essence per hour (online + offline, from timestamps).
 *   Hunting (Wren):    nature_eff_drops, elemental_eff_drops (category drop rate), hunters_luck (bonus drop roll).
 * No HP/MP/ATK. Every rate, bonus and timer below is a constant or a JSON row so the long game can be tuned.
 * Spiritual stays parked.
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
export type Feature = 'meditation' | 'hunting';
export const FEATURES: Feature[] = ['meditation', 'hunting'];
export const FEATURE_INFO: Record<Feature, { name: string; npc: string; npcName: string; nodes: string[] }> = {
  meditation: { name: 'Meditation', npc: 'ila', npcName: 'Ila', nodes: ['nature_prod', 'elemental_prod'] },
  hunting: { name: 'Hunting', npc: 'wren', npcName: 'Wren', nodes: ['nature_eff_drops', 'elemental_eff_drops', 'hunters_luck'] },
};

const ESSENCE: Record<string, string> = {
  nature_prod: 'nature_essence',
  elemental_prod: 'elemental_essence',
  spiritual_prod: 'spirit_essence',
};

const SUB_CAT: Record<string, TreeId | 'spiritual'> = {
  wood: 'nature', hide: 'nature', stone: 'nature',
  earth: 'elemental', fire: 'elemental', ice: 'elemental', lightning: 'elemental',
  holy: 'spiritual', soul: 'spiritual', curse: 'spiritual',
};

export function nodesOf(feature: Feature): PassiveNode[] {
  return FEATURE_INFO[feature].nodes.map((id) => node(id)).filter((n): n is PassiveNode => !!n && (n.status ?? '') !== 'deprecated');
}
export function liveNodes(): PassiveNode[] {
  return FEATURES.flatMap((f) => nodesOf(f));
}
export function node(id: string): PassiveNode | undefined {
  return NODES.find((n) => n.id === id);
}
export function isLive(id: string): boolean {
  return FEATURES.some((f) => FEATURE_INFO[f].nodes.includes(id)) && (node(id)?.status ?? '') !== 'deprecated';
}
export function featureOf(id: string): Feature | null {
  return FEATURES.find((f) => FEATURE_INFO[f].nodes.includes(id)) ?? null;
}

// ───────────────────────── tuning ─────────────────────────
/** Essence per hour by rank (index = rank). Rank 0 yields nothing. */
export const RATE_TABLE = [0, 1, 2, 3, 5, 7, 10, 14, 19, 25, 32];
/** Category material + essence drop rate per rank (Tracking). */
export const TRACKING_PER_RANK = 0.04;
/** Chance per rank of a bonus drop roll on any kill (Hunter's Luck). */
export const LUCK_PER_RANK = 0.02;
/** Minutes to finish an upgrade TO rank 1..10 (index 0 = rank 1). Meditation: ~5 min first, long sinks later. */
export const MEDITATION_MINUTES = [5, 10, 20, 40, 75, 120, 180, 300, 480, 720];
export const HUNTING_MINUTES = [10, 20, 40, 75, 120, 180, 300, 480, 720, 1080];

/** The quest lines that open each feature. */
const MED_LINE = 'ql_quiet_work';
/** v0.5.29: Hunting opens when Wren finishes the three-step hunt (it used to open with ql_mist). */
const HUNT_LINE = 'ql_hunt_3';

export interface Unlocks { meditation?: boolean; elemental?: boolean; hunting?: boolean }

/** Meditation opens with Ila's lesson (from the planting step); Elemental when it is turned in; Hunting once Wren's hunt (ql_hunt_3) is done. */
export function unlockedFlags(p: P.PlayerData): Required<Unlocks> {
  const u = p.passiveUnlock ?? {};
  const med = Q.isDone(p, MED_LINE) || (Q.isActive(p, MED_LINE) && Q.state(p, MED_LINE).step >= 2);
  return {
    meditation: !!u.meditation || med,
    elemental: !!u.elemental || Q.isDone(p, MED_LINE),
    hunting: !!u.hunting || Q.isDone(p, HUNT_LINE),
  };
}
export function featureUnlocked(p: P.PlayerData, f: Feature): boolean {
  const u = unlockedFlags(p);
  return f === 'meditation' ? u.meditation : u.hunting;
}
/** Is this node usable now? Elemental Meditation needs the lesson completed. */
export function nodeUnlocked(p: P.PlayerData, id: string): boolean {
  const f = featureOf(id);
  if (!f || !featureUnlocked(p, f)) return false;
  if (id === 'elemental_prod') return unlockedFlags(p).elemental;
  return true;
}
/** Why a node is locked (for the panel), or null. */
export function lockReason(p: P.PlayerData, id: string): string | null {
  if (nodeUnlocked(p, id)) return null;
  const f = featureOf(id);
  if (f === 'hunting') return "Finish Wren's hunt at Whisperwood Camp (A Hunter's Start).";
  if (id === 'elemental_prod' && featureUnlocked(p, 'meditation')) return "Finish Ila's lesson (Roots That Grow).";
  return 'Ila will teach this (Roots That Grow).';
}
/** Test console / debug: open a feature (or 'all'). */
export function unlock(p: P.PlayerData, what: string): string {
  p.passiveUnlock ??= {};
  if (what === 'meditation' || what === 'all') { p.passiveUnlock.meditation = true; p.passiveUnlock.elemental = true; }
  if (what === 'hunting' || what === 'all') p.passiveUnlock.hunting = true;
  if (what === 'elemental') { p.passiveUnlock.meditation = true; p.passiveUnlock.elemental = true; }
  Game.changed();
  Game.save();
  return `Unlocked ${what}`;
}

/** Old saves (v0.5.10 and earlier): any rank opens Meditation, elemental ranks open Elemental, Hunting nodes or a finished ql_mist open Hunting. */
export function migratePassives(p: P.PlayerData): void {
  const ranks = p.passiveRanks ?? {};
  const up = [p.passiveUpgrade, p.huntUpgrade].filter((x): x is Upgrade => !!x);
  const has = (id: string) => (ranks[id] ?? 0) > 0 || up.some((u) => u.nodeId === id);
  const u: Unlocks = p.passiveUnlock ?? {};
  const any = Object.values(ranks).some((r) => r > 0) || up.length > 0;
  if (any) u.meditation = true;
  if (has('elemental_prod') || has('elemental_eff_drops')) u.elemental = true;
  if (has('nature_eff_drops') || has('elemental_eff_drops') || has('hunters_luck') || Q.isDone(p, HUNT_LINE)) u.hunting = true;
  // v0.5.29: saves from before the Hunting chain that already met Wren (ql_mist done) keep Hunting. New games carry `hunt_gate` from the start.
  p.questFlags ??= {};
  if (!p.questFlags.hunt_gate) { if (Q.isDone(p, 'ql_mist')) u.hunting = true; p.questFlags.hunt_gate = true; }
  p.passiveUnlock = u;
  // An in-progress upgrade of a Hunting node moves to the Hunting slot so Meditation is free.
  if (p.passiveUpgrade && featureOf(p.passiveUpgrade.nodeId) === 'hunting' && !p.huntUpgrade) {
    p.huntUpgrade = p.passiveUpgrade;
    p.passiveUpgrade = undefined;
  }
}

/** The slot an upgrade of this node runs in. */
export function slotKey(id: string): 'passiveUpgrade' | 'huntUpgrade' {
  return featureOf(id) === 'hunting' ? 'huntUpgrade' : 'passiveUpgrade';
}
export function upgradeOf(p: P.PlayerData, f: Feature): Upgrade | undefined {
  return f === 'hunting' ? p.huntUpgrade : p.passiveUpgrade;
}

export function rankOf(p: P.PlayerData, id: string): number { return p.passiveRanks?.[id] ?? 0; }

/** Essence / hour at this rank (0 at rank 0). Always a whole number. */
export function rateAt(rank: number): number {
  if (rank < 1) return 0;
  return RATE_TABLE[Math.min(rank, RATE_TABLE.length - 1)];
}
export function rateOf(p: P.PlayerData, id: string): number {
  const n = node(id);
  if (!n || n.effect_type !== 'production') return 0;
  let r = rankOf(p, id);
  // During an upgrade the current rank still produces; the next rank starts at doneAt (handled in settle).
  return rateAt(r);
}

/** Minutes to finish an upgrade TO this rank (Meditation by default). */
export function upgradeMinutes(targetRank: number, nodeId = 'nature_prod'): number {
  if (targetRank < 1) return 0;
  const t = featureOf(nodeId) === 'hunting' ? HUNTING_MINUTES : MEDITATION_MINUTES;
  return t[Math.min(targetRank, t.length) - 1];
}

/** v0.2.6: a node whose every rank 1-10 lists its own recipe (a Copper row at each rank). No 1.6× scaling. */
const EXPLICIT = new Set(
  [...new Set(COSTS.map((r) => r.node_id))].filter((id) =>
    Array.from({ length: 10 }, (_, i) => i + 1).every((rk) => COSTS.some((r) => r.node_id === id && r.rank === rk && r.material_id === 'copper_coin'))),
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
  return costs.every((c) => (c.itemId === 'copper_coin' ? p.coins : (p.inventory[c.itemId] ?? 0)) >= c.qty);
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
  if (!nodeUnlocked(p, id)) return lockReason(p, id) ?? 'Locked';
  const n = node(id)!;
  const slot = slotKey(id);
  const busy = p[slot];
  if (busy) return `Already upgrading ${node(busy.nodeId)?.name ?? busy.nodeId}`;
  const cur = rankOf(p, id);
  const max = n.max_rank ?? 10;
  if (cur >= max) return 'Already at max rank';
  const costs = nextCost(id, cur + 1);
  if (!costs.length) return 'No cost listed';
  if (!pay(p, costs)) return 'Missing materials';
  const ms = upgradeMinutes(cur + 1, id) * 60_000;
  p[slot] = { nodeId: id, targetRank: cur + 1, startedAt: now, doneAt: now + ms };
  Game.toast(`Upgrading ${n.name} to rank ${cur + 1} — ${formatDur(ms)}`, 'info');
  Q.onPassive(p);
  Game.changed();
  Game.save();
  return null;
}

export function formatDur(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m${s % 60 ? ` ${s % 60}s` : ''}`;
  const h = Math.floor(m / 60);
  return `${h}h${m % 60 ? ` ${m % 60}m` : ''}`;
}

function grantEssence(p: P.PlayerData, nodeId: string, hours: number): number {
  const essence = ESSENCE[nodeId];
  const rate = rateAt(rankOf(p, nodeId));
  if (!essence || rate <= 0 || hours <= 0) return 0;
  p.passiveFrac ??= {};
  const frac = (p.passiveFrac[nodeId] ?? 0) + rate * hours;
  const whole = Math.floor(frac + 1e-9);
  p.passiveFrac[nodeId] = frac - whole;
  if (whole > 0) P.addItem(p, essence, whole);
  return whole;
}

/**
 * Apply finished upgrades and accrue production since `passiveAt`.
 * Safe to call often; toasts only when at least one essence is granted (unless silent).
 */
export function settle(p: P.PlayerData, now = Date.now(), silent = false): number {
  p.passiveRanks ??= {};
  p.passiveFrac ??= {};
  let last = p.passiveAt ?? now;
  if (last > now) last = now;
  const got: Record<string, number> = {};
  const bump = (id: string, n: number) => { if (n) got[id] = (got[id] ?? 0) + n; };

  // Finish upgrades in the order they complete; production runs at the old rank until each one lands.
  const done = (['passiveUpgrade', 'huntUpgrade'] as const)
    .map((k) => ({ k, up: p[k] }))
    .filter((x): x is { k: 'passiveUpgrade' | 'huntUpgrade'; up: Upgrade } => !!x.up && x.up.doneAt <= now)
    .sort((x, y) => x.up.doneAt - y.up.doneAt);
  for (const { k, up } of done) {
    if (up.doneAt > last) {
      const hours = (up.doneAt - last) / 3_600_000;
      for (const n of liveNodes()) if (n.effect_type === 'production') bump(n.id, grantEssence(p, n.id, hours));
      last = up.doneAt;
    }
    p.passiveRanks[up.nodeId] = up.targetRank;
    if (!silent) Game.toast(`${node(up.nodeId)?.name ?? up.nodeId} reached rank ${up.targetRank}`, 'rare');
    p[k] = undefined;
  }

  if (now > last) {
    const hours = (now - last) / 3_600_000;
    for (const n of liveNodes()) if (n.effect_type === 'production') bump(n.id, grantEssence(p, n.id, hours));
  }
  p.passiveAt = now;

  const parts: string[] = [];
  let total = 0;
  for (const [id, n] of Object.entries(got)) {
    if (n <= 0) continue;
    total += n;
    const ess = ESSENCE[id];
    parts.push(`${n}× ${DB.items[ess]?.name ?? ess}`);
    if (!silent) Game.toast(`${node(id)?.name ?? id} yielded ${n}× ${DB.items[ess]?.name ?? ess}`, 'loot', ess);
  }
  if (silent && total > 0) {
    p.passiveReport = `While you were away: ${parts.join(', ')}.`;
  }
  return total;
}

/** Finish pending upgrades immediately (cheat / tests). */
export function finishUpgrade(p: P.PlayerData): string {
  const ups = [p.passiveUpgrade, p.huntUpgrade].filter((x): x is Upgrade => !!x);
  if (!ups.length) return 'No upgrade in progress';
  const names = ups.map((u) => node(u.nodeId)?.name ?? 'Node');
  for (const u of ups) u.doneAt = Date.now();
  settle(p);
  Game.changed();
  Game.save();
  return `${names.join(', ')} done`;
}

/** Accrue as if `hours` passed (cheat / tests). Completes upgrades that fall in that window. */
export function waitHours(p: P.PlayerData, hours: number): string {
  const now = Date.now();
  // Shift the clock backward on timestamps so settle sees a gap, including mid-upgrade.
  const shift = hours * 3_600_000;
  if (p.passiveAt != null) p.passiveAt -= shift;
  else p.passiveAt = now - shift;
  for (const up of [p.passiveUpgrade, p.huntUpgrade]) if (up) { up.startedAt -= shift; up.doneAt -= shift; }
  const n = settle(p, now);
  Game.changed();
  Game.save();
  return `Advanced ${hours}h — ${n} essence collected`;
}

export function setRank(p: P.PlayerData, id: string, rank: number): string {
  if (!isLive(id) && !node(id)) return `Unknown node ${id}`;
  p.passiveRanks ??= {};
  p.passiveRanks[id] = Math.max(0, Math.min(node(id)?.max_rank ?? 10, rank));
  const f = featureOf(id);
  if (f && p.passiveRanks[id] > 0) unlock(p, f === 'meditation' && id === 'elemental_prod' ? 'elemental' : f);
  settle(p, Date.now(), true);
  Game.changed();
  Game.save();
  return `${node(id)?.name ?? id} rank ${p.passiveRanks[id]} (${rateAt(p.passiveRanks[id])}/h)`;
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
  if (!cat || cat === 'spiritual') return 1; // spiritual parked
  const nid = cat === 'nature' ? 'nature_eff_drops' : 'elemental_eff_drops';
  const r = rankOf(p, nid);
  return 1 + TRACKING_PER_RANK * r;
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
  if (n.effect_type === 'production') {
    const a = rateAt(r), b = rateAt(r + 1);
    if (r === 0) return `Learn: ${b} essence per hour (none at rank 0)`;
    return r >= max ? `${a}/h` : `${a}/h → ${b}/h`;
  }
  const pct = (rk: number) => Math.round((n.effect_type === 'luck' ? LUCK_PER_RANK : TRACKING_PER_RANK) * 100 * rk);
  const what = n.effect_type === 'luck' ? 'bonus roll chance' : 'drop rate';
  return r >= max ? `+${pct(r)}% ${what}` : `+${pct(r)}% → +${pct(r + 1)}% ${what}`;
}

export function flavor(n: PassiveNode): string {
  return descOf(n) || n.desc || (n.effect_type === 'production'
    ? `Slowly produces ${n.name} while you play or are away. Rank 0 yields nothing.`
    : n.effect_per_rank);
}

export function remainingMs(p: P.PlayerData, now = Date.now(), f: Feature = 'meditation'): number {
  const up = upgradeOf(p, f);
  return up ? Math.max(0, up.doneAt - now) : 0;
}

export function fracToward(p: P.PlayerData, id: string): number {
  return p.passiveFrac?.[id] ?? 0;
}

export function etaNextEssence(p: P.PlayerData, id: string): string | null {
  const rate = rateOf(p, id);
  if (rate <= 0) return null;
  const have = fracToward(p, id);
  const hours = (1 - have) / rate;
  return formatDur(hours * 3_600_000);
}
