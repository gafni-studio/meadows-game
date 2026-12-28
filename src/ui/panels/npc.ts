import { Game } from '../../systems/GameState';
import * as Q from '../../systems/Quests';
import * as Pa from '../../systems/Passives';
import { chatTalk, hasChat } from '../dialogue';
import type { Hud } from '../Hud';

interface Opt { label: string; sub?: string; primary?: boolean; run: () => void }

/** The NPC's service (Shop / Train / Forge / Exchange / Travel), or null when it is not open to the Hero yet. */
function service(hud: Hud, id: string, role: string): { label: string; run: () => void } | null {
  if (role === 'trainer') return { label: 'Train', run: () => { hud.atCalden = true; hud.open('skills'); } }; // v0.5.45: the Gear Upgrade moved to its own option (see `extras`)
  const p = Game.player;
  if (role === 'shop') return { label: 'Shop', run: () => { hud.shopVendor = id === 'bramble' ? 'bramble' : id === 'lyra' ? 'lyra' : 'mara'; hud.shopTab = 'buy'; hud.open('shop'); } }; // v0.5.29 (v0.5.37: Lyra)
  if (role === 'exchange') return p.level >= Q.EXCHANGE_LEVEL ? { label: 'Exchange', run: () => hud.open('exchange') } : null; // v0.5.27: Ila's bench opens at level 5
  if (role === 'travel') return { label: 'Travel', run: () => hud.openTravel() };
  if (role === 'smith') return { label: 'Forge', run: () => { hud.upgradeVendor = 'Torin'; hud.open('upgrade'); } }; // v0.5.37
  if (role === 'path') return Q.pathRevealed(p, 'magician') ? { label: 'Train', run: () => { hud.pathTab = 'magician'; hud.open('skills'); } } : null; // v0.2.8 Tamsin
  if (id === 'wren') {
    // v0.5.11: Wren teaches Hunting once met; v0.5.34: before that, his bench is the gear upgrade
    if (Pa.hunterUnlocked(p)) return { label: 'Hunter', run: () => { hud.pathTab = 'hunter'; hud.open('skills'); } }; // v0.5.53: the Hunter tree lives in Skills (K)
    return { label: 'Forge', run: () => { hud.upgradeVendor = 'Wren'; hud.open('upgrade'); } };
  }
  return null;
}

/**
 * E on an NPC. v0.5.40: a choice list (ready turn-in, quest offer, Chat, then the service) instead of forcing the quest talk
 * or the window; with a single option it just runs. Quest logic is unchanged: the talk's `onFinish` still does the work.
 */
export function routeNpc(hud: Hud, id: string, role: string, _name: string): void {
  hud.dlgNpc = id;
  const p = Game.player;
  const opts: Opt[] = [];
  const t = Q.wantsTalk(p, id) ? Q.talk(p, id) : null;
  if (t && t.line === 'ql_intro') { hud.openTalk(t); return; } // the tutorial runs straight through
  if (t) {
    const qn = t.line ? Q.lineName(t.line) : '';
    const label = t.turnin ? 'Turn in quest' : t.offer ? 'New quest' : t.onFinish ? 'Quest' : 'Ask about quest';
    opts.push({ label, sub: qn, primary: !!t.onFinish, run: () => hud.openTalk(t) });
  }
  const chat = hasChat(id);
  if (chat) opts.push({ label: 'Chat', run: () => hud.openTalk(chatTalk(id)) });
  const svc = service(hud, id, role);
  if (svc) opts.push({ label: svc.label, primary: !t && !chat, run: svc.run });
  // v0.5.45: Calden's gear upgrade is its own menu option, out of the Skills window
  if (role === 'trainer') opts.push({ label: 'Upgrade Gear', run: () => { hud.upgradeVendor = 'Calden'; hud.open('upgrade'); } });
  if (id === 'wren' && Pa.hunterUnlocked(p)) opts.push({ label: 'Upgrade Gear', run: () => { hud.upgradeVendor = 'Wren'; hud.open('upgrade'); } }); // v0.5.53: was a button inside the old T window
  if (opts.length === 0) { hud.openTalk({ speaker: id, npc: id, pages: ['...'] }); return; }
  if (opts.length === 1) { opts[0].run(); return; }
  // ready turn-ins first, then quests, chat, service (the order above); the first option is selected
  hud.openChoices(id, opts);
}
