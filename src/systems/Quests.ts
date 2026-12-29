/**
 * Quest lines (v0.2.9 rebuild).
 *
 * Text, rewards, gates and unlock skills come from data/skill_quests.json. The mechanics of each step
 * (talk, action, dummy hits, reach, hunt, collect, named kill) live here, keyed by "line:step".
 *
 * New in v0.2.9:
 *  - Welcome to Sunfield: a short intro chain, all in town, with tiny gifts.
 *  - Path of the Warrior / Path of the Magician replace The Weight of a Swing, The Hero's Paths, The Quiet Spell.
 *    Completing one reveals that Path's tree and opens training of its root skill (nothing is granted).
 *  - Quests appear gradually (AUTO_START / TALK_START). Locked quests are invisible.
 *  - NPCs never hand over quest materials. Rewards are small.
 *  - Every completion emits a 'quest-rewards' payload; the HUD plays the completion moment and shows the screen.
 */
import { DB, tab, descOf } from '../data/db';
import { AREAS } from '../world/areas';
import * as P from './Player';
import { Game } from './GameState';
import { playSfx } from './Sfx';
import { isGear, makeGear } from './Gear';
import { autoBind, barOf } from './Bar';
import { state, isDone, isActive, setState } from './quests/state';
import { SPOKES } from './solhaven';
import {
  COLLECT, PREVIEW, KILL, KILL_LINE, HUNT, REACH, DUMMY, DUMMY_MIN_DMG, TALKSTEP, WAIT_ONLY, ACTION, GIFT, AUTO_START, TALK_START, ITEM_START, STEP1_ITEM, GRANT_RANK, PATH_REVEAL, BAG_ADVANCE,
  INSPECT, INSPECT_LEVEL, HUNT_AREA, ALT_GIVER, SECRET_TALK,
} from './quests/maps';

export { state, isDone, isActive };

export interface QuestStepRow {
  id: string; line_id: string; step: number; name: string; desc: string; objective: string;
  notes?: string; trigger?: string | null; gate_level?: number | null; gate_stat?: string | null;
  gate_value?: number | null; reward_xp?: number | null; reward_coins?: number | null;
  reward_items?: string | null; unlock_skill?: string | null; giver?: string | null;
}
export type { QuestState, QuestLog } from './quests/state';
import type { QuestState } from './quests/state';
import { gatherArea } from './quests/items';

const ROWS = tab<QuestStepRow>('skill_quests');
const LINES = [...new Set(ROWS.map((r) => r.line_id))];

const SKILL_LINE: Record<string, string> = {};
for (const r of ROWS) if (r.unlock_skill) SKILL_LINE[r.unlock_skill] = r.line_id;

function huntDone(need: Record<string, number>, kills: Record<string, number> | undefined): boolean {
  return Object.entries(need).every(([id, n]) => (kills?.[id] ?? 0) >= n);
}
function huntLabel(need: Record<string, number>, kills: Record<string, number> | undefined): string {
  return Object.entries(need).map(([id, n]) => `${DB.monsters[id]?.name ?? id} ${Math.min(kills?.[id] ?? 0, n)}/${n}`).join(' · ');
}

/** v0.5.36: does this NPC take this step (its giver, or an ALT_GIVER)? */
function givesTo(r: QuestStepRow, npc: string): boolean {
  return r.giver === npc || !!ALT_GIVER[`${r.line_id}:${r.step}`]?.includes(npc);
}

/** An NPC's short name for toasts ("Return to Wren."). */
function npcName(id: string | null | undefined): string { return (id && DB.npcs[id]?.name) || 'the quest giver'; }

/** v0.3.0: the Whisperwood road opens once Pell has sent the Hero up it (Mist on the North Road, step 2). */
export function roadOpen(p: P.PlayerData): boolean {
  const s = state(p, 'ql_mist');
  return !!s.done || s.step >= 2;
}

// ───────────────────────── rows and state ─────────────────────────
export function rowsOf(line: string): QuestStepRow[] {
  return ROWS.filter((r) => r.line_id === line).sort((a, b) => a.step - b.step);
}
export function row(line: string, step: number): QuestStepRow | undefined {
  return ROWS.find((r) => r.line_id === line && r.step === step);
}
export function lineName(line: string): string { return rowsOf(line)[0]?.name ?? line; }
export function lineOfSkill(skillId: string): string | undefined { return SKILL_LINE[skillId]; }
export function allLines(): string[] { return LINES; }
const lastStep = (line: string) => rowsOf(line).slice(-1)[0]?.step ?? 1;

export function currentRow(p: P.PlayerData, line: string): QuestStepRow | undefined {
  const s = state(p, line);
  return s.done ? undefined : row(line, s.step);
}
export function skillLockedByQuest(skillId: string): boolean { return !!SKILL_LINE[skillId]; }
export function skillQuestDone(p: P.PlayerData, skillId: string): boolean {
  const line = SKILL_LINE[skillId];
  return !line || isDone(p, line);
}

function parseItems(s: string | null | undefined): { id: string; qty: number }[] {
  const out: { id: string; qty: number }[] = [];
  for (const part of String(s ?? '').split(/[;,]/)) {
    const m = part.trim().match(/^([a-z_]+)\s*x(\d+)$/);
    if (m && DB.items[m[1]]) out.push({ id: m[1], qty: Number(m[2]) });
  }
  return out;
}

export function gateOk(p: P.PlayerData, line: string): { ok: boolean; reason?: string } {
  const r = rowsOf(line)[0];
  if (!r) return { ok: true };
  const lv = r.gate_level ?? 0;
  const need = r.gate_value ?? 0;
  const stat = (r.gate_stat as P.Stat | null) ?? null;
  if (lv && p.level < lv && stat && P.statOf(p, stat) < need) return { ok: false, reason: `Needs level ${lv} and ${need} ${stat}` };
  if (lv && p.level < lv) return { ok: false, reason: `Needs level ${lv}` };
  if (stat && need && P.statOf(p, stat) < need) return { ok: false, reason: `Needs ${need} ${stat}` };
  return { ok: true };
}

const hasItem = (p: P.PlayerData, id: string, n = 1) => (p.inventory[id] ?? 0) >= n;
function hasCollect(p: P.PlayerData, need: Record<string, number>): boolean {
  return Object.entries(need).every(([id, n]) => hasItem(p, id, n));
}

// ───────────────────────── start / advance / complete ─────────────────────────
export function start(p: P.PlayerData, line: string, silent = false): boolean {
  const s = state(p, line);
  if (s.done || s.step >= 1) return false;
  setState(p, line, { step: 1, done: false });
  if (!silent) {
    playSfx('quest_accept');
    Game.toast(`Journal: ${lineName(line)} — press J`, 'rare');
    Game.events.emit('quest', line);
    Game.changed();
    Game.saveSoon();
  }
  return true;
}

