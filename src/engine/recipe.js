// Compiles serializable ChromaForge MoveRecipe JSON into authentic pixelfx { meta, act, create } modules.

import { chain } from "../../vendor/pixelfx/src/core/chain.js";
import { PAL, fit, toHex } from "../../vendor/pixelfx/src/core/color.js";
import { getEffect, inferDeliveryKind, inferElement, skinForElement, statusForElement } from "./catalog.js";
import { STANCES } from "./stances.js";

export const DEFAULT_CANVAS = {
  size: [356, 244],
  origin: [72, 198],
  targetX: 165,
};

export function resolvePaletteRamp(paletteInput) {
  if (Array.isArray(paletteInput) && paletteInput.length >= 2) {
    return fit(paletteInput, 7).map(toHex);
  }
  if (typeof paletteInput === "string" && PAL[paletteInput]) {
    return fit(PAL[paletteInput], 7).map(toHex);
  }
  return fit(PAL.fire, 7).map(toHex);
}

export function normalizeRecipe(raw = {}) {
  const palette = raw.palette ?? "fire";
  const deliveryFx = raw.delivery?.fxId ?? "fire/fireball";
  const inferredKind = raw.delivery?.trajectory ?? inferDeliveryKind(deliveryFx);
  const element = raw.element ?? inferElement(palette, `${deliveryFx} ${raw.impact?.fxId ?? ""}`);
  const stanceId = STANCES[raw.stance] ? raw.stance : "spell_hurl";
  const stanceObj = STANCES[stanceId];
  const weapon = raw.weapon ?? stanceObj.defaultWeapon ?? "none";

  const windupDur = Math.max(0.16, Math.min(0.9, Number(raw.windup?.duration ?? 0.42)));
  const deliveryDur = Math.max(0.18, Math.min(1.2, Number(raw.delivery?.duration ?? 0.45)));
  const impactDur = Math.max(0.3, Math.min(1.8, Number(raw.impact?.duration ?? 0.85)));
  const recoveryDur = Math.max(0.25, Math.min(1.0, Number(raw.recoveryDur ?? 0.45)));

  return {
    id: raw.id ?? "custom/forged-move",
    name: String(raw.name ?? "Forged Spell").slice(0, 32),
    seed: Number.isFinite(raw.seed) ? raw.seed : 7,
    stance: stanceId,
    weapon,
    twoHanded: raw.twoHanded ?? stanceObj.twoHanded,
    palette,
    element,
    dashDist: Math.max(0, Math.min(60, Number(raw.dashDist ?? (inferredKind === "melee_local" ? 32 : 0)))),
    targetX: Math.max(70, Math.min(210, Number(raw.targetX ?? DEFAULT_CANVAS.targetX))),
    recoveryDur,
    windup: {
      fxId: raw.windup?.fxId ?? "arcane/spell-charge",
      duration: windupDur,
      enabled: raw.windup?.enabled !== false,
    },
    delivery: {
      fxId: deliveryFx,
      duration: deliveryDur,
      trajectory: inferredKind, // "projectile" | "lob_arc" | "beam" | "melee_local" | "instant_target"
      arcHeight: Number(raw.delivery?.arcHeight ?? 36),
      offsetY: Number(raw.delivery?.offsetY ?? -22),
      enabled: raw.delivery?.enabled !== false,
    },
    impact: {
      fxId: raw.impact?.fxId ?? "explosions/small-explosion",
      duration: impactDur,
      enabled: raw.impact?.enabled !== false,
    },
    hit: {
      stop: Math.max(0, Math.min(0.28, Number(raw.hit?.stop ?? 0.14))),
      shake: Math.max(0.05, Math.min(0.6, Number(raw.hit?.shake ?? 0.28))),
      amp: Math.max(0, Math.min(6, Number(raw.hit?.amp ?? 3))),
      push: Math.max(-4.5, Math.min(5.0, Number(raw.hit?.push ?? 2.8))),
      straw: Math.max(0, Math.min(48, Math.round(Number(raw.hit?.straw ?? 22)))),
      skin: raw.hit?.skin ?? skinForElement(element),
      statusFxId: raw.hit?.statusFxId ?? statusForElement(element),
    },
  };
}

/**
 * Compiles a MoveRecipe into a genuine pixelfx module: { id, meta, act, create }.
 * Note: pixelfx's act timing treats t = 0 as the start of the effect (`chain`), and negative t as windup.
 * We start the windup VFX at t = 0.02 (during the character's charge pose), release delivery at t = releaseT,
 * and trigger impact at t = hitT.
 */
