/**
 * v0.5.40: the wide bottom dialogue box. Pure helpers (line tags, portraits, chat rotation, card / menu HTML)
 * and the typewriter. The Hud owns the state (page, mode) and calls these.
 */
import { DB } from '../data/db';
import { iconUrl } from '../art/sprites';
import { playBlip } from '../systems/Sfx';
import * as Q from '../systems/Quests';

export type Expr = 'neutral' | 'happy' | 'worried';
const EXPRS: Expr[] = ['neutral', 'happy', 'worried'];
/** NPCs with painted portraits (public/art/portraits/<id>_<expr>.png). */
const PORTRAITS = new Set(['pell', 'mara', 'calden', 'wren', 'ila', 'tamsin', 'bramble', 'shrine_keeper', 'orion', 'torin', 'lyra', 'kestrel', 'keeper_tomas']);
const esc = (s: string) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export const ROLE_LABEL: Record<string, string> = { shop: 'Merchant', hint: 'Villager', trainer: 'Trainer', exchange: 'Exchange', path: 'Path guide', travel: 'Traveller\'s aid', smith: 'Smith' };

export function portraitUrl(npc: string | undefined, expr: Expr = 'neutral'): string | null {
  return npc && PORTRAITS.has(npc) ? `${import.meta.env.BASE_URL}art/portraits/${npc}_${expr}.png` : null; // v0.5.40: works under an itch.io subpath
}
export function roleOf(npc: string | undefined): string { return ROLE_LABEL[DB.npcs?.[npc ?? '']?.role ?? ''] ?? ''; }

/**
 * A page may start with a tag: `[happy] text`, `[mara] text` or `[mara:worried] text` sets that line's
 * speaker and expression (default: the talk's NPC, neutral). The tag is never shown.
 */
export function parseLine(raw: string, defNpc?: string): { text: string; npc?: string; expr: Expr } {
  const m = /^\[(\w+)(?::(\w+))?\]\s*/.exec(raw);
  if (!m) return { text: raw, npc: defNpc, expr: 'neutral' };
  const text = raw.slice(m[0].length);
  if (EXPRS.includes(m[1] as Expr) && !m[2]) return { text, npc: defNpc, expr: m[1] as Expr };
  const expr = EXPRS.includes(m[2] as Expr) ? (m[2] as Expr) : 'neutral';
  return { text, npc: m[1], expr };
}

/** The speaker block: portrait frame, name and role. */
export function speakerHtml(npc: string | undefined, name: string, expr: Expr): string {
  const url = portraitUrl(npc, expr);
  const role = roleOf(npc);
  return `<div class="dlg-who"><div class="dlg-portrait">${url ? `<img src="${url}" alt="">` : '<span class="dlg-nop">?</span>'}</div>
    <div class="dlg-name">${esc(name)}</div>${role ? `<div class="dlg-role">${esc(role)}</div>` : ''}</div>`;
}

export interface Rewardish { id?: string; label: string; uid?: string }
export const rewardChips = (rs: Rewardish[]): string => `<ul class="rw-chips">${rs.map((r) => `<li>${r.id && iconUrl(r.id) ? `<img src="${iconUrl(r.id)}" alt="">` : '<i class="rw-star">★</i>'}<span>${esc(r.label)}</span></li>`).join('')}</ul>`;

/** Quest Offer card body (the buttons are added by the Hud). */
export function offerHtml(c: Q.OfferCard): string {
  return `<div class="card-title">Quest offer</div><h4>${esc(c.name)}</h4>${c.desc ? `<p class="card-desc">${esc(c.desc)}</p>` : ''}
    <div class="card-row"><b>Objective</b><span>${esc(c.objective)}</span></div>${c.where ? `<div class="card-row"><b>Destination</b><span>${esc(c.where)}</span></div>` : ''}
    <div class="card-row"><b>Reward</b>${c.rewards.length ? rewardChips(c.rewards) : '<span>—</span>'}</div>`;
}

/** v0.5.40: casual chat rotates through the NPC's lines (two pages at a time) so it is never the same greeting twice in a row. */
const chatAt: Record<string, number> = {};
/** v0.5.50: NPCs whose whole greeting is one conversation (Tamsin's STR / INT / AGI / SPI talk must not be split across two chats). */
const CHAT_WHOLE = new Set(['tamsin']);
function chatPool(npc: string): string[] {
  const g = Q.greeting(npc);
  return g?.pages ?? (DB.npcs?.[npc]?.desc ? [DB.npcs[npc].desc as string] : []);
}
/** Is there anything to chat about? Does not advance the rotation. */
export const hasChat = (npc: string): boolean => chatPool(npc).length > 0;
export function chatTalk(npc: string): Q.TalkResult | null {
  const pool = chatPool(npc);
  if (!pool.length) return null;
  const i = chatAt[npc] ?? 0;
  const take = CHAT_WHOLE.has(npc) ? pool.length : Math.min(2, pool.length);
  chatAt[npc] = (i + take) % pool.length;
  const pages = Array.from({ length: take }, (_, k) => pool[(i + k) % pool.length]);
  return { speaker: DB.npcs?.[npc]?.name ?? npc, npc, pages };
}

/** Typewriter: ~55 chars/s, a soft blip every third letter. `onTick(n)` gets the visible count; `onDone` fires once. */
export class Typewriter {
  private t: number | undefined;
  n = 0;
  done = true;
  start(text: string, npc: string | undefined, onTick: (n: number) => void, onDone: () => void): void {
    this.stop();
    this.n = 0;
    this.done = false;
    let h = 0;
    for (const ch of npc ?? '') h = (h * 31 + ch.charCodeAt(0)) % 97;
    const base = 300 + h * 4;
    this.t = window.setInterval(() => {
      this.n = Math.min(text.length, this.n + 1);
      const ch = text[this.n - 1];
      if (ch && /\w/.test(ch) && this.n % 3 === 0) playBlip(base + ((this.n * 37) % 5) * 22);
      onTick(this.n);
      if (this.n >= text.length) { this.stop(); this.done = true; onDone(); }
    }, 18);
  }
  /** Show everything at once (a page read before, or a closing dialogue). */
  stop(): void { if (this.t !== undefined) { clearInterval(this.t); this.t = undefined; } }
}