function advance(p: P.PlayerData, line: string, toastMsg?: string): void {
  const s = state(p, line);
  if (s.done) return;
  if (s.step >= lastStep(line)) { complete(p, line); return; }
  setState(p, line, { ...s, step: s.step + 1, dummyHits: 0 });
  const nxt = row(line, s.step + 1);
  Game.toast(toastMsg ?? (nxt ? `${lineName(line)}: ${nxt.objective}` : 'Quest updated'), 'info');
  Game.events.emit('quest', line);
  Game.changed();
  Game.saveSoon();
  if (line === 'ql_intro') settleIntroPoint(p);
}

function itemRowText(id: string, qty: number): string { return `${qty}× ${DB.items[id]?.name ?? id}`; }

/** A small step gift: given now, shown on the rewards screen. */
function giveGift(p: P.PlayerData, line: string, key: string, fallbackFlavor: string, silent = false): void {
  const g = GIFT[key];
  if (!g) return;
  if (silent) { // v0.5.14: load time. Game is not ready, so no sound or event: just apply the state.
    if (g.coins) p.coins += g.coins;
    for (const [id, n] of Object.entries(g.items ?? {})) P.addItem(p, id, n);
    return;
  }
  const rows: string[] = [];
  if (g.coins) { p.coins += g.coins; rows.push(`${g.coins} Copper`); }
  for (const [id, n] of Object.entries(g.items ?? {})) { P.addItem(p, id, n); rows.push(itemRowText(id, n)); }
  playSfx('pickup');
  Game.events.emit('quest-rewards', { name: lineName(line), title: 'A small gift', flavor: g.flavor ?? fallbackFlavor, rows, final: false });
}

function complete(p: P.PlayerData, line: string): void {
  const s = state(p, line);
  if (s.done) return;
  const last = rowsOf(line).slice(-1)[0];
  setState(p, line, { ...s, done: true });
  if (last?.unlock_skill && GRANT_RANK.has(line)) grantSkill(p, last.unlock_skill);
  const xp = last?.reward_xp ?? 0;
  const coins = last?.reward_coins ?? 0;
  if (xp) {
    const lv = P.gainXp(p, xp);
    if (lv) Game.scene?.levelUpFx(lv);
  }
  if (coins) p.coins += coins;
  const items = parseItems(last?.reward_items);
  const itemRows: string[] = [];
  const cards: RewardIcon[] = [];
  if (xp) cards.push({ label: `${xp} XP` });
  if (coins) cards.push({ id: 'copper_coin', label: `${coins} Copper` });
  for (const it of items) {
    if (isGear(it.id)) {
      // Quest gifts are the exact typical piece (Hide Vest Defense 3, Stone Club damage 16), never magic.
      for (let n = 0; n < it.qty; n++) {
        const g = makeGear(it.id, { mode: 'typical', magic: false });
        P.addGear(p, g);
        const stat = g.weaponDamage > 0 ? `Weapon damage ${g.weaponDamage}` : `Defense ${g.defense}`;
        itemRows.push(`1× ${DB.items[it.id].name} — ${stat}`);
        cards.push({ id: it.id, label: `${DB.items[it.id].name} · ${stat}`, uid: g.uid });
      }
    } else {
      P.addItem(p, it.id, it.qty);
      itemRows.push(itemRowText(it.id, it.qty));
      cards.push({ id: it.id, label: itemRowText(it.id, it.qty) });
    }
  }
  const skillName = last?.unlock_skill ? (DB.skills[last.unlock_skill]?.name ?? last.unlock_skill) : '';
  const got = [
    skillRewardLabel(line, last), xp ? `${xp} XP` : '', coins ? `${coins} Copper` : '',
    ...items.map((it) => `${it.qty}× ${DB.items[it.id].name}`),
  ].filter(Boolean).join(', ');
  Game.toast(`Quest complete: ${lineName(line)} — ${got}`, 'rare');
  Game.events.emit('quest', line);
  Game.events.emit('quest-complete', lineName(line), got);
  playSfx('quest');
  // The rewards screen: XP, Copper, items, then the skill / Path line.
  const rows = [xp ? `${xp} XP` : '', coins ? `${coins} Copper` : '', ...itemRows,
    PATH_REVEAL[line] ?? '',
    skillName ? (GRANT_RANK.has(line) ? `${skillName} rank 1` : `${skillName} training is now open`) : ''].filter(Boolean);
  const done = TALK[`${line}:${lastStep(line)}:done`] ?? TALK[`${line}:${lastStep(line)}:ok`];
  Game.events.emit('quest-rewards', { line, name: lineName(line), flavor: done?.length ? done[done.length - 1] : `${lineName(line)} is done.`, rows, cards: [...cards, ...(skillName ? [{ label: skillName }] : [])], final: true });
  offerAll(p, false);
  Game.changed();
  Game.saveSoon();
}

function grantSkill(p: P.PlayerData, id: string) {
  if ((p.skillRanks[id] ?? 0) < 1) p.skillRanks[id] = 1;
  autoBind(barOf(p), id);
}

function skillRewardLabel(line: string, last: { unlock_skill?: string | null } | undefined): string {
  if (!last?.unlock_skill) return '';
  const name = DB.skills[last.unlock_skill]?.name ?? last.unlock_skill;
  return GRANT_RANK.has(line) ? `${name} rank 1` : `${name} training`;
}

// ───────────────────────── appearing gradually ─────────────────────────
/** Start every quest whose condition now holds. Cheap; called on level, completion and a timer. */
export function offerAll(p: P.PlayerData, silent = false): void {
  for (const line of LINES) {
    if (state(p, line).step >= 1 || isDone(p, line)) continue;
    if (AUTO_START[line]?.(p) && start(p, line, silent) && line !== 'ql_intro' && TALKSTEP.has(`${line}:1`)) {
      setState(p, line, { ...state(p, line), pending: true }); // v0.5.40: offered, not accepted: hidden from tracker / journal until Accept
    }
  }
}
export function onLevel(p: P.PlayerData, silent = false): void { offerAll(p, silent); }

/** The talk-started quest Calden can offer right now, if any. */
export function startableTalk(p: P.PlayerData): string | null {
  for (const line of Object.keys(TALK_START)) {
    if (state(p, line).step === 0 && !isDone(p, line) && TALK_START[line](p)) return line;
  }
  return null;
}

/** Pickup or inspect of a quest-start item. */
export function onItem(p: P.PlayerData, itemId: string, silent = false): void {
  if (itemId === 'cracked_bank_stone') { p.questFlags ??= {}; p.questFlags.stone_seen = true; }
  if (itemId === 'smoldering_scale') { p.questFlags ??= {}; p.questFlags.scale_seen = true; }
  const it = ITEM_START[itemId];
  if (it && it.ok(p)) start(p, it.line, silent);
}

