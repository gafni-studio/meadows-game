import { PlayerData, newPlayer, maxHp, maxMp, migrateGear, giveStarterGear } from './Player';
import { migrateBar } from './Bar';
import { migrateMaterials } from './migrateMaterials';
import { migrateQuests } from './Quests';
import { settle, migratePassives } from './Passives';
import { DB } from '../data/db';
import { AREA_ALIAS } from '../world/areas';
import { perfEvent } from './Perf';

const KEY = 'meadows.save.v1';
const KEY_PREFIX = 'meadows';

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
    p.skillBar ??= [null, null, null, null];
    p.questLog ??= {};
    p.passiveRanks ??= {};
    p.passiveFrac ??= {};
    migrateMaterials(p); // v0.5.31: Twig/Pebble/... become the merged families
    migrateGear(p);
    giveStarterGear(p); // v0.4.9: once, into empty armour slots
    migrateBar(p);
    migrateQuests(p);
    migratePassives(p); // v0.5.53: drops Meditation (refunds a running upgrade); Hunter unlock from old ranks, ql_hunt_3 and ql_mist
    settle(p, Date.now(), true); // finish a Hunter upgrade that completed while away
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
  localStorage.setItem(KEY, JSON.stringify(p));
  perfEvent('save');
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
