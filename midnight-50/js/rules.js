// ============================================================================
//  MIDNIGHT 50 — v0.8 pure quota rules (no DOM, no state)
//  Game clock 01:00 → 04:00 (3 game hours = CLOCK_BASE_TOTAL_SECONDS at ×1.0).
//    • by 02:00 (1 hour elapsed)  : captured >= q1  (else RELEASE = defeat)
//    • by 03:00 (2 hours elapsed) : captured >= q2  (else RELEASE = defeat)
//    • by 04:00 (final, 3 hours)  : captured >= q3  (clear; else RELEASE)
//  v0.8: the quota table is chosen by the clock speed (quotasFor(mult)), with
//  ×1.0 = 1800 s (30:00 · 1h=10:00) so the careful “じっくり” mode lasts ~30 min:
//    ×1.0 15/30/50 · ×1.25 15/30/50 · ×1.5 15/30/50 · ×2 12/24/36 · ×3 10/20/30.
// ============================================================================

import { QUOTAS } from './config.js?v=0.8.0';

/**
 * Evaluate every deadline against the current game hour (1..4 float).
 * `quotas` defaults to the ×1.0 table.
 * Returns:
 *   failed  : null | { hour, need, captured, short, key }  (first missed deadline)
 *   next    : null | { hour, need, captured, remaining, met, key } (next deadline ahead)
 *   cleared : number[]  (deadline hours already met and passed)
 */
export function evaluateQuotas(hourFloat, captured, quotas = QUOTAS) {
  const table = Array.isArray(quotas) && quotas.length ? quotas : QUOTAS;
  const cleared = [];
  let next = null;
  let failed = null;
  for (const q of table) {
    const reached = hourFloat >= q.hour - 1e-9;
    if (reached) {
      if (captured < q.need) {
        failed = { hour: q.hour, need: q.need, captured, short: q.need - captured, key: q.key };
        break;
      }
      cleared.push(q.hour);
    } else if (!next) {
      next = { hour: q.hour, need: q.need, captured, remaining: Math.max(0, q.need - captured), met: captured >= q.need, key: q.key };
    }
  }
  return { failed, next, cleared };
}

/** Real seconds remaining until the next deadline (Infinity if none). */
export function secondsToDeadline(next, hourFloat, totalSec) {
  if (!next) return Infinity;
  const realHour = totalSec / 3;
  return Math.max(0, (next.hour - hourFloat) * realHour);
}

/** True in the final 20% of the hour before an unmet deadline (HUD red blink). */
export function isQuotaUrgent(next, hourFloat, totalSec) {
  if (!next || next.met) return false;
  const realHour = totalSec / 3;
  const left = (next.hour - hourFloat) * realHour;
  return left <= realHour * 0.2;
}