/** Called a few times a second: new quests, and steps that finish when the bag is ready. */
export function tick(p: P.PlayerData): void {
  offerAll(p, false);
  for (const [key, msg] of Object.entries(BAG_ADVANCE)) {
    const [line, step] = key.split(':');
    if (isActive(p, line) && state(p, line).step === Number(step) && hasCollect(p, PREVIEW[key])) advance(p, line, msg);
  }
}

// ───────────────────────── player actions ─────────────────────────
/** v0.5.3: the action the active Welcome-to-Meadow-Town step waits for (`buy_strawberry`, `eat_berry_q`, ...), else undefined. */
export function introAction(p: P.PlayerData): string | undefined {
  return isActive(p, 'ql_intro') ? ACTION[`ql_intro:${state(p, 'ql_intro').step}`] : undefined;
}
/** v0.3.1: Mara's slap after the strawberry purchase (HP). */
export const MARA_SLAP = 18;
/** v0.3.1 / v0.5.24: Mara slaps the Hero so the berry has something to heal; fired by the dialog page with her line. Never lethal, once. */
export function maraSlap(p: P.PlayerData): void {
  if (p.questFlags.mara_slapped) return;
  p.questFlags.mara_slapped = true;
  const dmg = Math.min(MARA_SLAP, Math.max(0, p.hp - 1));
  p.hp -= dmg;
  Game.events.emit('mara-slap', dmg);
}
export function onAction(p: P.PlayerData, action: string, arg?: string | number): void {
  if (!isActive(p, 'ql_intro')) return;
  const s = state(p, 'ql_intro');
  const key = `ql_intro:${s.step}`;
  if (ACTION[key] === 'buy_strawberry' && action === 'buy' && arg === 'strawberry') {
    advance(p, 'ql_intro'); // v0.5.24: the slap now lands with her line when you talk to her (maraSlap)
  } else if (ACTION[key] === 'eat_berry_q' && action === 'eat_berry' && arg === 5) { // v0.5.26: first consumable slot (was 6)
    advance(p, 'ql_intro');
    giveGift(p, 'ql_intro', key, ''); // v0.5.10: Mara's Meadow Dew now comes with the berry
  } else if (ACTION[key] === 'spend_point' && action === 'spend_point') {
    advance(p, 'ql_intro');
    giveGift(p, 'ql_intro', key, '');
  }
}

/**
 * v0.5.14: intro step 7 ("Spend your first ability point") also completes when a point is already spent (the Hero starts
 * with 3 and may spend them early) or none are left. Runs when the step is entered and on load (frees stuck saves).
 */
export function settleIntroPoint(p: P.PlayerData, silent = false): void {
  if (!isActive(p, 'ql_intro')) return;
  const key = `ql_intro:${state(p, 'ql_intro').step}`;
  if (ACTION[key] !== 'spend_point') return;
  const spent = Object.values(p.stats).some((v) => v > 0) || p.unspent <= 0;
  if (!spent) return;
  if (silent) { // load time: no toast, sound, events or save (Game is not ready yet)
    const s = state(p, 'ql_intro');
    if (s.step >= lastStep('ql_intro')) return; // completion has rewards and events; leave it for play
    setState(p, 'ql_intro', { ...s, step: s.step + 1, dummyHits: 0 });
    giveGift(p, 'ql_intro', key, '', true);
    return;
  }
  advance(p, 'ql_intro');
  giveGift(p, 'ql_intro', key, '');
}

/** v0.5.14: true when an active quest step needs this item (shop mark): the intro Strawberry, or a collect/preview item. */
/** v0.5.53: an item that some quest step asks you to bring (shown as "Quest Item" instead of "Junk"). */
export function isQuestItem(itemId: string): boolean {
  return Object.values(COLLECT).some((m) => (m[itemId] ?? 0) > 0);
}

export function questNeedsItem(p: P.PlayerData, itemId: string): boolean {
  if (introAction(p) === 'buy_strawberry' && itemId === 'strawberry') return true;
  return LINES.some((line) => {
    if (!isActive(p, line)) return false;
    const key = `${line}:${state(p, line).step}`;
    return (COLLECT[key]?.[itemId] ?? PREVIEW[key]?.[itemId] ?? 0) > 0;
  });
}

/** E at the practice post: the dummy is only a target (hits are counted in onDummyHit). */
export function interactPost(p: P.PlayerData): string | null {
  if (isActive(p, 'ql_warrior') && state(p, 'ql_warrior').step === 2) return `Three blows, each 15 or more. Weaker ones don't count.`;
  return 'A worn practice post. Calden might ask you to train here.';
}

export function shouldSpawn(p: P.PlayerData, monsterId: string): boolean {
  const k = KILL_LINE[monsterId];
  if (!k) return false;
  const s = state(p, k.line);
  if (!isActive(p, k.line) || s.killed) return false;
  // Bank-Cracker and Cinderback are out in the Banks from the step after the first, so the named foe is visible.
  if (monsterId === 'bank_cracker' || monsterId === 'cinderback') return s.step >= 2 && s.step <= k.step;
  return s.step === k.step;
}

/** v0.5.65: the Hollow Stag has half HP while Antlers in the Mist is active, so the quest fight is brisk. Applied when it spawns. */
export const STAG_QUEST_HP_MUL = 0.5;
export function monsterHpMul(p: P.PlayerData, monsterId: string): number {
  return monsterId === 'hollow_stag' && isActive(p, 'ql_antlers') ? STAG_QUEST_HP_MUL : 1;
}

