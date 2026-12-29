/**
 * Data access layer. data/*.json is the source of truth for every tabulated number (edit it directly;
 * `npm run sheet` regenerates the xlsx for sharing). Nothing here hard-codes stats; it only indexes and
 * parses the rows. Derived fields (KV `num`, map `spawns` / `links`) are computed here at load, so a
 * hand-edited row never needs a re-export.
 */
import { gearBuyValue, uniquePremium, magicPremium, upgradeBonus } from './gearValue';

type Row = Record<string, unknown>;
interface TabFile { tab: string; note: string | null; columns: string[]; rows: Row[] }

const files = import.meta.glob('../../data/*.json', { eager: true, import: 'default' }) as Record<string, TabFile>;
const tabs: Record<string, TabFile> = {};
for (const [p, f] of Object.entries(files)) tabs[p.split('/').pop()!.replace('.json', '')] = f;

const firstNumber = (v: unknown): number | null => {
  if (typeof v === 'number') return v;
  const m = String(v ?? '').match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
};
const parseList = (s: unknown, sep: string): Record<string, string> => {
  const out: Record<string, string> = {};
  if (typeof s !== 'string') return out;
  for (const part of s.split(sep)) {
    const m = part.trim().match(/^([a-z_]+)\s*:?\s*(.*)$/);
    if (m && m[1]) out[m[1]] = m[2].trim();
  }
  return out;
};
for (const t of Object.values(tabs)) {
  if (t.columns?.includes('key') && t.columns.includes('value')) for (const r of t.rows) r.num = firstNumber(r.value);
}
if (tabs.map_layout) {
  for (const r of tabs.map_layout.rows) {
    const spawns: Record<string, number> = {};
    for (const part of String(r.spawn_counts ?? '').split(',')) {
      const m = part.trim().match(/^([a-z_]+)\s+(\d+)/);
      if (m) spawns[m[1]] = Number(m[2]);
    }
    r.spawns = spawns;
    r.links = parseList(r.connections, ';');
  }
}

export function tab<T = Row>(name: string): T[] {
  const t = tabs[name];
  if (!t) throw new Error(`Missing data/${name}.json — run npm run export-sheet`);
  return t.rows as T[];
}

export interface ItemDef {
  id: string; name: string; item_type: 'material' | 'gear' | 'currency' | 'misc' | 'consumable';
  subtype_id: string | null; rarity?: 'common' | 'uncommon' | 'rare' | null; sellable_only: boolean; sell_price: number | null; description: string; desc?: string; notes?: string;
}
export interface MonsterDef {
  id: string; name: string; category_id: string; level: number; is_boss: boolean; description: string;
  hp: number; attack: number; defense: number; xp: number; respawn_s: number; aggression: 'passive' | 'aggressive'; zone_id?: string;
  attack_type?: 'melee' | 'ranged' | null;
  attack_min?: number | null; attack_max?: number | null;
  /** Walk/idle/flap multiplier (1 = v0.1.2 rate; Crow is 1, other mobs 0.5). */
  anim_speed?: number | null;
}
export interface DropRow { monster_id: string; item_id: string; drop_rate: number; min_qty: number; max_qty: number; unlock_requirement_id: string | null }
export interface ShopRow { id: string; vendor?: string; item_id: string; role: 'sell' | 'buy'; price: number | null; currency: string; stock: string; notes: string }
export interface GearDef { item_id: string; /** v0.5.91: internal gear level (1-12), never shown */ level: number; slot: string; class_id: string; required_stat: string | null; required_value: number; stat_multiplier: number; defense: number; weapon_damage: number; /** v0.5.27: fixed Magic Attack of wands and staffs (spells only); missing = 0 */ magic_attack?: number; defense_min?: number; defense_max?: number; weapon_damage_min?: number; weapon_damage_max?: number; description?: string; desc?: string; /** v0.5.12: named monster gear, fixed bonuses, never magic. */ unique?: boolean; bonuses?: Partial<Record<UniqueBonus, number>>; /** v0.5.13: synergy + upgrade-material family. */ family?: GearFamily }
export type GearFamily = 'nature' | 'elemental' | 'spiritual'
export type UniqueBonus = 'crit' | 'hp' | 'mp' | 'mpRegen' | 'def' | 'nature' | 'elemental';
export interface SkillDef { id: string; class_id: string; name: string; branch: string; type: 'active' | 'buff' | 'passive'; unlock_stage: string; max_rank: number; per_rank_scaling: string | null; scaling_stat: string | null; damage_multiplier: number | null; duration_s: number | null; mp_cost: number; effect: string; description: string; desc?: string; notes?: string; path_id?: string | null; prev_skill_id?: string | null }
export interface AreaDef { id: string; name: string; level_range: string; monster_ids: string; spawns: Record<string, number>; links: Record<string, string>; notes: string }
export interface KV { key: string; value: unknown; notes: string; num: number | null }

