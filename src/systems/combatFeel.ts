/**
 * v0.5.18 combat feel & controls: the numbers and the pure rules (no Phaser), so tests can cover them.
 * `?combat=classic` brings back the v0.5.17 behaviour (swing root, random slash/smash, Up jumps, no dash, no buffers).
 */
export const COMBAT = {
  /** facing cannot flip for this long after a swing starts (ms) */
  faceLockMs: 260,
  /** the 3-hit chain: hits 1 and 2 link after this long (at the base attack interval, scaled with AGI like it); the finisher recovers at the normal interval */
  chainLinkMs: 520,
  chainLength: 3,
  /** a chain stays alive for this many x the normal interval since the last hit */
  chainKeepMul: 1.5,
  finisherKb: 1.8,
  /** a skill pressed up to this long before it is ready fires as soon as it is */
  skillBufferMs: 150,
  /** Up or Down while casting tilts bolts by this much (deg) */
  aimDeg: 38,
  /** a down-strike hit bounces the Hero up at this x the jump velocity */
  downBounce: 0.8,
  /** the small forward step of a swing, only when standing (px/s, ms) */
  stepVx: 60,
  stepMs: 80,
  /** up / down attack boxes (px) */
  upReach: { dx: 46, dyMin: 10, dyMax: 130 },
  downReach: { dx: 30, below: 90 },
  dash: { speed: 330, ms: 170, iframesMs: 220, cooldownMs: 550 },
};

/** `?combat=classic` (read once). Guarded so the logic tests, which run without a window, get the new behaviour. */
export const classicCombat = (): boolean =>
  typeof location !== 'undefined' && new URLSearchParams(location.search).get('combat') === 'classic';

/** The chain step (0 slash, 1 slash, 2 finisher) of the next basic attack, given the one before and the time since it. */
export function nextChainStep(prev: number, sinceLastMs: number, intervalMs: number): number {
  if (sinceLastMs > intervalMs * COMBAT.chainKeepMul) return 0;
  return (prev + 1) % COMBAT.chainLength;
}

/** Recovery after chain step `step`, from the normal attack interval. */
export const chainRecoveryMs = (step: number, intervalMs: number): number =>
  step < COMBAT.chainLength - 1 ? intervalMs * (COMBAT.chainLinkMs / 830) : intervalMs;

/** Bolt tilt in degrees (negative = up) from the held Up / Down keys; Down only counts in the air (on the ground it crouches). */
export function aimDeg(up: boolean, down: boolean, grounded: boolean): number {
  if (up && !down) return -COMBAT.aimDeg;
  if (down && !up && !grounded) return COMBAT.aimDeg;
  return 0;
}

/** Whether a press that is `waitMs` from ready should be kept (buffered) rather than dropped. */
export const bufferable = (waitMs: number): boolean => waitMs > 0 && waitMs <= COMBAT.skillBufferMs;