/** Returns quest items the kill drops on the ground (v0.5.53: Live Ember, Stag's Tine wait for E, with a glow). */
export function onKill(p: P.PlayerData, monsterId: string): string[] {
  const out: string[] = [];
  const k = KILL_LINE[monsterId];
  if (k) {
    const s = state(p, k.line);
    if (isActive(p, k.line) && (s.step === k.step || ((monsterId === 'bank_cracker' || monsterId === 'cinderback') && s.step >= 2 && s.step <= k.step))) {
      setState(p, k.line, { ...s, killed: true });
      if (monsterId === 'cinderback') {
        out.push('live_ember');
        Game.toast('Live Ember — take it to Calden', 'rare', 'live_ember');
      }
      // v0.3.0: the first Hollow Stag kill during Antlers in the Mist always gives its antler.
      if (monsterId === 'hollow_stag') {
        out.push('stag_tine'); // v0.5.53: a quest-only tine; the Hollow Antler material stays on the drop table
        Game.toast('Stag’s Tine — take it to Wren', 'rare', 'stag_tine');
      }
      const giver = npcName(row(k.line, k.step)?.giver);
      if (s.step === k.step) Game.toast(`${DB.monsters[monsterId]?.name ?? monsterId} falls. Return to ${giver}.`, 'info');
      else Game.toast(`${DB.monsters[monsterId]?.name ?? monsterId} falls. ${giver} will want to hear it.`, 'info');
      Game.changed();
      Game.saveSoon();
    }
  }
  for (const line of LINES) {
    if (!isActive(p, line)) continue;
    const s = state(p, line);
    const need = HUNT[`${line}:${s.step}`];
    if (!need || need[monsterId] == null) continue;
    const kills = { ...(s.kills ?? {}) };
    kills[monsterId] = (kills[monsterId] ?? 0) + 1;
    setState(p, line, { ...s, kills });
    if (huntDone(need, kills)) {
      if (s.step === lastStep(line)) {
        Game.toast(COLLECT[`${line}:${s.step}`] && !hasCollect(p, COLLECT[`${line}:${s.step}`])
          ? `Hunt done. Still to gather: ${collectLabel(p, COLLECT[`${line}:${s.step}`])}.` : `Return to ${npcName(row(line, s.step)?.giver)}.`, 'info');
        Game.changed();
        Game.saveSoon();
      } else {
        advance(p, line, line === 'ql_dirt_path' ? 'The path into the Dirt Banks is open. Follow it east.' : line === 'ql_warrior' ? 'The mice are cleared. Return to Calden with 10 Fur.' : line === 'ql_cold_shrine' ? 'The wraiths fall quiet. Return to the Shrine Keeper.' : undefined);
      }
    } else {
      Game.toast(progressOf(p, line, s.step), 'info');
      Game.changed();
      Game.saveSoon();
    }
  }
  return out;
}

/** Reach-a-place checks. */
export function checkPlace(p: P.PlayerData, area: string, xTiles: number): void {
  for (const line of LINES) {
    if (!isActive(p, line)) continue;
    const s = state(p, line);
    const req = REACH[`${line}:${s.step}`];
    if (!req || req.area !== area) continue;
    if (req.xMin != null && xTiles < req.xMin) continue;
    if (req.xMax != null && xTiles > req.xMax) continue;
    advance(p, line);
  }
}

/** Returns false when the hit was nullified as too weak (v0.5.14). */
export function onDummyHit(p: P.PlayerData, dmg: number = DUMMY_MIN_DMG): boolean {
  if (dmg < DUMMY_MIN_DMG && dummyNeeded(p)) { Game.toast('Too weak: 15+ damage counts', 'info'); return false; }
  for (const line of LINES) {
    if (!isActive(p, line)) continue;
    const s = state(p, line);
    const need = DUMMY[`${line}:${s.step}`];
    if (!need) continue;
    const n = (s.dummyHits ?? 0) + 1;
    setState(p, line, { ...s, dummyHits: n });
    Game.toast(`Practice post ${n}/${need}`, 'info');
    if (n >= need) advance(p, line, 'Calden heard that. Return to him.');
    else { Game.changed(); Game.saveSoon(); }
  }
  return true;
}
export function dummyNeeded(p: P.PlayerData): boolean {
  return LINES.some((line) => isActive(p, line) && !!DUMMY[`${line}:${state(p, line).step}`]);
}

/** v0.5.53: one swap at Ila's bench (10 of a common material for 1 of another) finishes her practice step. */
export function onExchange(p: P.PlayerData): void {
  if (isActive(p, 'ql_quiet_work') && state(p, 'ql_quiet_work').step === 2) advance(p, 'ql_quiet_work', 'The swap is made. Return to Ila.');
}

// ───────────────────────── conversations ─────────────────────────
export interface TalkResult {
  speaker: string;
  pages: string[];
  onFinish?: () => void;
  /** v0.5.24: runs the first time page `i` is shown. */
  onPage?: (i: number) => void;
  /** v0.5.40: speaking NPC id (portrait), the quest line this talk starts / advances, and whether it ends in an Accept / Not now card. */
  npc?: string;
  line?: string;
  offer?: boolean;
  /** v0.5.40: this talk completes the quest line (a turn-in). */
  turnin?: boolean;
}
function speakerOf(npc: string): string {
  return DB.npcs[npc === 'chest' ? 'mara' : npc]?.name ?? npc;
}
function say(npc: string, pages: string[], onFinish?: () => void): TalkResult {
  return { speaker: speakerOf(npc), npc: npc === 'chest' ? 'mara' : npc, pages, onFinish };
}
/** v0.5.40: one reward on a card: an item icon (or none for XP / skills) and its label; `uid` marks gear that can be equipped. */
export interface RewardIcon { id?: string; label: string; uid?: string }
export interface OfferCard { name: string; desc: string; objective: string; where: string; rewards: RewardIcon[] }
/** v0.5.40: what the Quest Offer card shows for a line: the next objective, who to report to, and the final reward. */
export function offerCard(p: P.PlayerData, line: string): OfferCard {
  const s = state(p, line);
  const last = rowsOf(line).slice(-1)[0];
  const obj = row(line, s.step === 0 ? 1 : s.step + 1) ?? row(line, 1);
  const giver = last?.giver ? speakerOf(last.giver) : '';
  const rewards: RewardIcon[] = [];
  if (last?.reward_xp) rewards.push({ label: `${last.reward_xp} XP` });
  if (last?.reward_coins) rewards.push({ id: 'copper_coin', label: `${last.reward_coins} Copper` });
  for (const it of parseItems(last?.reward_items)) rewards.push({ id: it.id, label: `${it.qty}× ${DB.items[it.id]?.name ?? it.id}` });
  if (last?.unlock_skill) rewards.push({ label: DB.skills[last.unlock_skill]?.name ?? last.unlock_skill });
  return { name: lineName(line), desc: rowsOf(line)[0]?.desc ?? '', objective: obj?.objective ?? '', where: giver ? `Report to ${giver}` : '', rewards };
}

/** Short, spoken lines: one thought per page. Each NPC has one voice (Pell warm, Mara dry, Calden gruff, Ila growing, Tamsin counting). */
/** Every conversation lives in data/quest_dialogue.json (key "line:step:kind" → pages). */
const TALK: Record<string, string[]> = Object.fromEntries(tab<{ key: string; lines: string[] }>('quest_dialogue').map((r) => [r.key, r.lines]));


/** The lines of a conversation for this step; the last step of a line uses its `done` lines. */
function linesFor(line: string, step: number): string[] {
  const key = `${line}:${step}`;
  const last = step === lastStep(line);
  return (last ? TALK[`${key}:done`] : undefined) ?? TALK[`${key}:ok`] ?? TALK[`${key}:done`] ?? [row(line, step)?.objective ?? '…'];
}

