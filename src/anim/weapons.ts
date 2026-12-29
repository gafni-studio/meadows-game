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
const GRIP_V2 = { x: 0.5, y: 0.83 };
const SMEAR_PIVOT = { x: 0.715, y: 0.695 };

export const WEAPON_ART: WeaponArt[] = [
  { key: 'weapon.sword_v2', file: W + 'sword_v2.png', pivot: SWORD_PIVOT },
  { key: 'weapon.sword_v2_smear_a', file: W + 'sword_v2_smear_a.png', pivot: SMEAR_PIVOT },
  { key: 'weapon.sword_v2_smear_b', file: W + 'sword_v2_smear_b.png', pivot: SMEAR_PIVOT },
  { key: 'weapon.club_v2', file: W + 'club_v2.png', pivot: CLUB_PIVOT },
  { key: 'weapon.club_v2_smear_a', file: W + 'club_v2_smear_a.png', pivot: SMEAR_PIVOT },
  { key: 'weapon.club_v2_smear_b', file: W + 'club_v2_smear_b.png', pivot: SMEAR_PIVOT },
  // v0.5.27: one picture per weapon class; the smear frames are reused from the sword (slashing) or club (heavy) set
  ...['knife', 'wand', 'staff', 'steel_sword', 'greatsword', 'double_axe'].map((n) => ({ key: `weapon.${n}_v2`, file: `${W}${n}_v2.png`, pivot: GRIP_V2 })),
];

const ART_OF: Record<string, string> = {
  rusty_dagger: 'knife', bone_knife: 'knife', steel_dagger: 'knife', mole_claw_knife: 'knife',
  oak_wand: 'wand', ember_wand: 'wand', spark_touched_wand: 'wand',
  worn_staff: 'staff', briar_staff: 'staff', grove_staff: 'staff', steel_staff: 'staff', sprite_stone_staff: 'staff', elder_staff: 'staff',
  steel_sword: 'steel_sword', greatsword: 'greatsword', double_axe: 'double_axe',
  club: 'club', stone_club: 'club', antler_greatclub: 'club',
  magic_sword: 'steel_sword', staghorn_blade: 'steel_sword', sunstone_blade: 'steel_sword', quarterstaff: 'staff', // v0.5.34
  ramshorn_staff: 'staff', // v0.5.101
};
/** Heavy weapons swing with the club's smear; the rest with the sword's. */
const HEAVY = new Set(['club', 'greatsword', 'double_axe']);

/** The replacement picture for the rig's `sword` part frame (`sword`, `sword_smear_a`, `sword_smear_b`), given the equipped weapon item id. */
export function heldWeaponArt(weaponId: string | undefined, frame: string): WeaponArt | undefined {
  if (!frame.startsWith('sword')) return undefined;
  if (!weaponId) return undefined; // v0.5.33: unarmed = no held weapon (Puppet hides the part)
  const art = ART_OF[weaponId] || 'sword'; // wooden / practice / short swords and the Meadow Blade keep sword_v2
  const smear = frame.replace('sword', HEAVY.has(art) ? 'club_v2' : 'sword_v2');
  const key = frame === 'sword' ? `weapon.${art}_v2` : `weapon.${smear}`;
  return WEAPON_ART.find((a) => a.key === key);
}