/** A consumable's effect, parsed from notes (and leftover description text). Never shown as flavor. */
export interface ConsumableEffect { travel?: boolean; hp?: number; mp?: number; buff?: { speedPct: number; durationS: number } }

const byId = <T extends { id: string }>(rows: T[]) => Object.fromEntries(rows.map((r) => [r.id, r])) as Record<string, T>;

export const DB = {
  items: byId(tab<ItemDef>('items')),
  monsters: byId(tab<MonsterDef>('monsters')),
  drops: tab<DropRow>('drop_tables'),
  shop: tab<ShopRow>('npc_shop'),
  gear: Object.fromEntries(tab<GearDef>('gear').map((g) => [g.item_id, g])) as Record<string, GearDef>,
  skills: byId(tab<SkillDef>('skills')),
  npcs: byId(tab<NpcDef>('npcs')),
  areas: byId(tab<AreaDef>('map_layout')),
  formulas: Object.fromEntries(tab<KV>('combat_formulas').map((k) => [k.key, k])) as Record<string, KV>,
  rules: Object.fromEntries(tab<KV>('game_rules').map((k) => [k.key, k])) as Record<string, KV>,
};

/** Numeric value of a combat_formulas row. Percent values ("5%") come back as the percent number (5). */
export function f(key: string): number {
  const v = DB.formulas[key]?.num;
  if (v === null || v === undefined) throw new Error(`combat_formulas.${key} has no number`);
  return v;
}

/** v0.2.6: named foes without their own table roll their base mob's table. */
const DROP_BASE: Record<string, string> = { wool_shoulder: 'wool_sheep', bank_cracker: 'burrow_mole', cinderback: 'ember_beetle' };

export function dropsFor(monsterId: string): DropRow[] {
  const id = DROP_BASE[monsterId] ?? monsterId;
  return DB.drops.filter((d) => d.monster_id === id);
}

export function consumableEffect(itemId: string): ConsumableEffect {
  const it = DB.items[itemId];
  const text = [it?.notes, it?.description, it?.desc].filter(Boolean).join(' ');
  const eff: ConsumableEffect = {};
  const hp = text.match(/Restores (\d+) HP/i);
  const mp = text.match(/Restores (\d+) MP/i);
  if (hp) eff.hp = Number(hp[1]);
  if (mp) eff.mp = Number(mp[1]);
  if (/nearest town or camp/i.test(text)) eff.travel = true; // v0.5.33: Town Scroll
  const buff = text.match(/\+(\d+)% move and attack speed for (\d+)/i);
  if (buff) eff.buff = { speedPct: Number(buff[1]), durationS: Number(buff[2]) };
  return eff;
}

/** Rage's numbers are parsed from skills.effect: "+15% damage dealt, +10% damage taken". */
export function buffNumbers(skillId: string): { dealtPct: number; takenPct: number } {
  const e = DB.skills[skillId]?.effect ?? '';
  return {
    dealtPct: Number(e.match(/\+(\d+)% damage dealt/i)?.[1] ?? 0),
    takenPct: Number(e.match(/\+(\d+)% damage taken/i)?.[1] ?? 0),
  };
}

/** v0.5.91: a gear piece's buy value from its gear level (data/gearValue.ts). */
export function gearValue(itemId: string): number | null {
  const g = DB.gear[itemId];
  return g ? gearBuyValue(g) : null;
}
/** A shop row's price; v0.5.91: gear rows without a fixed price use the gear-level value. */
const rowPrice = (s: ShopRow): number | null => s.price ?? gearValue(s.item_id);

/** Shop price of an item if Mara sells it. */
/** v0.5.29: `vendor` picks one shop's row (Mara by default; Bramble has her own rows). Buy-back uses `anyShopPrice` (issue #237). */
export function shopPrice(itemId: string, vendor = 'mara'): number | null {
  const r = DB.shop.find((s) => s.role === 'sell' && s.item_id === itemId && (s.vendor ?? 'mara') === vendor);
  return r ? rowPrice(r) : null;
}

/** Issue #237: what the item costs in any shop (the highest, should two shops ever differ), or null if no shop sells it. */
export function anyShopPrice(itemId: string): number | null {
  let best: number | null = null;
  for (const s of DB.shop) { const v = s.role === 'sell' && s.item_id === itemId ? rowPrice(s) : null; if (v != null) best = Math.max(best ?? 0, v); }
  return best;
}