/** A talk step finishes: its gift, then the next step (or the completion). */
function finishTalkStep(p: P.PlayerData, line: string, step: number, pages: string[]): void {
  const key = `${line}:${step}`;
  const last = step === lastStep(line);
  if (state(p, line).pending) { const { pending: _p, ...rest } = state(p, line); setState(p, line, rest); }
  if (last) { complete(p, line); return; }
  advance(p, line);
  giveGift(p, line, key, pages[pages.length - 1] ?? '');
}

/** Talk to an NPC. Returns the conversation, or null if they have nothing quest-related to say. */
export function talk(p: P.PlayerData, npc: string): TalkResult | null {
  // v0.5.54: Hot Edge softlock: Cinderback is down but the Live Ember was dropped / sold / lost, so Calden hands over a new one.
  if (npc === 'calden' && isActive(p, 'ql_hot') && state(p, 'ql_hot').step === 3 && state(p, 'ql_hot').killed && !hasItem(p, 'live_ember')) {
    P.addItem(p, 'live_ember', 1);
    Game.toast('Calden gives you a new Live Ember', 'info', 'live_ember');
  }
  // v0.5.36: a secret quest opens in conversation (no marker before): Wren or Ila, with the Antler Crown or trained Hunter passives.
  const secret = secretOffer(p, npc);
  if (secret) return { ...say(npc, TALK[`${secret}:0:start:${npc}`] ?? TALK[`${secret}:0:start`], () => start(p, secret)), offer: true, line: secret };
  // Calden offers a talk-started quest (The Cracked Stone, Ember in the Scale) when nothing is ready to turn in.
  const offer = npc === 'calden' ? startableTalk(p) : null;
  if (offer && markerFor(p, npc) !== '?') {
    const item = STEP1_ITEM[offer];
    const ready = hasItem(p, item) && gateOk(p, offer).ok;
    const pages = [...TALK[`${offer}:0:start`]];
    if (ready) pages.push(...TALK[`${offer}:1:ok`]);
    else if (hasItem(p, item)) pages.push(...TALK[`${offer}:1:gate`]);
    return { ...say(npc, pages, () => {
      start(p, offer);
      if (ready) { P.removeItem(p, item, 1); advance(p, offer); }
    }), offer: true, line: offer };
  }
  // v0.3.0: an NPC with several quests (Pell, Wren) leads with the one that moves forward; a "not yet" only
  // when nothing else is ready.
  let wait: TalkResult | null = null;
  for (const line of LINES) {
    const r = talkLine(p, npc, line);
    if (r) { r.line ??= line; if (r.onFinish && state(p, line).step === lastStep(line)) r.turnin = true; } // v0.5.40: for the choice menu
    if (r?.onFinish) return r;
    wait ??= r;
  }
  return wait;
}

/** The conversation one quest line offers with this NPC right now (null: none). */
function talkLine(p: P.PlayerData, npc: string, line: string): TalkResult | null {
  {
    if (!isActive(p, line)) return null;
    const s = state(p, line);
    const r = row(line, s.step);
    if (!r || !givesTo(r, npc)) return null;
    const key = `${line}:${s.step}`;
    const last = s.step === lastStep(line);

    if (TALKSTEP.has(key)) {
      const pages = linesFor(line, s.step);
      const r = say(npc, pages, () => finishTalkStep(p, line, s.step, pages));
      r.line = line;
      if (s.step === 1 && line !== 'ql_intro') r.offer = true; // v0.5.40: the giver's first talk ends in the Quest Offer card
      const slapAt = line === 'ql_intro' ? pages.findIndex((t) => /wiping your boots/.test(t)) : -1;
      if (slapAt >= 0) r.onPage = (i) => { if (i === slapAt) maraSlap(p); };
      return r;
    }

    // The talk-started quests' first step: bring the item (consumed) once the gate is met.
    if (s.step === 1 && STEP1_ITEM[line]) {
      const item = STEP1_ITEM[line];
      if (!hasItem(p, item)) return say(npc, TALK[`${line}:1:need`]);
      if (!gateOk(p, line).ok) return say(npc, TALK[`${line}:1:gate`]);
      return say(npc, TALK[`${line}:1:ok:${npc}`] ?? TALK[`${line}:1:ok`], () => { P.removeItem(p, item, 1); advance(p, line); }); // v0.5.36: per-NPC page
    }

    const hunt = HUNT[key];
    if (hunt) {
      if (!huntDone(hunt, s.kills)) return say(npc, TALK[`${key}:wait`] || [`Still short. ${huntLabel(hunt, s.kills)}.`]);
      // v0.3.0: a hunt can also ask for items, turned in (consumed) with it.
      const bring = COLLECT[key];
      if (bring && !hasCollect(p, bring)) return say(npc, TALK[`${key}:wait`] ?? [`Bring me ${collectLabel(p, bring)}.`]);
      const take = () => { for (const [id, n] of Object.entries(bring ?? {})) P.removeItem(p, id, n); };
      if (last) return say(npc, linesFor(line, s.step), () => { take(); complete(p, line); });
      return say(npc, TALK[`${key}:ok`] ?? ['That will do.'], () => advance(p, line));
    }

    if (WAIT_ONLY.has(key)) return say(npc, TALK[`${key}:wait`]); // v0.5.74: before COLLECT, so a step used up at a landmark is not turned in here

    const need = COLLECT[key];
    if (need) {
      if (KILL[key] && !s.killed) return say(npc, TALK[`${key}:wait`] ?? [`You still have to face ${DB.monsters[KILL[key]]?.name ?? 'the named foe'}.`]);
      if (!hasCollect(p, need)) return say(npc, TALK[`${key}:wait`] ?? [`Bring me ${collectLabel(p, need)}.`]);
      const finish = () => {
        for (const [id, n] of Object.entries(need)) P.removeItem(p, id, n);
        if (last) complete(p, line); else advance(p, line);
      };
      return say(npc, linesFor(line, s.step), finish);
    }

    if (KILL[key]) {
      if (!s.killed) return say(npc, TALK[`${key}:wait`] ?? [`You still have to face ${DB.monsters[KILL[key]]?.name}.`]);
      if (last) return say(npc, linesFor(line, s.step), () => complete(p, line));
      return say(npc, TALK[`${key}:ok`] ?? ['Well fought.'], () => advance(p, line));
    }

  }
  return null;
}

/** A few lore lines when an NPC has no quest to advance. */
/** v0.5.27: Ila's Exchange (and her lessons) open at this level; Calden is the early guide until then. */
export const EXCHANGE_LEVEL = 5;

