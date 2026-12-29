/**
 * v0.5.13: gear upgrades (+1..+5, Calden) and gear-family synergies. All numbers live in
 * data/gear_upgrades.json, gear_materials.json and gear_synergies.json; Gear.ts owns the instance.
 * Upgrades never roll: they add a capped flat bonus on top of the rolled stats (affixes, Unique bonuses
 * and the stat multiplier are untouched).
 */
import { DB, tab, GearFamily } from '../data/db';
import type { GearInstance } from './Gear';
import type { PlayerData } from './Player';
import { equippedGear, owned, removeItem } from './Player';

export interface UpgradeStep { to_level: number; copper: number; mat_a: number; mat_b: number; essence: number; weapon_damage: number; defense: number }
interface PieceMats { item_id: string; mat_a: string; mat_b: string }
export interface Synergy { family: GearFamily; pieces: number; stat: 'hp' | 'mp' | 'mpRegen' | 'nature' | 'elemental'; value: number; label: string }

const STEPS = tab<UpgradeStep>('gear_upgrades').sort((a, b) => a.to_level - b.to_level);
const MATS = Object.fromEntries(tab<PieceMats>('gear_upgrade_mats').map((m) => [m.item_id, m]));
const ESSENCE: Record<string, string> = { nature: 'nature_essence', elemental: 'elemental_essence', spiritual: 'spirit_essence' };
const itemName = (id: string) => DB.items[id]?.name ?? id;
const SYNERGIES = tab<Synergy>('gear_synergies');
export const MAX_UPGRADE = STEPS[STEPS.length - 1].to_level;
export const FAMILY_NAME: Record<string, string> = { nature: 'Nature', elemental: 'Elemental', spiritual: 'Spiritual' };

export const levelOf = (g: GearInstance): number => g.upgrade ?? 0;
export const stepTo = (level: number): UpgradeStep | undefined => STEPS.find((s) => s.to_level === level);

/** Flat weapon damage from upgrades (+1 per level). */
export function weaponBonus(g: GearInstance): number {
  let n = 0;
  for (const s of STEPS) if (s.to_level <= levelOf(g)) n += s.weapon_damage;
  return n;
}
/** Flat defense from upgrades (+1 at +2, +1 at +5). Only armor that had defense. */
export function defenseBonus(g: GearInstance): number {
  if (!(DB.gear[g.itemId]?.defense > 0)) return 0;
  let n = 0;
  for (const s of STEPS) if (s.to_level <= levelOf(g)) n += s.defense;
  return n;
}

/** Why a piece cannot be upgraded, or null. Starter armor (0 defense) never can; weapons always can. */
export function cannotUpgrade(g: GearInstance): string | null {
  const d = DB.gear[g.itemId];
  if (!d) return 'Not gear';
  if (d.slot !== 'weapon' && !(d.defense > 0)) return 'Too plain to improve';
  if (levelOf(g) >= MAX_UPGRADE) return `Already +${MAX_UPGRADE}`;
  return null;
}

export interface CostLine { id: string; name: string; have: number; need: number; ok: boolean }
export interface Plan { to: number; copper: number; copperOk: boolean; lines: CostLine[]; take: Record<string, number>; ok: boolean }

/** v0.5.27: what the next step costs. Like skill upgrades: the piece's own two materials (gear_upgrade_mats) plus Essence
 *  (family Essence for Nature / Elemental / Spiritual pieces and Uniques, Monster Essence otherwise). */