/**
 * Vendor buy-back price per npc_shop rules:
 * issue #237: anything a shop sells (any vendor) → 50% of its shop price, at every vendor. Otherwise:
 * misc sellable_only → 100% sell_price; consumables → 50% of shop price (or 50% sell_price);
 * v0.5.91: gear → 50% of its buy value (shop price, else the gear-level value), shop-bought or dropped;
 * materials/currency → not bought.
 * Per piece: + an upgrade bonus per step, and a Unique or magic premium, all scaled by gear level.
 */
export function vendorBuyPrice(itemId: string, piece?: { upgrade?: number; magic?: boolean; affixes?: unknown[] }): number | null {
  const base0 = vendorBuyPrice0(itemId);
  const g = DB.gear[itemId];
  if (base0 === null || !piece || !g) return base0;
  const lv = g.level ?? 1;
  const up = (piece.upgrade ?? 0) * upgradeBonus(lv);
  if (g.unique) return base0 + uniquePremium(lv) + up;
  // PR #270 review: a forged magic roll sells for at most its forge Copper (premium capped at the other half)
  const forge = forgeCopper(itemId);
  if (piece.magic) return base0 + Math.min(magicPremium(lv, piece.affixes?.length ?? 1), forge != null ? Math.floor(forge / 2) : Infinity) + up;
  return base0 + up;
}
/** PR #270 review: Copper of Torin's forge recipe for a piece (null if it is not forged). Forged gear never sells for
 *  more than it cost: base sell is capped at half the forge Copper, so forging is never a money loop. */
let forgeCache: Record<string, number> | null = null;
export function forgeCopper(itemId: string): number | null {
  forgeCache ??= Object.fromEntries(tab<{ item_id: string; copper: number }>('forge_recipes').map((r) => [r.item_id, Number(r.copper)]));
  return forgeCache[itemId] ?? null;
}
function vendorBuyPrice0(itemId: string): number | null {
  const it = DB.items[itemId];
  if (!it) return null;
  const shop = anyShopPrice(itemId);
  if (it.item_type === 'gear') {
    const half = Math.max(1, Math.floor((shop ?? gearValue(itemId) ?? 0) * 0.5));
    const forge = forgeCopper(itemId);
    return forge != null ? Math.min(half, Math.max(1, Math.floor(forge / 2))) : half;
  }
  if (shop !== null) return Math.max(1, Math.floor(shop * 0.5));
  if (it.item_type === 'misc' && it.sellable_only) return it.sell_price ?? 0;
  if (it.item_type === 'consumable') return Math.max(1, Math.floor((it.sell_price ?? 0) * 0.5));
  return null;
}

export function xpToNext(level: number): number {
  const row = DB.formulas[`xp_to_next_${level}`];
  if (row?.num) return row.num;
  // v0.5.66: past the last sheet row keep climbing (x1.3 per level) so Lv 15+ never drops below Lv 14's cost.
  const top = DB.formulas['xp_to_next_14']?.num;
  if (level > 14 && top) return Math.round(top * Math.pow(1.3, level - 14));
  // combat_formulas.xp_formula (v0.2.6): levels 1-3 as before; from level 4 twice as many kills.
  return level <= 3 ? Math.round(40 * Math.pow(level, 1.5) + 30 * level) : Math.round(2.5 * (52 * Math.pow(level, 1.5) + 40 * level)); // v0.5.12: x2.5 from Lv4
}

export interface QuestRow { id: string; name: string; giver: string; reward_xp: number | null; reward_coins: number | null; reward_items: string | null; objective: string; desc?: string; notes?: string }
export interface NpcDef { id: string; name: string; role: string; desc: string; notes?: string }
/** Player-facing line. Never returns design notes. */
export function descOf(row: { desc?: string | null; description?: string | null } | undefined): string {
  return (row?.desc || row?.description || '').trim();
}

/** starter_quests row with parsed reward_items ("meadow_dew x3; training_scroll x4"). */
export function quest(id: string) {
  const q = tab<QuestRow>('starter_quests').find((r) => r.id === id);
  if (!q) return null;
  const items: { id: string; qty: number }[] = [];
  for (const part of String(q.reward_items ?? '').split(/[;,]/)) {
    const m = part.trim().match(/^([a-z_]+)\s*x(\d+)$/);
    if (m && DB.items[m[1]]) items.push({ id: m[1], qty: Number(m[2]) });
  }
  return { ...q, items };
}
