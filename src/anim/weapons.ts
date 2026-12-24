/**
 * Held weapon art on the Hero rig. The rig's own `sword` part (and the smash_v2 smear frames) stay in the atlas untouched;
 * these are separate pictures in public/art/weapons/ that replace it at draw time:
 *  - sword_v2*: the rig sword scaled up 1.15x around its grip, for swords and every other weapon (slightly oversized, genre style)
 *  - club_v2*: a chunky wooden club, bigger than the scaled sword, for the club weapons
 * Each picture keeps the grip on the same point of the `sword` bone as the original frame it replaces.
 */
export interface WeaponArt { key: string; file: string; pivot: { x: number; y: number } }

const W = 'art/weapons/';
const SWORD_PIVOT = { x: 0.4662, y: 0.8306 };
const CLUB_PIVOT = { x: 0.5, y: 0.8282 };
const SMEAR_PIVOT = { x: 0.715, y: 0.695 };

export const WEAPON_ART: WeaponArt[] = [
  { key: 'weapon.sword_v2', file: W + 'sword_v2.png', pivot: SWORD_PIVOT },
  { key: 'weapon.sword_v2_smear_a', file: W + 'sword_v2_smear_a.png', pivot: SMEAR_PIVOT },
  { key: 'weapon.sword_v2_smear_b', file: W + 'sword_v2_smear_b.png', pivot: SMEAR_PIVOT },
  { key: 'weapon.club_v2', file: W + 'club_v2.png', pivot: CLUB_PIVOT },
  { key: 'weapon.club_v2_smear_a', file: W + 'club_v2_smear_a.png', pivot: SMEAR_PIVOT },
  { key: 'weapon.club_v2_smear_b', file: W + 'club_v2_smear_b.png', pivot: SMEAR_PIVOT },
];

const CLUBS = new Set(['club', 'stone_club', 'antler_greatclub']);

/** The replacement picture for the rig's `sword` part frame (`sword`, `sword_smear_a`, `sword_smear_b`), given the equipped weapon item id. */
export function heldWeaponArt(weaponId: string | undefined, frame: string): WeaponArt | undefined {
  if (!frame.startsWith('sword')) return undefined;
  const kind = weaponId && CLUBS.has(weaponId) ? 'club_v2' : 'sword_v2';
  const key = 'weapon.' + frame.replace('sword', kind);
  return WEAPON_ART.find((a) => a.key === key);
}
