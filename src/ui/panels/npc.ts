import { DB } from '../../data/db';
import { Game } from '../../systems/GameState';
import * as Q from '../../systems/Quests';
import * as Pa from '../../systems/Passives';
import { esc } from '../Hud';
import type { Hud } from '../Hud';

/** E on an NPC: their quest talk, else their window (shop, exchange, Paths), else a greeting (moved out of Hud). */
/** v0.5.14: run the quest talk, then `then` (open the NPC's window) once its last page is done. */
function talkThen(hud: Hud, id: string, then: () => void): void {
  const t = Q.talk(Game.player, id);
  if (!t) { then(); return; }
  const fin = t.onFinish;
  t.onFinish = () => { fin?.(); then(); };
  hud.openTalk(t);
}

export function routeNpc(hud: Hud, id: string, role: string, name: string): void {
  if (role === 'shop') {
    hud.shopVendor = id === 'bramble' ? 'bramble' : id === 'lyra' ? 'lyra' : 'mara'; // v0.5.29 (v0.5.37: Lyra)
    // v0.5.14: quest talk first, then the shop opens (the shop stays reachable while a quest is active).
    if (Q.wantsTalk(Game.player, id)) { talkThen(hud, id, () => { hud.shopTab = 'buy'; hud.open('shop'); }); return; }
    hud.shopTab = 'buy'; hud.open('shop'); return;
  }
  if (role === 'exchange') {
    // v0.5.27: Ila's bench opens at level 5 (a quest talk she has ready still goes first)
    if (Game.player.level < Q.EXCHANGE_LEVEL && !Q.wantsTalk(Game.player, id)) { hud.openTalk(Q.greeting(id)); return; }
    if (Q.wantsTalk(Game.player, id)) { talkThen(hud, id, () => hud.open('exchange')); return; }
    hud.open('exchange'); return;
  }
  if (role === 'travel') { // v0.5.29: the Shrine Keeper: quest talk first, then the travel list
    if (Q.wantsTalk(Game.player, id)) { talkThen(hud, id, () => hud.openTravel()); return; }
    hud.openTravel(); return;
  }
  if (role === 'smith') { // v0.5.37: Master Torin: quest talk first, then his Gear Upgrade bench
    const bench = () => { hud.upgradeVendor = 'Torin'; hud.open('upgrade'); };
    if (Q.wantsTalk(Game.player, id)) { talkThen(hud, id, bench); return; }
    const greet = Q.greeting(id);
    if (greet) { greet.onFinish = bench; hud.openTalk(greet); return; }
    bench(); return;
  }
  if (role === 'path') {
    // v0.2.8 Tamsin: her tutorial first; once it is done, E opens the Paths window on the Magician tab.
    if (Q.wantsTalk(Game.player, id)) { hud.openTalk(Q.talk(Game.player, id)); return; }
    if (Q.pathRevealed(Game.player, 'magician')) { hud.pathTab = 'magician'; hud.open('skills'); return; }
    hud.openTalk(Q.greeting(id));
    return;
  }
  if (role === 'trainer') {
    if (Q.wantsTalk(Game.player, id)) { hud.openTalk(Q.talk(Game.player, id)); return; }
    hud.atCalden = true; // v0.5.13: shows the Gear Upgrade button
    hud.open('skills');
    return;
  }
  // v0.5.11: Wren teaches Hunting once met (ql_mist done) and has no quest talk pending.
  // Quest start/turn-in talk (onFinish) still comes first; a mid-quest reminder (e.g. ql_lanterns "wait") does not block Hunting.
  if (id === 'wren' && Pa.featureUnlocked(Game.player, 'hunting')) {
    const t = Q.wantsTalk(Game.player, id) ? Q.talk(Game.player, id) : null;
    if (!t?.onFinish) { hud.atWren = true; hud.openPassives('hunting'); return; } // v0.5.34: + the Gear Upgrade button
  }
  // v0.3.0: any talk-only NPC (Pell, Wren) with a quest step to talk about.
  if (Q.wantsTalk(Game.player, id)) {
    hud.openTalk(Q.talk(Game.player, id));
    return;
  }
  const lines: Record<string, string> = {};
  for (const n of Object.values(DB.npcs ?? {})) if (n.desc) lines[n.id] = n.desc;
  const greet = Q.greeting(id);
  if (greet && id === 'wren') { greet.onFinish = () => { hud.upgradeVendor = 'Wren'; hud.open('upgrade'); }; hud.openTalk(greet); return; } // v0.5.34: before Hunting, his bench is the gear upgrade
  if (greet) { hud.openTalk(greet); return; }
  hud.dialogHtml = `<h3>${esc(name)}</h3><p>${esc(lines[id] ?? '...')}</p>`;
  hud.sel.dialog = undefined;
  hud.open('dialog');
}
