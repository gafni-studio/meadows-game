/**
 * Skill training (v0.2). Costs and unlocks come from the sheet (skill_costs,
 * skills, unlock_requirements, game_rules.skill_unlocks / skill_rank_scaling).
 *
 * v0.2.6: Power Strike, Rage, Earthbreaker, Root Lash, Flame Cleave and Dig In list an exact recipe
 * at every rank. Parked skills still use rank-1 quantities: for rank r > 1, qty = round(rank_1_qty × 1.6^(r-1)).
 * Rare drops are extra milestone costs at ranks 5 and 10 only.
 * v0.2.1: a skill is known once it is at rank 1 (quest grant, or trained). Category
 * skills still scale from rank 2; basic skills scale from rank 1 as before.
 * Damage skills: +N percentage points of the attack multiplier per scaling rank.
 * Buffs / shields: effect × (1 + N% × scaling ranks).
 */
import { DB, SkillDef, tab } from '../data/db';
import { ASSUME } from '../data/assumptions';
import * as P from './Player';
import * as Q from './Quests';
import * as Pa from './Passives';
import { isTwoHanded, TWO_HAND_CD_MUL } from './weaponClass';

export interface Cost { itemId: string; qty: number }
interface CostRow { skill_id: string; rank: number; material_id: string; quantity: number }

const COSTS = tab<CostRow>('skill_costs');

/** Percent-points of scaling per rank, by branch (game_rules.skill_rank_scaling, v0.1.2). */
export const RANK_PCT: Record<string, number> = { basic: 5, nature: 12, elemental: 10, spiritual: 10 };
/** v0.5.90 (issue #251): skills whose per-rank step differs from their branch (Soul Crush 221% +8.5% a rank). */
export const RANK_PCT_BY_SKILL: Record<string, number> = { soul_crush: 8.5 };
const rankPctOf = (s: SkillDef): number => RANK_PCT_BY_SKILL[s.id] ?? RANK_PCT[s.branch] ?? 5;

export function skill(id: string): SkillDef | undefined { return DB.skills[id]; }

const BRANCH_ORDER = ['basic', 'nature', 'elemental', 'spiritual'];
export function skillsFor(classId: string): SkillDef[] {
  return Object.values(DB.skills)
    .filter((s) => s.class_id === classId)
    .sort((a, b) => (BRANCH_ORDER.indexOf(a.branch) - BRANCH_ORDER.indexOf(b.branch)) || (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'active' ? -1 : 1));
}

export function rankOf(p: P.PlayerData, id: string): number { return p.skillRanks[id] ?? 0; }
export function known(p: P.PlayerData, id: string): boolean {
  return !!skill(id) && rankOf(p, id) >= 1;
}
/** v0.5.84: always-on path passive (never on the hotbar). */
export function isPassive(s: SkillDef | undefined): boolean { return s?.type === 'passive'; }

// ───────────── v0.5.84 attribute gates ─────────────
/** The attribute gate of a path skill (unlock_requirements), or null (ungated, or not a path skill). */
export function skillGate(s: SkillDef): P.Gate | null { return s.path_id ? P.gateFor('skill', s.id) : null; }
export function gateOk(p: P.PlayerData, id: string): boolean { const s = skill(id); return !s || P.gateMet(p, skillGate(s)); }
/** Learned and its gate met. A learned skill whose gate is unmet (old save, respec) keeps its ranks but does nothing. */
export function isActive(p: P.PlayerData, id: string): boolean { return known(p, id) && gateOk(p, id); }
/** Rank that counts in play: 0 while the gate is unmet. */
export function activeRank(p: P.PlayerData, id: string): number { return gateOk(p, id) ? rankOf(p, id) : 0; }

/** Fallback by unlock_stage when the skill has no unlock_requirements rows. */
const UNLOCK: Record<string, { level: number; stat: number }> = {
  start: { level: 1, stat: 0 }, early: { level: 3, stat: 5 }, mid: { level: 6, stat: 10 }, late: { level: 8, stat: 15 },
};
interface UnlockRow { target_type: string; target_id: string; requirement_type: string; requirement_id: string | null; requirement_value: number }
const UNLOCK_ROWS = tab<UnlockRow>('unlock_requirements').filter((r) => r.target_type === 'skill');
export function unlockReq(s: SkillDef): { level: number; stat: number } {
  const rows = UNLOCK_ROWS.filter((r) => r.target_id === s.id);
  if (rows.length) {
    let level = 1, stat = 0;
    for (const r of rows) {
      if (r.requirement_type === 'level') level = Number(r.requirement_value) || 1;
      if (r.requirement_type === 'stat') stat = Number(r.requirement_value) || 0;
    }
    return { level, stat };
  }
  return UNLOCK[s.unlock_stage] ?? UNLOCK.start;
}

