#!/usr/bin/env node
// Tier 1 QA Audit: Adapts pixelfx/tools/check.mjs rules to verify every ChromaForge MoveRecipe
// (3D IK bone reach shortfall, 12fps hand continuity, 24px canvas spill, clean exit, hit-stop sanity).

import {
  createFrame,
  clearFrame,
  createFx,
  createAct,
  poseAt,
} from "../vendor/pixelfx/src/core/index.js";
import { shortfall } from "../vendor/pixelfx/src/core/rig.js";
import { STARTER_RECIPES, compileRecipe } from "../src/engine/recipe.js";
import { GAUNTLET_FLOORS } from "../src/game/gauntlet.js";

const M = 24;
const hands = (q) => [q.fx ?? 7, q.fy ?? -14, q.bx ?? -8, q.by ?? -14];

function auditCompiledModule(mod) {
  const errs = [];
  const warns = [];
  const { meta, act } = mod;

  // 1. IK Reach (shortfall <= 3.5px)
  for (const [t, pose] of act.poses) {
    const s = shortfall(pose);
    if (s > 3.5) {
      errs.push(`IK shortfall ${s.toFixed(2)}px > 3.5px at t=${t}`);
    }
  }

  // 2. Hit-stop sanity & timeline order
  const first = act.poses[0][0];
  const last = act.poses[act.poses.length - 1][0];
  for (let i = 1; i < act.poses.length; i++) {
    if (act.poses[i][0] < act.poses[i - 1][0]) {
      errs.push(`Pose keys out of order at t=${act.poses[i][0]}`);
    }
  }
  for (const h of act.hits ?? []) {
    if (h.t < first || h.t > Math.max(last, meta.duration)) {
      errs.push(`Hit at t=${h.t} outside timeline [${first}, ${last}]`);
    }
    if (h.stop > 0.3) {
      errs.push(`Hit-stop ${h.stop}s > 0.30s stall limit`);
    }
  }

  // 3. 12fps hand continuity (no unflagged jumps > 30px)
  for (let i = 1; i < act.poses.length; i++) {
    const [t0] = act.poses[i - 1];
    const [t1, , how] = act.poses[i];
    if (how === "snap" || t1 - t0 < 1 / 12) continue;
    for (let t = t0; t < t1 - 1 / 12; t += 1 / 12) {
      const p = hands(poseAt(act.poses, t));
      const q = hands(poseAt(act.poses, t + 1 / 12));
      const d = Math.max(Math.hypot(p[0] - q[0], p[1] - q[1]), Math.hypot(p[2] - q[2], p[3] - q[3]));
      if (d > 30) {
        warns.push(`Hand jumped ${d.toFixed(1)}px in 1/12s at t=${t.toFixed(2)}`);
        break;
      }
    }
  }

  // 4. 24px margin canvas spill + clean completion
  const [W, H] = meta.size;
  const [OX, OY] = meta.origin;
  const big = createFrame(W + M * 2, H + M * 2, -M, -M);
  const fx = createFx(mod, { x: OX, y: OY, seed: meta.options.seed });
  const steps = Math.ceil(meta.duration * 30);
  let spilled = 0;
  for (let i = 0; i <= steps; i++) {
    if (i > 0) fx.update(1 / 30);
    clearFrame(big);
    fx.draw(big);
    for (let y = 0; y < big.h; y++) {
      for (let x = 0; x < big.w; x++) {
        if (x >= M && x < M + W && y >= M && y < M + H) continue;
        if (big.color[y * big.w + x] || (big.light[y * big.w + x] & 0xffffff)) {
          spilled++;
        }
      }
    }
  }
  if (spilled > 0) {
    warns.push(`Canvas margin spill: ${spilled} px outside ${W}x${H}`);
  }

  // 5. Act runs to done() without throwing
  const inst = createAct(mod, { x: OX, y: OY });
  const f = createFrame(W, H);
  for (let i = 0; i < 600 && !inst.done(); i++) {
    inst.update(1 / 30);
    if (i % 4 === 0) inst.draw(clearFrame(f));
  }
  if (!inst.done()) errs.push("createAct never reached done()");

  return { errs, warns };
}

const allRecipes = [
  ...STARTER_RECIPES,
  ...GAUNTLET_FLOORS.flatMap((fl) => fl.enemy.moves),
];

let failed = 0;
for (const recipe of allRecipes) {
  const mod = compileRecipe(recipe);
  const { errs, warns } = auditCompiledModule(mod);
  if (errs.length) {
    failed++;
    console.error(`FAIL  ${recipe.id} (${recipe.name}): ${errs.join("; ")}`);
  } else if (warns.length) {
    console.log(`WARN  ${recipe.id} (${recipe.name}): ${warns.join("; ")}`);
  } else {
    console.log(`OK    ${recipe.id} (${recipe.name})`);
  }
}

console.log(`\nAudited ${allRecipes.length} ChromaForge recipes: ${allRecipes.length - failed} pass, ${failed} fail.`);
process.exit(failed ? 1 : 0);
