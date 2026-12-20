/**
 * v0.5.13: gear upgrades (+1..+5, Calden) and gear-family synergies. All numbers live in
 * data/gear_upgrades.json, gear_materials.json and gear_synergies.json; Gear.ts owns the instance.
 * Upgrades never roll: they add a capped flat bonus on top of the rolled stats (affixes, Unique bonuses
 * and the stat multiplier are untouched).
 */
import { DB, tab, GearFamily } from '../data/db';
import type { GearInstance } from './Gear';
import type { PlayerData } from './Player';
import { equippedGear, removeItem } from './Player';

export interface UpgradeStep { to_level: number; copper: number; common: number; uncommon: number; rare: number; weapon_damage: number; defense: number }
interface Mat { family: string; tier: 'common' | 'uncommon' | 'rare'; item_id: string; weight: number }
export interface Synergy { family: GearFamily; pieces: number; stat: 'hp' | 'mp' | 'mpRegen' | 'nature' | 'elemental'; value: number; label: string }

const STEPS = tab<UpgradeStep>('gear_upgrades').sort((a, b) => a.to_level - b.to_level);
const MATS = tab<Mat>('gear_materials');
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

const matsOf = (fam: string, tier: string) => MATS.filter((m) => m.family === fam && m.tier === tier);

/** What the next step costs for this piece and which stack items would be spent (uncommons first, so shared Wisp Dust is not double-counted). */
export function planFor(p: PlayerData, g: GearInstance): Plan | null {
  const to = levelOf(g) + 1;
  const step = stepTo(to);
  if (!step || cannotUpgrade(g)) return null;
  const fam = DB.gear[g.itemId].family ?? 'neutral';
  const stock: Record<string, number> = { ...p.inventory };
  const take: Record<string, number> = {};
  const pull = (list: Mat[], need: number): number => {
    let got = 0;
    for (const m of list) {
      if (got >= need) break;
      const k = Math.min(stock[m.item_id] ?? 0, Math.ceil((need - got) / m.weight));
      if (k <= 0) continue;
      stock[m.item_id] -= k; take[m.item_id] = (take[m.item_id] ?? 0) + k; got += k * m.weight;
    }
    return got;
  };
  const commons = [...matsOf(fam, 'common'), ...(fam === 'neutral' ? [] : matsOf('neutral', 'common'))];
  const lines: CostLine[] = [];
  const addLine = (label: string, list: Mat[], need: number, got: number) => {
    if (need <= 0) return;
    const have = got + list.reduce((a, m) => a + Math.floor((stock[m.item_id] ?? 0) * m.weight), 0);
    lines.push({ id: list[0].item_id, name: label, have, need, ok: got >= need });
  };
  const unc = matsOf(fam, 'uncommon'), rare = matsOf(fam, 'rare');
  const gu = step.uncommon ? pull(unc, step.uncommon) : 0;
  const gr = step.rare ? pull(rare, step.rare) : 0;
  const gc = step.common ? pull(commons, step.common) : 0;
  const names = (l: Mat[]) => [...new Set(l.map((m) => DB.items[m.item_id]?.name ?? m.item_id))].join(' / ');
  addLine(`Common: ${names(commons)}`, commons, step.common, gc);
  addLine(`Uncommon: ${names(unc)}`, unc, step.uncommon, gu);
  addLine(`Rare: ${names(rare)}`, rare, step.rare, gr);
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
  if (miss) return `Need more materials (${miss.name.split(':')[0].toLowerCase()})`;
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