// ───────────── Paths (v0.2.7) ─────────────
export interface PathDef { id: string; name: string; status: 'live' | 'soon'; description: string }
export const PATHS = tab<PathDef>('paths');
/** The skills of a path in tree order (root first), so keyboard order matches the picture. */
export function pathSkills(pathId: string): SkillDef[] {
  const order = Object.keys(TREE_LAYOUT[pathId]?.nodes ?? {});
  const rank = (id: string) => { const i = order.indexOf(id); return i < 0 ? 999 : i; };
  return Object.values(DB.skills).filter((s) => s.path_id === pathId).sort((a, b) => rank(a.id) - rank(b.id));
}
export function prevOf(s: SkillDef): SkillDef | undefined { return s.prev_skill_id ? DB.skills[s.prev_skill_id] : undefined; }
/** locked = the previous skill (or its quest) is missing; available = can be trained; trained = rank 1+. */
export type NodeState = 'locked' | 'available' | 'trained';
export function nodeState(p: P.PlayerData, s: SkillDef): NodeState {
  if (known(p, s.id)) return 'trained';
  return unlockStatus(p, s).ok ? 'available' : 'locked';
}

export function canSee(p: P.PlayerData, s: SkillDef): boolean {
  if (s.path_id) return true; // every node of a path is on the tree
  if (s.class_id !== p.classId) return false;
  // v0.2.3: quest-gated skills stay hidden until the quest is discovered
  // (active or done). Once visible they stay locked until the quest is finished,
  // then they can be trained at Calden.
  if (Q.skillLockedByQuest(s.id)) {
    const line = Q.lineOfSkill(s.id);
    return !!line && (Q.isActive(p, line) || Q.isDone(p, line));
  }
  const r = unlockReq(s);
  return p.level + 2 >= r.level;
}

export function unlockStatus(p: P.PlayerData, s: SkillDef): { ok: boolean; reason?: string } {
  // v0.2.7: a path skill needs its previous skill at rank 1+ and (where one exists) its quest. No level gate.
  if (s.path_id) {
    const prev = prevOf(s);
    if (prev && !known(p, prev.id)) return { ok: false, reason: `Learn ${prev.name} first` };
  }
  if (Q.skillLockedByQuest(s.id) && !Q.skillQuestDone(p, s.id)) {
    const name = Q.lineName(Q.lineOfSkill(s.id) ?? '');
    return { ok: false, reason: `Complete ${name} first` /* v0.5.96: no key prompt (#273) */ };
  }
  // v0.5.84: attribute gate (allocated points); also blocks further ranks of a learned skill
  if (s.path_id) { const why = P.gateReason(p, skillGate(s)); return why ? { ok: false, reason: why } : { ok: true }; }
  const r = unlockReq(s);
  const main = P.mainStat(p);
  const statName = s.scaling_stat ?? (p.classId === 'warrior' ? 'STR' : 'INT');
  if (p.level < r.level && main < r.stat) return { ok: false, reason: `Needs level ${r.level} and ${r.stat} ${statName}` };
  if (p.level < r.level) return { ok: false, reason: `Needs level ${r.level}` };
  if (main < r.stat) return { ok: false, reason: `Needs ${r.stat} ${statName}` };
  return { ok: true };
}

/** Cost to go from current rank to current+1. Empty at max rank. */
/** v0.2.6: a skill whose every rank 1-5 lists its own recipe (a Copper row at each rank). No 1.6× scaling. */
const EXPLICIT = new Set(
  [...new Set(COSTS.map((r) => r.skill_id))].filter((id) =>
    Array.from({ length: 5 }, (_, i) => i + 1).every((rk) => COSTS.some((r) => r.skill_id === id && r.rank === rk))),
);

export function nextCost(id: string, nextRank: number): Cost[] {
  const s = skill(id);
  if (!s || nextRank < 1 || nextRank > (s.max_rank ?? 5)) return [];
  if (EXPLICIT.has(id)) return COSTS.filter((r) => r.skill_id === id && r.rank === nextRank).map((r) => ({ itemId: r.material_id, qty: r.quantity }));
  const scale = Math.pow(1.6, nextRank - 1);
  const at1 = COSTS.filter((r) => r.skill_id === id && r.rank === 1);
  const atRank = COSTS.filter((r) => r.skill_id === id && r.rank === nextRank);
  const override = new Set(nextRank === 1 ? [] : atRank.map((r) => r.material_id));
  const out: Cost[] = [];
  for (const row of at1) {
    if (override.has(row.material_id)) continue; // exact qty lives on the rank row (e.g. Earthbreaker r2 Root)
    out.push({ itemId: row.material_id, qty: Math.max(1, Math.round(row.quantity * scale)) });
  }
  if (nextRank > 1) for (const row of atRank) out.push({ itemId: row.material_id, qty: row.quantity });
  return out;
}