export function planFor(p: PlayerData, g: GearInstance): Plan | null {
  const to = levelOf(g) + 1;
  const step = stepTo(to);
  if (!step || cannotUpgrade(g)) return null;
  const d = DB.gear[g.itemId];
  const mats = MATS[g.itemId];
  const need: [string, number][] = [];
  if (mats) { need.push([mats.mat_a, step.mat_a], [mats.mat_b, step.mat_b]); }
  need.push([ESSENCE[d.family ?? ''] ?? 'monster_essence', step.essence]);
  const take: Record<string, number> = {};
  const lines: CostLine[] = [];
  for (const [id, n] of need) {
    if (n <= 0) continue;
    const have = owned(p, id);
    take[id] = (take[id] ?? 0) + n;
    lines.push({ id, name: itemName(id), have, need: n, ok: have >= n });
  }
  const copperOk = p.coins >= step.copper;
  return { to, copper: step.copper, copperOk, lines, take, ok: copperOk && lines.every((l) => l.ok) };
}

/** Pay and raise the level by one. Returns an error line or null. Always succeeds when affordable. */
export function upgrade(p: PlayerData, uid: string): string | null {
  const g = p.gearItems[uid];
  if (!g) return 'No such gear';
  const why = cannotUpgrade(g);
  if (why) return why;
  const plan = planFor(p, g)!;
  if (!plan.copperOk) return `Need ${plan.copper} Copper`;
  const miss = plan.lines.find((l) => !l.ok);
  if (miss) return `Need more ${miss.name}`;
  p.coins -= plan.copper;
  for (const [id, n] of Object.entries(plan.take)) removeItem(p, id, n);
  g.upgrade = plan.to;
  return null;
}

export interface SynergyState { family: GearFamily; count: number; active?: Synergy; next?: Synergy }
/** Per family with at least one equipped piece: the highest reached tier and the next one. */
export function synergies(p: PlayerData): SynergyState[] {
  const counts: Record<string, number> = {};
  for (const g of equippedGear(p)) { const f = DB.gear[g.itemId]?.family; if (f) counts[f] = (counts[f] ?? 0) + 1; }
  return Object.entries(counts).map(([family, count]) => {
    const tiers = SYNERGIES.filter((s) => s.family === family).sort((a, b) => a.pieces - b.pieces);
    return { family: family as GearFamily, count, active: [...tiers].reverse().find((t) => t.pieces <= count), next: tiers.find((t) => t.pieces > count) };
  });
}
export function synergyBonus(p: PlayerData, stat: Synergy['stat']): number {
  let n = 0;
  for (const s of synergies(p)) if (s.active?.stat === stat) n += s.active.value;
  return n;
}
export function synergyLine(s: SynergyState): string {
  const top = Math.max(...SYNERGIES.filter((x) => x.family === s.family).map((x) => x.pieces));
  const name = FAMILY_NAME[s.family];
  const now = s.active ? s.active.label : 'no bonus yet';
  return `${name} ${Math.min(s.count, top)}/${s.next?.pieces ?? top}: ${now}${s.next ? ` · next (${s.next.pieces}): ${s.next.label}` : ''}`;
}

/**
 * v0.5.69 / #235: a family's set bonus for gear tooltips. A header with the worn pieces as pips ("Nature Set ●○○"),
 * then one line per tier ("② +10 max HP"), greyed until reached. Sets are a tag on ordinary gear, not a rarity.
 */
export function setBonusHtml(p: PlayerData, family: GearFamily): string {
  const tiers = SYNERGIES.filter((s) => s.family === family).sort((a, b) => a.pieces - b.pieces);
  if (!tiers.length) return '';
  const count = synergies(p).find((s) => s.family === family)?.count ?? 0;
  const top = tiers[tiers.length - 1].pieces;
  const have = Math.min(count, top);
  const pips = `<span class="set-pips" title="${have}/${top} worn">${'●'.repeat(have)}${'○'.repeat(top - have)}</span>`;
  const rows = tiers.map((t) => `<span class="set-tier ${t.pieces <= count ? 'set-on' : 'set-off'}"><b class="set-n">${t.pieces}</b> ${t.label}</span>`).join('');
  return `<span class="set-line"><span class="set-head">${FAMILY_NAME[family]} Set ${pips}</span>${rows}</span>`;
}