export function compileRecipe(rawRecipe, overrides = {}) {
  const recipe = normalizeRecipe(rawRecipe);
  const ramp = resolvePaletteRamp(overrides.palette ?? recipe.palette);
  const TX = overrides.targetX ?? recipe.targetX;

  const windupMod = recipe.windup.enabled ? getEffect(recipe.windup.fxId) : null;
  const deliveryMod = recipe.delivery.enabled ? getEffect(recipe.delivery.fxId) : null;
  const impactMod = recipe.impact.enabled ? getEffect(recipe.impact.fxId) : null;

  const chargeTime = windupMod ? Math.min(recipe.windup.duration, 0.7) : 0.12;
  const releaseT = Number((0.08 + chargeTime * 0.72).toFixed(3));
  const deliverySpan = deliveryMod ? recipe.delivery.duration : 0.08;
  const hitT = Number((releaseT + (recipe.delivery.trajectory === "melee_local" ? Math.min(0.14, deliverySpan * 0.35) : deliverySpan * 0.85)).toFixed(3));

  const cues = [];
  if (windupMod) {
    cues.push({
      fx: windupMod,
      t: 0.02,
      until: releaseT + 0.05,
      x: 4,
      y: recipe.delivery.trajectory === "projectile" ? -20 : 0,
      palette: ramp,
    });
  }

  if (deliveryMod) {
    const startX = Math.min(44, 18 + recipe.dashDist * 0.45);
    const startY = recipe.delivery.offsetY;
    const traj = recipe.delivery.trajectory;
    const flyDur = Math.max(0.12, hitT - releaseT);

    if (traj === "projectile") {
      cues.push({
        fx: deliveryMod,
        t: releaseT,
        until: hitT + 0.02,
        x: (t) => {
          const u = Math.max(0, Math.min(1, (t - releaseT) / flyDur));
          return startX + (TX - startX) * u;
        },
        y: startY,
        palette: ramp,
      });
    } else if (traj === "lob_arc") {
      const arcH = recipe.delivery.arcHeight;
      cues.push({
        fx: deliveryMod,
        t: releaseT,
        until: hitT + 0.02,
        x: (t) => {
          const u = Math.max(0, Math.min(1, (t - releaseT) / flyDur));
          return startX + (TX - startX) * u;
        },
        y: (t) => {
          const u = Math.max(0, Math.min(1, (t - releaseT) / flyDur));
          return startY - Math.sin(u * Math.PI) * arcH;
        },
        palette: ramp,
      });
    } else if (traj === "instant_target") {
      cues.push({
        fx: deliveryMod,
        t: releaseT,
        until: releaseT + deliverySpan,
        x: TX,
        y: 0,
        palette: ramp,
      });
    } else if (traj === "beam") {
      cues.push({
        fx: deliveryMod,
        t: releaseT,
        until: releaseT + deliverySpan,
        x: startX,
        y: startY,
        palette: ramp,
      });
    } else {
      // melee_local
      const meleeX = Math.min(TX - 16, Math.max(24, recipe.dashDist + 16));
      cues.push({
        fx: deliveryMod,
        t: releaseT,
        until: releaseT + deliverySpan,
        x: meleeX,
        y: 0,
        palette: ramp,
      });
    }
  }

  if (impactMod) {
    const impactEnd = hitT + Math.min(impactMod.meta?.duration ?? 1, recipe.impact.duration);
    cues.push({
      fx: impactMod,
      t: hitT,
      until: impactEnd,
      x: TX,
      y: 0,
      palette: ramp,
    });
  }

  // Ensure total duration allows all effects + particles to finish cleanly with zero stuck pixels
  const maxCueEnd = cues.reduce((acc, c) => Math.max(acc, c.until), hitT + 0.5);
  const duration = Number((maxCueEnd + 0.35).toFixed(3));

  const stance = STANCES[recipe.stance] ?? STANCES.spell_hurl;
  const poses = stance.buildPoses({
    windupDur: Math.max(0.24, chargeTime * 0.8),
    releaseT,
    hitT,
    recoveryDur: recipe.recoveryDur,
    weapon: recipe.weapon,
    two: recipe.twoHanded,
    dashDist: recipe.dashDist,
  });

  // Add a clean end keyframe at duration so actSpan matches duration
  const lastPose = poses[poses.length - 1];
  if (lastPose[0] < duration) {
    poses.push([duration, { ...lastPose[1] }]);
  }

  const hits = [
    {
      t: hitT,
      stop: recipe.hit.stop,
      shake: recipe.hit.shake,
      amp: recipe.hit.amp,
      push: recipe.hit.push,
      straw: recipe.hit.straw,
      skin: recipe.hit.skin,
    },
  ];
  if (recipe.hit.skin) {
    hits.push({ t: Math.max(hitT + 0.4, duration - 0.15), push: 0, straw: 0, flash: 0, skin: null });
  }

  const dust = recipe.dashDist > 12 ? [{ t: releaseT, x: 10, n: 6, dir: -1 }] : [];

  const meta = {
    name: recipe.name,
    desc: `ChromaForge ${recipe.element} ${stance.label} move`,
    tags: ["move", "chromaforge", recipe.element, "one-shot"],
    size: [...DEFAULT_CANVAS.size],
    origin: [...DEFAULT_CANVAS.origin],
    duration,
    loop: false,
    fps: 30,
    bg: "ground",
    actor: 2,
    options: { seed: recipe.seed, palette: ramp },
  };

  const act = {
    target: { x: TX },
    poses,
    hits,
    dust,
  };

  const create = (o = {}) => {
    // Allow runtime palette override if caller passes a custom palette
    const activeRamp = o.palette ? resolvePaletteRamp(o.palette) : ramp;
    const boundCues = cues.map((c) => ({ ...c, palette: activeRamp }));
    return chain(boundCues)(o);
  };

  return {
    id: recipe.id,
    recipe,
    ramp,
    timing: { releaseT, hitT, duration, targetX: TX },
    meta,
    act,
    create,
  };
}