export function canAfford(p: P.PlayerData, costs: Cost[]): boolean {
  return costs.every((c) => (c.itemId === 'copper_coin' ? p.coins : P.owned(p, c.itemId)) >= c.qty);
}

export function pay(p: P.PlayerData, costs: Cost[]): boolean {
  if (!canAfford(p, costs)) return false;
  for (const c of costs) {
    if (c.itemId === 'copper_coin') p.coins -= c.qty;
    else P.removeItem(p, c.itemId, c.qty);
  }
  return true;
}

/** Train the next rank. Returns an error string, or null on success. */
export function train(p: P.PlayerData, id: string): string | null {
  const s = skill(id);
  if (!s || (!s.path_id && s.class_id !== p.classId)) return 'Unknown skill';
  const cur = rankOf(p, id);
  const max = s.max_rank ?? 5;
  if (cur >= max) return 'Already at max rank';
  const un = unlockStatus(p, s);
  if (!un.ok) return un.reason ?? 'Locked';
  const costs = nextCost(id, cur + 1);
  if (!costs.length) return 'No cost listed';
  if (!pay(p, costs)) return 'Missing materials';
  p.skillRanks[id] = cur + 1;
  // Auto-bind a newly learned skill to the first empty hotbar slot.
  if (cur === 0) autoBind(barOf(p), id);
  Q.tick(p);
  return null;
}

/** How many scaling ranks apply: basic uses rank (0 = base); category uses rank-1 (1 = base). */
export function scalingRanks(s: SkillDef, rank: number): number {
  return s.branch === 'basic' ? rank : Math.max(0, rank - 1);
}

/** Attack multiplier including rank (1.4 = 140%). */
export function damageMul(id: string, rank: number): number {
  const s = skill(id);
  if (!s) return 1;
  // v0.5.90: rounded to 4 places so fractional steps stay exact (2.21 + 3 x 0.085 = 2.465, not 2.4650000000000003)
  return Math.round(((s.damage_multiplier ?? 1) + (rankPctOf(s) / 100) * scalingRanks(s, rank)) * 1e4) / 1e4;
}

/** Buff / shield effects grow as effect × (1 + N% × scaling ranks). */
export function effectScale(id: string, rank: number): number {
  const s = skill(id);
  if (!s) return 1;
  return 1 + ((RANK_PCT[s.branch] ?? 5) / 100) * scalingRanks(s, rank);
}

/** v0.5.75: Rage = +% attack by rank (issue #240: melee hits only — basic attacks, Power Strike, Earthbreaker, Searing Slash), and a fixed -10% defense at every rank (a share of defense, not flat). v0.5.83: 10-18% (was 15-30%). */
export const RAGE_ATK_PCT = [10, 12, 14, 16, 18];
export const RAGE_DEF_PCT = 10;
/** v0.5.75: Dig In = +% defense by rank, and % less knockback while active. v0.5.83: 25-50% (was 15-30%). */
export const DIG_DEF_PCT = [25, 35, 40, 45, 50];
export const DIG_KB_RESIST_PCT = [30, 40, 50, 60, 70];
/** v0.5.75: Mana Shield = a shield on top of HP, % of max MP by rank. */
export const MANA_SHIELD_PCT = [25, 30, 35, 42, 50];
const at = (tab: number[], rank: number): number => tab[Math.min(tab.length, Math.max(1, rank)) - 1];

export function rageNumbers(p: P.PlayerData): { atkPct: number; defPct: number } {
  return { atkPct: at(RAGE_ATK_PCT, rankOf(p, 'rage')), defPct: RAGE_DEF_PCT };
}
export function digInNumbers(p: P.PlayerData): { defPct: number; kbResistPct: number } {
  const r = rankOf(p, 'dig_in');
  return { defPct: at(DIG_DEF_PCT, r), kbResistPct: at(DIG_KB_RESIST_PCT, r) };
}
/** Shield HP granted by Mana Shield: its % of max MP (rounded, at least 1). */
export function manaShieldPct(p: P.PlayerData, rank = rankOf(p, 'mana_shield')): number {
  return at(MANA_SHIELD_PCT, rank);
}
export function manaShieldAmount(p: P.PlayerData): number {
  return Math.max(1, Math.round((P.maxMp(p) * manaShieldPct(p)) / 100));
}