export function greeting(npc: string): TalkResult | null {
  if (npc === 'ila') {
    return say('ila', ['Not yet. My bench is for those who have seen a little more of the world.', "Come back once you’re strong enough. Calden will see to you until then."]);
  }
  if (npc === 'tamsin') {
    return say('tamsin', [
      'Mm. One, two, three. Sorry, counting. It helps.',
      'Four numbers hold you up. STR is the arm: heavier blows. INT is the mind: stronger spells and a deeper well of mana.',
      'AGI is the feet: quicker, harder to catch. SPI is the quiet: it steadies the spirit and the mending. A little of each, until you know which you are.',
      'The Magician’s Path throws things from far away and spends a great deal of mana doing it. Come back once you can swing a blade.',
    ]);
  }
  if (npc === 'pell') {
    return say('pell', [
      'Sunfield sits easy, for now. Out the west gate is honest work — mice and sheep leave you be unless you hit them. Crows at the far end, though.',
      'Past the west meadow is Sunny Pasture. Same grass, rougher company. A boar or two.',
      'Out the east gate it’s all hills. Crows and sheep on the slopes, boars on the terraces, and a bull in the grove with a temper.',
      'Past that, the Banks: moles along the river, and a cave beyond it where the beetles keep a little warmth.',
      'Sell junk to Mara. Train with Calden. If you want something slower than a swing, Ila’s bench is the place.',
    ]);
  }
  if (npc === 'wren') {
    return say('wren', [
      'Wind’s from the bog today. Smells like rain and old leaves.',
      'Stay off the moss that breathes. Watch the lights. Come back before dark.',
      'East of the Veil Glade there is a little chapel in the alders, and a keeper who has been asking about a cold altar. Worth a look.', // v0.5.78: the chapel (was a camp)
    ]);
  }
  if (npc === 'shrine_keeper') {
    return say('shrine_keeper', ['The chapel keeps its own counsel. I keep the path.', 'I can send you back to a place you have already walked to. No charge.']);
  }
  // v0.5.37: Solhaven
  if (npc === 'orion') {
    return say('orion', ['Solhaven was built in terraces so that every lantern could see the next.', 'Four old arches ring the city. The roads behind them are sealed, for now. The wardens will open them in their time.']);
  }
  if (npc === 'torin') {
    return say('torin', ['Gear tells the truth about its owner. Bring me what you carry and I will make it stronger.']);
  }
  if (npc === 'kestrel') {
    return say('kestrel', ['The gate is open, the road is long. Walk it well.', 'I can send you back to a place you have already walked to. No charge.']);
  }
  if (npc === 'calden') {
    return say('calden', [
      'A swing is a conversation. The post doesn’t lie, and neither do I.',
      'Bring Monster Essence and Training Scrolls when you want a rank. Nature, Elemental, Spiritual — those want their own essence.',
    ]);
  }
  return null;
}

/** True if talking to this NPC should open a quest conversation (instead of, or before, their usual window). */
export function wantsTalk(p: P.PlayerData, npc: string): boolean {
  if (secretOffer(p, npc)) return true;
  if (npc === 'calden' && startableTalk(p)) return true;
  return LINES.some((line) => {
    if (!isActive(p, line)) return false;
    const s = state(p, line);
    const r = row(line, s.step);
    if (!r || !givesTo(r, npc)) return false;
    const key = `${line}:${s.step}`;
    return TALKSTEP.has(key) || WAIT_ONLY.has(key) || !!HUNT[key] || !!COLLECT[key] || !!KILL[key] || (s.step === 1 && !!STEP1_ITEM[line]);
  });
}

// ───────────────────────── markers ─────────────────────────
/**
 * Marker above a quest NPC: `!` a quest (or its next conversation) can be started, `?` a turn-in is ready.
 * `?` wins. Nothing while a step is in progress or a gate is unmet.
 */
export function markerFor(p: P.PlayerData, npc: string): '!' | '?' | null {
  let avail = false;
  for (const line of LINES) {
    if (!isActive(p, line)) continue;
    const s = state(p, line);
    const r = row(line, s.step);
    if (!r || !givesTo(r, npc)) continue;
    const key = `${line}:${s.step}`;
    const last = s.step === lastStep(line);
    if (TALKSTEP.has(key)) {
      // the opening of a quest, or the next part of a chain: `!`. A closing conversation is a turn-in: `?`.
      if (last || (line === 'ql_quiet_work' && s.step === 3)) return '?';
      avail = true;
      continue;
    }
    if (s.step === 1 && STEP1_ITEM[line]) {
      if (hasItem(p, STEP1_ITEM[line]) && gateOk(p, line).ok) return '?';
      continue;
    }
    const hunt = HUNT[key];
    if (hunt) { if (huntDone(hunt, s.kills) && last && (!COLLECT[key] || hasCollect(p, COLLECT[key]))) return '?'; continue; }
    if (WAIT_ONLY.has(key)) continue; // v0.5.74: the Hero is doing something away from the NPC
    const need = COLLECT[key];
    if (need) { if ((!KILL[key] || s.killed) && hasCollect(p, need)) return '?'; continue; }
    if (KILL[key]) { if (s.killed) return '?'; continue; }
  }
  if (npc === 'calden' && startableTalk(p)) avail = true;
  return avail ? '!' : null;
}

// ───────────────────────── objectives and the journal ─────────────────────────
/** `Fur 3/5 · Bark 0/4` for a collect step (capped at the requirement). */
export function collectLabel(p: P.PlayerData, need: Record<string, number>): string {
  return Object.entries(need).map(([id, n]) => {
    const have = id === 'copper_coin' ? p.coins : (p.inventory[id] ?? 0);
    const name = id === 'copper_coin' ? 'Copper' : (DB.items[id]?.name ?? id);
    return `${name} ${Math.min(have, n)}/${n}`;
  }).join(' · ');
}

/** Live progress for the current step: hunt kills, items in the bag, or what a first root costs. */
export function progressOf(p: P.PlayerData, line: string, step: number): string {
  const s = state(p, line);
  const key = `${line}:${step}`;
  const parts: string[] = [];
  const hunt = HUNT[key];
  if (hunt) parts.push(huntLabel(hunt, s.kills));
  const need = COLLECT[key] ?? PREVIEW[key];
  if (need) parts.push(collectLabel(p, need));
  return parts.join(' · ');
}

export function currentObjective(p: P.PlayerData): string | null {
  const all = currentObjectives(p);
  return all[0] ? `${all[0].name}: ${all[0].objective}` : null;
}

