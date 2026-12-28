import { PlayerData, newPlayer, maxHp, maxMp, migrateGear, giveStarterGear, ensureHuntingBag } from './Player';
import { migrateBar } from './Bar';
import { migrateMaterials } from './migrateMaterials';
import { migrateQuests } from './Quests';
import { isDone } from './quests/state';
import { settle, migratePassives } from './Passives';
import { DB } from '../data/db';
import { AREA_ALIAS } from '../world/areas';
import { perfEvent } from './Perf';

const KEY = 'meadows.save.v1';
const KEY_BAK = 'meadows.save.bak';
const KEY_PREFIX = 'meadows';

/** v0.5.54: storage can be full or blocked (quota, private mode); a failed write must never crash autosave or beforeunload. */
function safeSet(key: string, value: string): boolean {
  try { localStorage.setItem(key, value); return true; } catch (e) { console.warn('save write failed', e); return false; }
}

const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d);

/** v0.5.54: NaN / negative vitals and currency from a damaged save; orphan gear (its item left the sheet) is purged. */
export function sanitizeSave(p: PlayerData): void {
  p.coins = Math.floor(num(p.coins, 0));
  p.silver = Math.floor(num(p.silver, 0)); // v0.5.59
  p.xp = Math.floor(num(p.xp, 0));
  p.hp = num(p.hp, 1);
  p.mp = num(p.mp, 0);
  for (const [uid, g] of Object.entries(p.gearItems ?? {})) {
    if (g && DB.gear[g.itemId]) continue;
    for (const s of Object.keys(p.equipment)) if ((p.equipment as Record<string, string>)[s] === uid) delete (p.equipment as Record<string, string>)[s];
    for (const slots of [p.bagSlots, p.storageSlots]) { const i = slots.indexOf(uid); if (i >= 0) slots[i] = null; }
    delete p.gearItems[uid];
  }
  for (const map of [p.inventory, p.storage]) for (const [id, q] of Object.entries(map)) if (!(q > 0) || !Number.isFinite(q)) delete map[id];
  if (p.respawns && typeof p.respawns !== 'object') delete p.respawns;
}

/** Set while a reset is in flight so autosave / beforeunload cannot rewrite the old character. */
let wiping = false;

export function isWiping(): boolean {
  return wiping;
}

export function loadSave(): PlayerData {
  let loaded: PlayerData | null = null;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return newPlayer();
    safeSet(KEY_BAK, raw); // v0.5.54: keep the untouched save before any migration runs
    const base = newPlayer();
    const saved = JSON.parse(raw);
    const p = { ...base, ...saved } as PlayerData;
    loaded = p;
    p.starterGear = !!saved.starterGear; // v0.4.9: an older save has not had its Starter pieces yet
    p.welcomed = saved.welcomed !== false; // v0.5.15: only a brand-new character sees the Welcome notice
    p.cheats = { ...base.cheats, ...(p.cheats ?? {}) };
    p.storage ??= {};
    p.bagSlots ??= [];
    p.storageSlots ??= [];
    p.skillRanks ??= {};
    for (const id of Object.keys(p.skillRanks)) { const mx = DB.skills[id]?.max_rank ?? 5; if (p.skillRanks[id] > mx) p.skillRanks[id] = mx; } // v0.5.75: max rank 5 (no refund)
    p.skillBar ??= [null, null, null, null];
    p.questLog ??= {};
    p.passiveRanks ??= {};
    p.passiveFrac ??= {};
    p.inventory ??= {};
    p.gearItems ??= {};
    p.equipment ??= {};
    migrateMaterials(p); // v0.5.31: Twig/Pebble/... become the merged families
    migrateGear(p);
    sanitizeSave(p);
    giveStarterGear(p); // v0.4.9: once, into empty armour slots
    migrateBar(p);
    migrateQuests(p);
    ensureHuntingBag(p, isDone(p, 'ql_hunt_3')); // v0.5.73: Hunter Path reward for saves that finished it before the bag existed
    migratePassives(p); // v0.5.53: drops Meditation (refunds a running upgrade); Hunter unlock from old ranks, ql_hunt_3 and ql_mist
    settle(p, Date.now(), true); // finish a Hunter upgrade left over in an old save (v0.5.65: training is instant)
    p.area = AREA_ALIAS[p.area] ?? p.area; // v0.3.0: Sunny Pasture / Dirt Banks saves land in the matching half
    if (!DB.areas[p.area]) p.area = 'meadow_town';
    // Drop unknown item ids if the sheet removed them since the save was written.
    for (const id of Object.keys(p.inventory)) if (!DB.items[id]) delete p.inventory[id];
    for (const id of Object.keys(p.storage)) if (!DB.items[id]) delete p.storage[id];
    p.hp = Math.min(Math.max(1, p.hp), maxHp(p));
    p.mp = Math.min(Math.max(0, p.mp), maxMp(p));
    return p;
  } catch (e) {
    // v0.5.14: never swap a valid save for a new player; keep what loaded (the next autosave would overwrite the old data).
    console.error('loadSave failed', e);
    return loaded ?? newPlayer();
  }
}

export function writeSave(p: PlayerData): void {
  if (wiping || !p) return;
  p.savedAt = Date.now();
  if (safeSet(KEY, JSON.stringify(p))) perfEvent('save');
}

/** Clear every meadows.* key (current and any leftover versioned keys) and arm the wipe flag. */
export function clearSave(): void {
  wiping = true;
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(KEY_PREFIX) && k !== 'meadows.audio.v1') keys.push(k);
  }
  for (const k of keys) localStorage.removeItem(k);
}

/** Clear every game key and reload onto a fresh character. Safe against beforeunload autosave. */
export function resetAndReload(): void {
  clearSave();
  location.reload();
}

/** v0.5.42: download the current save as a JSON file (Settings tab). */
export function exportSave(p: PlayerData): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = 'meadows-save.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** v0.5.54: validate an imported save file's text. Returns the parsed save or a short error. */
export function parseImport(text: string): { ok: true; save: Record<string, unknown> } | { ok: false; error: string } {
  let d: unknown;
  try { d = JSON.parse(text); } catch { return { ok: false, error: 'Not a valid save file' }; }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return { ok: false, error: 'Not a valid save file' };
  const o = d as Record<string, unknown>;
  if (typeof o.level !== 'number' || typeof o.area !== 'string' || typeof o.inventory !== 'object' || !o.inventory || typeof o.stats !== 'object' || !o.stats) return { ok: false, error: 'Not a Meadows save' };
  return { ok: true, save: o };
}

/** v0.5.54: replace the current save with an imported one (the old one goes to the backup key), then reload. */
export function importSave(text: string): string | null {
  const r = parseImport(text);
  if (!r.ok) return r.error;
  const old = localStorage.getItem(KEY);
  if (old) safeSet(KEY_BAK, old);
  wiping = true; // stop beforeunload autosave from rewriting the old character over the import
  if (!safeSet(KEY, JSON.stringify(r.save))) { wiping = false; return 'Could not write the save (storage full?)'; }
  location.reload();
  return null;
}
