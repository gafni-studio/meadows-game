/**
 * v0.5.27: weapon classes. Each class has its own basic-attack rate (a multiplier on the swing interval)
 * and its in-hand picture (anim/weapons.ts). Pure data, no Phaser.
 */
export type WeaponClass = 'knife' | 'sword' | 'club' | 'wand' | 'staff' | 'greatsword' | 'double_axe';

const BY_ID: Record<string, WeaponClass> = {
  rusty_dagger: 'knife', bone_knife: 'knife', steel_dagger: 'knife', mole_claw_knife: 'knife',
  wooden_sword: 'sword', short_sword: 'sword', meadow_blade: 'sword', steel_sword: 'sword',
  club: 'club', stone_club: 'club', antler_greatclub: 'club',
  oak_wand: 'wand', ember_wand: 'wand', spark_touched_wand: 'wand',
  worn_staff: 'staff', briar_staff: 'staff', grove_staff: 'staff', steel_staff: 'staff', sprite_stone_staff: 'staff', elder_staff: 'staff',
  greatsword: 'greatsword', double_axe: 'double_axe',
  magic_sword: 'sword', staghorn_blade: 'sword', sunstone_blade: 'sword', quarterstaff: 'staff', // v0.5.34
  ramshorn_staff: 'staff', // v0.5.101: Torin's forged staff
};

/** Swing interval multiplier: knives fast, swords/clubs normal, wands/staffs slower, the big two slowest. */
export const ATTACK_RATE: Record<WeaponClass, number> = {
  knife: 0.75, sword: 1, club: 1, wand: 1.2, staff: 1.2, greatsword: 1.6, double_axe: 1.6, // v0.5.33: 2H slower (was 1.35)
};

export const weaponClassOf = (itemId: string | undefined): WeaponClass | undefined => (itemId ? BY_ID[itemId] : undefined);
export const attackRateOf = (itemId: string | undefined): number => ATTACK_RATE[weaponClassOf(itemId) ?? 'sword'];

/** v0.5.33: two-handers swing the smash only and run their skills' cooldowns slower. */
export const TWO_HAND_CD_MUL = 1.28;
export const isTwoHanded = (itemId: string | undefined): boolean => { const c = weaponClassOf(itemId); return c === 'greatsword' || c === 'double_axe'; };