/** v0.3.1: one count line per mob or item a step needs ("Field Mouse 3/5"), checked off as each completes. */
export interface CountLine { label: string; have: number; need: number; done: boolean }
export function countsOf(p: P.PlayerData, line: string, step: number): CountLine[] {
  const s = state(p, line);
  const key = `${line}:${step}`;
  const out: CountLine[] = [];
  const items = (need: Record<string, number>) => {
    for (const [id, n] of Object.entries(need)) {
      const have = Math.min(n, id === 'copper_coin' ? p.coins : (p.inventory[id] ?? 0));
      out.push({ label: id === 'copper_coin' ? 'Copper' : (DB.items[id]?.name ?? id), have, need: n, done: have >= n });
    }
  };
  const need = COLLECT[key] ?? PREVIEW[key];
  if (need) items(need);
  for (const [id, n] of Object.entries(HUNT[key] ?? {})) {
    const have = Math.min(n, s.kills?.[id] ?? 0);
    out.push({ label: DB.monsters[id]?.name ?? id, have, need: n, done: have >= n });
  }
  if (key === 'ql_cold_shrine:2') out.push({ label: 'Inspect the altar', have: 0, need: 1, done: false }); // v0.5.74
  return out;
}

/** v0.3.1: the current step is a turn-in that can be handed in now (shown bold gold with a check). */
export function readyToTurnIn(p: P.PlayerData, line: string): boolean {
  if (!isActive(p, line)) return false;
  const s = state(p, line);
  const key = `${line}:${s.step}`;
  if (KILL[key] && !s.killed) return false;
  const counts = countsOf(p, line, s.step);
  if (counts.length) return counts.every((c) => c.done) && !WAIT_ONLY.has(key);
  if (KILL[key]) return true;
  return TALKSTEP.has(key) && s.step === lastStep(line) && s.step > 1;
}

export interface Objective { line: string; name: string; objective: string; counts: CountLine[]; ready: boolean; hint?: string; giver?: string }
/** v0.5.10: where a hunt step's foes live: the first area (in map order) with a spawn zone for any of them. */
function huntHint(p: P.PlayerData, line: string, step: number): string | undefined {
  const key = `${line}:${step}`;
  const gather = gatherArea(p, key, COLLECT[key] ?? PREVIEW[key]); // issue #230: gathering steps point at the map that drops the item
  if (gather) return `Hunt in ${DB.areas[gather]?.name ?? gather}`;
  const hunt = HUNT[key];
  if (!hunt) return undefined;
  const pref = HUNT_AREA[key];
  const id = pref ?? Object.keys(AREAS).find((a) => Object.keys(hunt).some((m) => AREAS[a].spawnZones[m]));
  return id ? `Hunt in ${DB.areas[id]?.name ?? id}` : undefined;
}
export function currentObjectives(p: P.PlayerData): Objective[] {
  const out: Objective[] = [];
  for (const line of LINES) {
    if (!isActive(p, line) || state(p, line).pending) continue;
    const r = currentRow(p, line);
    if (!r) continue;
    const step = state(p, line).step;
    out.push({ line, name: r.name, objective: r.objective, counts: countsOf(p, line, step), ready: readyToTurnIn(p, line), hint: readyToTurnIn(p, line) ? undefined : huntHint(p, line, step), giver: r.giver ? npcName(r.giver) : undefined });
  }
  return out;
}

export interface JournalEntry {
  line: string; name: string; desc: string; status: 'active' | 'done' | 'available';
  step: number; steps: { n: number; objective: string; current: boolean; done: boolean; progress?: string; counts?: CountLine[] }[];
  rewards?: string; skill?: string; icon?: string;
}
/** v0.2.9: active quests, completed quests, and a quest that can be started right now. Nothing else. */
export function journal(p: P.PlayerData): JournalEntry[] {
  offerAll(p, true);
  const offer = startableTalk(p);
  const out: JournalEntry[] = [];
  for (const line of LINES) {
    const steps = rowsOf(line);
    const head = steps[0];
    if (!head) continue;
    const s = state(p, line);
    let status: JournalEntry['status'];
    if (s.done) status = 'done';
    else if (s.step >= 1) status = s.pending ? 'available' : 'active';
    else if (line === offer) status = 'available';
    else continue;
    const last = steps.slice(-1)[0];
    const rewards = [
      skillRewardLabel(line, last),
      last?.reward_xp ? `${last.reward_xp} XP` : '',
      last?.reward_coins ? `${last.reward_coins} Copper` : '',
      ...parseItems(last?.reward_items).map((it) => `${it.qty}× ${DB.items[it.id].name}`),
    ].filter(Boolean).join(' · ');
    out.push({
      line, name: head.name, desc: descOf(head) || head.desc, status, step: s.step,
      // v0.5.58: future steps stay hidden: show finished steps and the current one (the first step while only offered)
      steps: steps.filter((r) => s.done || r.step <= Math.max(s.step, 1)).map((r) => ({
        n: r.step, objective: r.objective,
        current: !s.done && r.step === s.step,
        done: s.done || r.step < s.step,
        progress: !s.done && r.step === s.step ? progressOf(p, line, r.step) || undefined : undefined,
        counts: !s.done && r.step === s.step ? countsOf(p, line, r.step) : undefined,
      })),
      rewards, skill: last?.unlock_skill ?? undefined,
      icon: parseItems(last?.reward_items)[0]?.id ?? 'training_scroll', // v0.5.16: tile icon when the quest unlocks no skill
    });
  }
  const order = { active: 0, available: 1, done: 2 };
  return out.sort((a, b) => order[a.status] - order[b.status]);
}

// ───────────────────────── saves ─────────────────────────
/**
 * Bring an older save forward. The old Path-less quests become the new ones: finishing The Weight of a Swing,
 * The Hero's Paths or The Quiet Spell counts as the matching new quest. Skills already known stay known.
 */