/** Soul Guard shield = 18% of max HP × effect scale. */
export function shieldAmount(p: P.PlayerData): number {
  return Math.round(P.maxHp(p) * 0.18 * effectScale('soul_guard', rankOf(p, 'soul_guard')));
}

import { autoBind, barOf } from './Bar';
export { defaultBar, migrateBar, barOf, isHotbarItem, isHotbarSkill, assignBar, autoBind } from './Bar';

export function cooldownOf(id: string): number { return ASSUME.cooldownMs[id] ?? 2000; }
/** v0.5.84: the cooldown the player actually gets: two-hander x1.28 (v0.5.33), then Light Footed's cut. The HUD uses the same number. */
export function cooldownFor(p: P.PlayerData, id: string): number {
  const w = p.equipment.weapon ? P.inst(p, p.equipment.weapon)?.itemId : undefined;
  return cooldownOf(id) * (isTwoHanded(w) ? TWO_HAND_CD_MUL : 1) * (1 - Pa.cooldownCutPct(p) / 100);
}

/** v0.5.90: a multiplier as a % with at most one decimal (Soul Crush 229.5%). */
export const pctOfMul = (m: number): number => Math.round(m * 1000) / 10;

/** Short summary of the next-rank change, for the preview panel. */
export function rankPreview(id: string, rank: number): string {
  const s = skill(id);
  if (!s) return '';
  const next = rank + 1;
  if (s.damage_multiplier) {
    const a = pctOfMul(damageMul(id, rank));
    const b = pctOfMul(damageMul(id, next));
    // Category skills learn at rank 1 with the base multiplier and only scale from rank 2,
    // so 150% → 150% at 0→1 looked broken. Spell out the first increase instead.
    if (a === b && s.branch !== 'basic') {
      const later = pctOfMul(damageMul(id, Math.max(next, 2)));
      const pct = rankPctOf(s);
      const verb = rank === 0 ? 'Learn at' : `Rank ${rank}:`;
      return `${verb} ${a}% damage · further ranks +${pct}% each (${later}% at rank ${Math.max(next, 2)})`;
    }
    return id === 'thorn_volley' ? `${a}% → ${b}% damage per thorn (×3)` : `${a}% → ${b}% damage`;
  }
  if (id === 'rage') {
    const a = at(RAGE_ATK_PCT, Math.max(1, rank)), b = at(RAGE_ATK_PCT, next);
    return rank >= 5 ? `+${a}% melee attack / -${RAGE_DEF_PCT}% defense (max)` : `+${a}% → +${b}% melee attack · -${RAGE_DEF_PCT}% defense`;
  }
  if (id === 'soul_guard') {
    const k = (hp: number) => Math.round(18 * effectScale('soul_guard', hp));
    return `Shield ${k(rank)}% max HP → ${k(next)}%`;
  }
  if (id === 'dig_in') {
    const a = Math.max(1, rank), b = next;
    const kb = (r: number) => at(DIG_KB_RESIST_PCT, r);
    return rank >= 5 ? `+${at(DIG_DEF_PCT, a)}% defense · ${kb(a)}% less knockback (max)`
      : `+${at(DIG_DEF_PCT, a)}% → +${at(DIG_DEF_PCT, b)}% defense · ${kb(a)}% → ${kb(b)}% less knockback`;
  }
  if (id === 'spirit_flow') {
    const a = spiritFlow(Math.max(1, rank)), b = spiritFlow(next);
    return rank >= 5 ? `MP regen x${a.regenMul.toFixed(1)} · +${a.dmgPct}% spirit damage (max)`
      : `MP regen x${a.regenMul.toFixed(1)} → x${b.regenMul.toFixed(1)} · +${a.dmgPct}% → +${b.dmgPct}% spirit damage`;
  }
  const pp = PATH_PASSIVES.find((x) => x.id === id);
  if (pp) {
    const n = (rk: number) => at(PATH_PASSIVE_PCT, rk);
    return rank >= 5 ? `+${n(5)}% ${pp.branch} damage (max)` : rank === 0 ? `+${n(1)}% ${pp.branch} damage` : `+${n(rank)}% → +${n(next)}% ${pp.branch} damage`;
  }
  if (id === 'mana_shield') {
    const n = (rk: number) => at(MANA_SHIELD_PCT, rk);
    return rank >= 5 ? `Shield ${n(5)}% of max MP (max)` : `${n(Math.max(1, rank))}% of max MP → ${n(next)}%`;
  }
  return s.effect;
}