export const STARTER_RECIPES = [
  normalizeRecipe({
    id: "custom/solar-fireball",
    name: "Solar Fireball Hurl",
    stance: "spell_hurl",
    weapon: "none",
    palette: "fire",
    dashDist: 10,
    windup: { fxId: "arcane/spell-charge", duration: 0.45 },
    delivery: { fxId: "fire/fireball", duration: 0.42, trajectory: "projectile", offsetY: -22 },
    impact: { fxId: "explosions/small-explosion", duration: 0.9 },
    hit: { stop: 0.15, shake: 0.3, amp: 3, push: 3.2, straw: 26, skin: "char" },
  }),
  normalizeRecipe({
    id: "custom/glacial-scythe",
    name: "Glacial Scythe Reap",
    stance: "scythe_reap",
    weapon: "scythe",
    twoHanded: true,
    palette: "ice",
    dashDist: 44,
    windup: { fxId: "ice/ice-crystal", duration: 0.38 },
    delivery: { fxId: "melee/scythe-reap", duration: 0.45, trajectory: "melee_local", offsetY: 0 },
    impact: { fxId: "ice/frost-nova", duration: 0.95 },
    hit: { stop: 0.16, shake: 0.25, amp: 3, push: -2.8, straw: 20, skin: "ice" },
  }),
  normalizeRecipe({
    id: "custom/cyber-volt-cleave",
    name: "Cyber Volt Cleave",
    stance: "overhead_cleave",
    weapon: "greatsword",
    twoHanded: true,
    palette: "cyber",
    dashDist: 40,
    windup: { fxId: "lightning/charge-up", duration: 0.42 },
    delivery: { fxId: "melee/heavy-cleave", duration: 0.45, trajectory: "melee_local", offsetY: 0 },
    impact: { fxId: "lightning/lightning-strike", duration: 0.85 },
    hit: { stop: 0.18, shake: 0.32, amp: 4, push: 3.6, straw: 28, skin: "shock" },
  }),
  normalizeRecipe({
    id: "custom/venom-flurry",
    name: "Venom Fang Flurry",
    stance: "rapid_flurry",
    weapon: "dagger",
    twoHanded: false,
    palette: "poison",
    dashDist: 38,
    windup: { fxId: "shadow/hex-sigil", duration: 0.22 },
    delivery: { fxId: "melee/dagger-flurry", duration: 0.38, trajectory: "melee_local", offsetY: 0 },
    impact: { fxId: "nature/acid-splash", duration: 0.75 },
    hit: { stop: 0.08, shake: 0.18, amp: 2, push: 1.8, straw: 16, skin: "poison" },
  }),
  normalizeRecipe({
    id: "custom/astral-barrage",
    name: "Astral Starfall Arrow",
    stance: "bow_shot",
    weapon: "bow",
    twoHanded: false,
    palette: "arcane",
    dashDist: 0,
    windup: { fxId: "arcane/magic-circle-cast", duration: 0.36 },
    delivery: { fxId: "projectiles/arrow", duration: 0.34, trajectory: "projectile", offsetY: -24 },
    impact: { fxId: "arcane/mana-burst", duration: 0.9 },
    hit: { stop: 0.11, shake: 0.22, amp: 2, push: 2.2, straw: 18, skin: "shadow" },
  }),
  normalizeRecipe({
    id: "custom/crimson-meteor-slam",
    name: "Crimson Meteor Slam",
    stance: "ground_slam",
    weapon: "hammer",
    twoHanded: true,
    palette: "lava",
    dashDist: 36,
    windup: { fxId: "fire/fire-ring", duration: 0.55 },
    delivery: { fxId: "melee/hammer-smash", duration: 0.45, trajectory: "melee_local", offsetY: 0 },
    impact: { fxId: "explosions/big-explosion", duration: 1.1 },
    hit: { stop: 0.22, shake: 0.4, amp: 5, push: 4.2, straw: 36, skin: "char" },
  }),
];
