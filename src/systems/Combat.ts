import { f } from '../data/db';
import { DAMAGE, HIT, DEFENSE_PER_LEVEL, DEFENSE_LEVEL_CAP, AFFINITY, School, WEAK_MUL } from '../data/assumptions';

export type HitCfg = typeof HIT;

/** combat_formulas.min_damage: max(1, floor(0.05 × skill_multiplier × attack)). */
export function minDamage(preDefense: number): number {
  return Math.max(1, Math.floor(0.05 * preDefense));
}

/** Uniform per-hit dice in [0.75, 1.25]. */
export function hitVariance(): number {
  const [lo, hi] = DAMAGE.hitMul;
  return lo + Math.random() * (hi - lo);
}

/**
 * v0.5.53: effective defense shifts ±10% per level the defender is above (+) or below (−) the attacker, floor 0,
 * cap ×3. Player hitting a mob: mob defense grows with its level lead. Mob hitting the player: player defense
 * shrinks against higher-level mobs and grows against lower-level ones.
 */
export function levelDefense(defense: number, attackerLevel: number, defenderLevel: number): number {
  const k = Math.max(0, Math.min(DEFENSE_LEVEL_CAP, 1 + DEFENSE_PER_LEVEL * (defenderLevel - attackerLevel)));
  return defense * k;
}

/** combat_formulas.damage_formula: max(min_damage, floor(skill_multiplier × attack × hit_variance − target_defense)), then crit. */
export function computeHit(attack: number, skillMultiplier: number, targetDefense: number, critChancePct: number, dmgBonusPct = 0, attackerLevel?: number, defenderLevel?: number) {
  if (attackerLevel != null && defenderLevel != null) targetDefense = levelDefense(targetDefense, attackerLevel, defenderLevel);
  const roll = hitVariance();
  const pre = skillMultiplier * attack * (1 + dmgBonusPct / 100) * roll;
  let dmg = Math.max(minDamage(pre), Math.floor(pre - targetDefense));
  const crit = Math.random() * 100 < critChancePct;
  if (crit) dmg = Math.floor(dmg * f('crit_multiplier'));
  return { dmg, crit, roll };
}

/** Roll a monster's attack uniformly in [attack_min, attack_max] (typical if a range is missing). */
export function rollMonsterAttack(typical: number, min?: number | null, max?: number | null): number {
  const lo = min ?? typical;
  const hi = max ?? typical;
  if (hi <= lo) return lo;
  return lo + Math.random() * (hi - lo);
}

/**
 * v0.5.21: flat defense subtraction is kept, with the minimum damage floor raised by level gap when the Hero
 * outlevels the mob: 1 below = 40% of attack, 2 below = 35%, 3 below = 25%, 4 below = 15%, 5+ below = 1-damage floor.
 * Equal or higher level keeps the standard minDamage(monsterAttack) floor unchanged. Then Rage's +taken%.
 */
export function incomingDamage(monsterAttack: number, playerDefense: number, takenBonusPct = 0, monsterLevel?: number, playerLevel?: number): number {
  let floor = minDamage(monsterAttack);
  if (monsterLevel != null && playerLevel != null && playerLevel > monsterLevel) {
    const diff = playerLevel - monsterLevel;
    const pct = diff === 1 ? 0.4 : diff === 2 ? 0.35 : diff === 3 ? 0.25 : diff === 4 ? 0.15 : 0;
    floor = pct > 0 ? Math.max(1, Math.floor(monsterAttack * pct)) : 1;
  }
  const base = Math.max(floor, Math.floor(monsterAttack - playerDefense));
  return Math.floor(base * (1 + takenBonusPct / 100));
}

/** hit% = clamp(base + (acc − eva) × perAccEva + (attackerLvl − defenderLvl) × perLevel, min, max). Player uses HIT, monsters HIT_MONSTER. */
export function hitChance(acc: number, eva: number, attackerLevel: number, defenderLevel: number, cfg: HitCfg = HIT): number {
  const raw = cfg.base + (acc - eva) * cfg.perAccEva + (attackerLevel - defenderLevel) * cfg.perLevel;
  return Math.max(cfg.min, Math.min(cfg.max, raw));
}
export function rollHit(acc: number, eva: number, attackerLevel: number, defenderLevel: number, cfg: HitCfg = HIT): boolean {
  return Math.random() * 100 < hitChance(acc, eva, attackerLevel, defenderLevel, cfg);
}

/** v0.2.6 affinity of a mob against an attack school. Basic (and contact) is never weak or immune. */
export type Affinity = 'weak' | 'normal' | 'immune';
export function affinityOf(monsterId: string, school: School | undefined): Affinity {
  if (!school || school === 'basic') return 'normal';
  const a = AFFINITY[monsterId];
  if (a?.immune === school) return 'immune';
  if (a?.weak === school) return 'weak';
  return 'normal';
}
export const weakDamage = (dmg: number) => Math.floor(dmg * WEAK_MUL);