/** v0.5.84 Spirit Flow: MP regen multiplier and % Spirit-branch damage while active (no MP per kill any more). */
export const SPIRIT_FLOW_REGEN = [1.5, 1.6, 1.7, 1.8, 1.9];
export const SPIRIT_FLOW_DMG_PCT = [15, 16, 17, 18, 20];
export function spiritFlow(rank: number): { regenMul: number; dmgPct: number } {
  return { regenMul: at(SPIRIT_FLOW_REGEN, rank), dmgPct: at(SPIRIT_FLOW_DMG_PCT, rank) };
}

/** v0.5.84 path passives: always on, +% damage to every skill of their branch (any build). */
export const PATH_PASSIVES: { id: string; branch: string }[] = [{ id: 'elementalist', branch: 'elemental' }, { id: 'natures_blessing', branch: 'nature' }];
export const PATH_PASSIVE_PCT = [8, 10, 12, 14, 16]; // issue #240: was 4/6/8/9/10
export function pathPassivePct(p: P.PlayerData, branch: string): number {
  let n = 0;
  for (const x of PATH_PASSIVES) if (x.branch === branch) { const r = activeRank(p, x.id); if (r > 0) n += at(PATH_PASSIVE_PCT, r); }
  return n;
}
/**
 * v0.5.84: every % damage bonus a skill hit gets, by the skill's branch: Unique gear + synergies (schoolDamagePct, v0.5.12),
 * the path passive of that branch, and Spirit Flow for Spirit-branch skills while it is up (`flowOn`).
 */
export function skillDamagePct(p: P.PlayerData, id: string, flowOn: boolean): number {
  const branch = skill(id)?.branch ?? 'basic';
  const flow = flowOn && branch === 'spiritual' && isActive(p, 'spirit_flow') ? spiritFlow(rankOf(p, 'spirit_flow')).dmgPct : 0;
  return P.schoolDamagePct(p, branch) + pathPassivePct(p, branch) + flow;
}

/** Dig In duration in ms (v0.2.5: a flat 60s buff, from skills.duration_s). */
export function digInWindowMs(_p: P.PlayerData): number {
  const s = skill('dig_in');
  return (s?.duration_s ?? 60) * 1000;
}

/**
 * Tree layout per path: column / row of each node, plus the empty "future" slots the design drawing leaves
 * open (not implemented; shown dashed). Rows may be fractional.
 */
export interface TreeNodePos { c: number; r: number }
export interface FutureSlot { c: number; r: number; from: string; label: string; family: 'basic' | 'nature' | 'elemental' | 'spiritual' }
export const TREE_LAYOUT: Record<string, { nodes: Record<string, TreeNodePos>; future: FutureSlot[] }> = {
  warrior: {
    nodes: {
      // v0.5.84: everything moved down half a row so Nature's Blessing gets a row of its own above Searing Slash
      power_strike: { c: 0, r: 2 },
      earthbreaker: { c: 1, r: 1 }, rage: { c: 1, r: 2 },
      natures_blessing: { c: 2, r: 0 },
      flame_cleave: { c: 2, r: 1 }, dig_in: { c: 2, r: 2 },
      // v0.5.34: the Spirit branch (Soul Guard's old empty slot and the slot under it)
      soul_drain: { c: 2, r: 3 }, soul_crush: { c: 3, r: 3 },
    },
    future: [
      { c: 0, r: 3, from: 'power_strike', label: 'later', family: 'basic' },
      { c: 3, r: 1, from: 'flame_cleave', label: 'later', family: 'spiritual' },
    ],
  },
  magician: {
    nodes: {
      magic_bolt: { c: 0, r: 1 },
      mana_shield: { c: 1, r: 1 },
      fire_bolt: { c: 2, r: 0 }, thorn_volley: { c: 2, r: 2 },
      // v0.5.49: Chain Spark follows Fire Bolt; Root Lash takes its old spot after Thorn Volley
      chain_spark: { c: 3, r: 0 },
      // v0.5.39: Root Lash and Spirit Flow moved to the Magician
      spirit_flow: { c: 2, r: 1 }, root_lash: { c: 3, r: 2 },
      // v0.5.84: Elementalist in the free middle slot of the fourth column; v0.5.89: it follows Chain Spark, straight below it
      elementalist: { c: 3, r: 1 },
    },
    future: [
      { c: 4, r: 1, from: 'elementalist', label: 'later', family: 'elemental' }, // v0.5.89: after Elementalist, the end of the elemental chain
      { c: 4, r: 2, from: 'root_lash', label: 'later', family: 'spiritual' },
    ],
  },
};
