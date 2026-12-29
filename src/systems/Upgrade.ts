/**
 * v0.5.13: gear upgrades (+1..+5, Calden) and gear-family synergies. Gains live in data/gear_upgrades.json, synergies in
 * gear_synergies.json; Gear.ts owns the instance. v0.5.93: each piece's costs are generated from its gear level (upgradeRecipe.ts).
 * Upgrades never roll: they add a capped flat bonus on top of the rolled stats (affixes, Unique bonuses
 * and the stat multiplier are untouched).
 */
import { DB, tab, GearFamily } from '../data/db';
import type { GearInstance } from './Gear';
import type { PlayerData } from './Player';
import { equippedGear, owned, removeItem } from './Player';
import { pay, walletCopper } from './currency';
import { STEPS, recipeFor, type StepRow } from './upgradeRecipe';

export type UpgradeStep = StepRow;
export interface Synergy { family: GearFamily; pieces: number; stat: 'hp' | 'mp' | 'mpRegen' | 'nature' | 'elemental'; value: number; label: string }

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

/** v0.5.93: what the next step costs: the piece's generated recipe (Copper, two commons, an uncommon from +3 on Lv 4+ gear,
 *  and Essence: family Essence for Nature / Elemental / Spiritual pieces and Uniques, Monster Essence otherwise).
 *  Silver in the wallet counts, as in shops. */
export function planFor(p: PlayerData, g: GearInstance): Plan | null {
  const to = levelOf(g) + 1;
  if (!stepTo(to) || cannotUpgrade(g)) return null;
  const step = recipeFor(g.itemId).steps.find((s) => s.to === to)!;
  const take: Record<string, number> = {};
  const lines: CostLine[] = [];
  for (const [id, n] of step.lines) {
    if (n <= 0) continue;
    const have = owned(p, id);
    take[id] = (take[id] ?? 0) + n;
    lines.push({ id, name: itemName(id), have, need: n, ok: have >= n });
  }
  const copperOk = walletCopper(p) >= step.copper;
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
  if (!pay(p, plan.copper)) return `Need ${plan.copper} Copper`;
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
