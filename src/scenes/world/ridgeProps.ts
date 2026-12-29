import { Game } from '../../systems/GameState';
import { isDone } from '../../systems/quests/state';

/**
 * v0.5.101 (#274): props that follow the ram and hawk quests. Painted at native size (art/pilgrims), bottom-centre on flat
 * ground, clear of NPCs, portals and the other props (placed by kitProps.ts).
 * - Solhaven, once Cloaks for the Pass is done: the cloak rack between Kestrel's gate arch (ends ~4.8) and Kestrel (8).
 * - Solhaven, once Hides for the Forge is done: Torin's supply cart, parked against the forge chimney, east of Torin (32.5)
 *   and west of the lamp (36.1). The street has no wider free stretch near the forge.
 * - Cairn Ridge, until Hides for the Forge is done: the stranded cart (a secret spot, `AREAS.sunlit_ridge.secrets`).
 */
export interface QuestProp { area: string; name: string; x: number; line: string }
export const QUEST_PROPS: QuestProp[] = [
  { area: 'solhaven', name: 'cloak_rack', x: 6, line: 'ql_sol_cloaks' },
  { area: 'solhaven', name: 'supply_cart', x: 34.4, line: 'ql_pa_hides' },
];

/** Secret spots that leave the map once their quest is done (the cart went home). */
const SECRET_UNTIL: Record<string, string> = { supply_cart: 'ql_pa_hides' };
export const secretGone = (id: string): boolean => !!SECRET_UNTIL[id] && isDone(Game.player, SECRET_UNTIL[id]);

/** The quest props this area shows right now. */
export const questPropsFor = (areaId: string): QuestProp[] => QUEST_PROPS.filter((q) => q.area === areaId && isDone(Game.player, q.line));