export function migrateQuests(p: P.PlayerData): void {
  p.questLog ??= {};
  const log = p.questLog as Record<string, QuestState>;
  const finished = (line: string) => ({ step: lastStep(line), done: true });
  const old = (id: string) => log[id];
  const isOldSave = !!old('ql_weight') || !!old('ql_paths') || !!old('ql_magic') || p.level > 1 || Object.keys(p.skillRanks ?? {}).length > 0;
  if (isOldSave && !log.ql_intro) log.ql_intro = finished('ql_intro');
  // v0.3.1: the intro lost its two chest steps (6-7). A save partway through moves to the matching new step.
  p.questFlags ??= {};
  if (!p.questFlags.intro_v031) {
    const s = log.ql_intro;
    if (s && !s.done && s.step >= 7) s.step = s.step === 7 ? 6 : s.step - 1;
    if (s) delete s.chestIn;
    p.questFlags.intro_v031 = true;
  }
  // v0.5.10: the intro lost two talk steps (old 6 and 8): old 6-7 -> 6, old 8-9 -> 7, old 10 -> 8.
  if (!p.questFlags.intro_v0510) {
    const s = log.ql_intro;
    if (s && !s.done && s.step >= 6) s.step = s.step <= 7 ? 6 : s.step <= 9 ? 7 : 8;
    p.questFlags.intro_v0510 = true;
  }
  if ((old('ql_weight')?.done || old('ql_paths')?.done || (p.skillRanks.power_strike ?? 0) >= 1) && !log.ql_warrior) log.ql_warrior = finished('ql_warrior');
  if ((old('ql_magic')?.done || (p.skillRanks.magic_bolt ?? 0) >= 1) && !log.ql_magician) log.ql_magician = finished('ql_magician');
  // an old save partway through The Weight of a Swing restarts the new Path of the Warrior at its first step
  if (old('ql_weight') && !old('ql_weight').done && !log.ql_warrior) log.ql_warrior = { step: 1, done: false };
  settleIntroPoint(p, true); // v0.5.14: (silent: Game is not ready on load) a save stuck at intro step 7 with points already spent moves on
  for (const gone of ['ql_weight', 'ql_paths', 'ql_magic']) delete log[gone];
  // a skill that was already known closes its line (and stays usable)
  for (const [skill, line] of Object.entries(SKILL_LINE)) {
    if (log[line]) continue;
    if (!Object.prototype.hasOwnProperty.call(p.skillRanks ?? {}, skill)) continue;
    if ((p.skillRanks[skill] ?? 0) < 1) p.skillRanks[skill] = 1;
    log[line] = finished(line);
  }
  // v0.5.74: The Cold Shrine became The Cold Altar (7 steps): a line still in progress starts over; a finished one stays finished
  if (!p.questFlags.cold_altar_v0574) {
    if (log.ql_cold_shrine && !log.ql_cold_shrine.done) delete log.ql_cold_shrine;
    p.questFlags.cold_altar_v0574 = true;
  }
  offerAll(p, true);
  // Already-held quest items start their line, where that line is open.
  for (const [id, n] of Object.entries(p.inventory ?? {})) if ((n ?? 0) > 0) onItem(p, id, true);
}

/** Mark a line done without rewards (used when a cheat already granted the skill). */
export function markDone(p: P.PlayerData, line: string): void {
  p.questLog ??= {};
  if (p.questLog[line]?.done) return;
  const last = lastStep(line);
  p.questLog[line] = { ...(p.questLog[line] ?? { step: last, done: false }), step: last, done: true };
}

/** Cheat: finish a line (or the current step if `stepOnly`). */
export function cheatComplete(p: P.PlayerData, line: string, stepOnly = false): string {
  if (!LINES.includes(line)) return `Unknown quest. Try: ${LINES.join(', ')}`;
  if (isDone(p, line)) return `${lineName(line)} is already done`;
  if (!isActive(p, line)) start(p, line, true);
  if (stepOnly) { advance(p, line, `(cheat) ${lineName(line)} advanced`); return `Advanced ${lineName(line)} to step ${state(p, line).step}`; }
  complete(p, line);
  return `Completed ${lineName(line)}`;
}

/** Hud: the player can see this Path's tree (its Path quest is done). */
export function pathRevealed(p: P.PlayerData, pathId: string): boolean {
  return pathId === 'warrior' ? isDone(p, 'ql_warrior') : pathId === 'magician' ? isDone(p, 'ql_magician') : false;
}

// ───────────────────────── v0.5.36: secret quests ─────────────────────────
/** The secret line this NPC can start right now (Wren / Ila, Antler Crown or trained Hunter passives), else null. */
export function secretOffer(p: P.PlayerData, npc: string): string | null {
  const head = P.inst(p, p.equipment.head)?.itemId;
  for (const [line, c] of Object.entries(SECRET_TALK)) {
    if (c.npcs.includes(npc) && state(p, line).step === 0 && !isDone(p, line) && c.ok(p, head)) return line;
  }
  return null;
}

/** The Hero inspects a hidden landmark (E / Up at the Lantern Shrine): starts its quest, takes the offering, or just glows. */
export function onInspect(p: P.PlayerData, id: string): void {
  const spoke = SPOKES[id]; // v0.5.37: a sealed Solhaven spoke arch
  if (spoke) { Game.toast(spoke.lore, 'info'); return; }
  if (id === 'cold_altar') { inspectAltar(p); return; }
  const line = INSPECT[id];
  if (!line) return;
  const need = COLLECT[`${line}:1`];
  if (isDone(p, line)) { Game.toast('The lantern glows, steady and warm.', 'info'); return; }
  if (state(p, line).step === 0) {
    if (p.level < (INSPECT_LEVEL[line] ?? 0)) { Game.toast('The water shimmers, but it does not answer you yet.', 'info'); return; } // v0.5.38
    start(p, line);
    Game.toast(`The shrine is dark. It wants ${collectLabel(p, need)}.`, 'rare');
    return;
  }
  if (!hasCollect(p, need)) { Game.toast(`The shrine wants ${collectLabel(p, need)}.`, 'info'); return; }
  for (const [item, n] of Object.entries(need)) P.removeItem(p, item, n);
  complete(p, line);
}

/**
 * v0.5.74: the mossy altar in the Forest Shrine (The Cold Altar). Step 2 finds the cracked ward stone; step 5 relights the
 * altar (seals and candle used up), which opens the Forest Shrine to Wraiths and raises the three ambush Wraiths (the scene
 * listens for `altar-relit`).
 */
function inspectAltar(p: P.PlayerData): void {
  const line = 'ql_cold_shrine';
  const s = state(p, line);
  if (s.done) { Game.toast('The altar burns low and steady. The ward stone stays cracked.', 'info'); return; }
  if (!isActive(p, line) || s.pending) { Game.toast('A mossy altar, cold to the touch.', 'info'); return; }
  if (s.step === 2) {
    advance(p, line, 'A frost-cracked ward stone lies in the roots. Return to the Shrine Keeper.');
    return;
  }
  if (s.step === 5) {
    const need = COLLECT[`${line}:5`];
    if (!hasCollect(p, need)) { Game.toast(`The altar wants ${collectLabel(p, need)}.`, 'info'); return; }
    for (const [item, n] of Object.entries(need)) P.removeItem(p, item, n);
    p.questFlags ??= {};
    p.questFlags.shrine_relit = true;
    Game.toast('The altar flares warm. “Guardian: the Hollow Stag.”', 'rare');
    advance(p, line, 'Something is wrong. Defeat the 3 Wraiths drawn to the altar.');
    Game.events.emit('altar-relit');
    return;
  }
  Game.toast(s.step < 2 ? 'A mossy altar, cold to the touch.' : s.step === 6 ? 'The altar burns thin and wrong. Deal with the wraiths.' : 'The altar is lit, and the air around it is wrong.', 'info');
}
