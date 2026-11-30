// Deterministic Frame-Data & Tactical Combat Balance Calculator.
// Computes startup frames, active window, hit-stop, recovery, mana cost, damage, and interrupt rating from a MoveRecipe.

import { normalizeRecipe } from "./recipe.js";
import { STANCES } from "./stances.js";

export function analyzeMoveBalance(rawRecipe) {
  const r = normalizeRecipe(rawRecipe);
  const stance = STANCES[r.stance] ?? STANCES.spell_hurl;

  const windupSec = Number((r.windup.enabled ? r.windup.duration : 0.16).toFixed(2));
  const deliverySec = Number((r.delivery.enabled ? r.delivery.duration : 0.18).toFixed(2));
  const hitStopSec = Number(r.hit.stop.toFixed(2));
  const recoverySec = Number(r.recoveryDur.toFixed(2));
  const totalSec = Number((windupSec + deliverySec + hitStopSec + recoverySec).toFixed(2));

  // Frame counts at 60fps for standard fighting-game frame data readability
  const startupFrames = Math.round(windupSec * 60);
  const activeFrames = Math.round((deliverySec * 0.4) * 60);
  const hitStopFrames = Math.round(hitStopSec * 60);
  const recoveryFrames = Math.round(recoverySec * 60);

  // Balance formula: longer windup + heavier stance + higher amp + bigger impact = higher damage & mana cost
  const weight = stance.weight ?? 1.0;
  const ampBonus = r.hit.amp * 6;
  const windupMult = 0.7 + windupSec * 1.1;
  const impactBonus = r.impact.enabled ? (r.impact.fxId.includes("big") || r.impact.fxId.includes("nuke") || r.impact.fxId.includes("meteor") ? 24 : 12) : 0;

  const baseDamage = Math.round((24 * weight * windupMult) + ampBonus + impactBonus + Math.abs(r.hit.push) * 3);
  const manaCost = Math.max(10, Math.round(12 + baseDamage * 0.38 + (r.windup.enabled ? 4 : 0) + (r.impact.enabled ? 6 : 0)));
  const stunPower = Math.round(r.hit.stop * 100 + r.hit.amp * 5);

  // Faster startup yields higher interrupt speed rating
  const interruptSpeed = startupFrames <= 16 ? "FAST (Anti-Cast)" : startupFrames <= 27 ? "MEDIUM" : "HEAVY (Telegraphed)";
  const dps = Number((baseDamage / Math.max(0.5, totalSec)).toFixed(1));

  return {
    element: r.element,
    stanceLabel: stance.label,
    startupSec: windupSec,
    activeSec: deliverySec,
    hitStopSec,
    recoverySec,
    totalSec,
    startupFrames,
    activeFrames,
    hitStopFrames,
    recoveryFrames,
    baseDamage,
    manaCost,
    stunPower,
    interruptSpeed,
    dps,
    trajectory: r.delivery.trajectory,
  };
}
