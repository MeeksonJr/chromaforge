// Independent 3D IK Fighter Rig for ChromaForge Arena & Ghost Duels.
// Renders pixelfx's 3D IK skeleton with custom armor tints, hit-flash, spring knockback, and status effects.

import { posed, STAND, SKINS } from "../../vendor/pixelfx/src/core/act.js";
import { poseAt, READY, skeleton } from "../../vendor/pixelfx/src/core/index.js";
import { hex, mix, luma } from "../../vendor/pixelfx/src/core/color.js";
import { createFx } from "../../vendor/pixelfx/src/core/fx.js";
import { getEffect } from "./catalog.js";
import { drawCosmeticsBack, drawCosmeticsFront, normalizeCosmetics } from "./cosmetics.js";

export const STAGE_W = 356;
export const STAGE_H = 244;
export const FLOOR_Y = 198;

export class CombatantRig {
  constructor({
    id,
    name,
    x,
    flip = false,
    tint = null,
    weapon = "sword",
    twoHanded = false,
    cosmetics = null,
    overdriveReady = false,
    maxHp = 220,
    maxMana = 100,
  } = {}) {
    this.id = id ?? "fighter";
    this.name = name ?? "Fighter";
    this.baseX = x ?? 72;
    this.flip = flip;
    this.tint = tint ? hex(tint) : null;
    this.weapon = weapon;
    this.twoHanded = twoHanded;
    this.cosmetics = cosmetics ? normalizeCosmetics(cosmetics) : null;
    this.overdriveReady = !!overdriveReady;

    this.maxHp = maxHp;
    this.hp = maxHp;
    this.maxMana = maxMana;
    this.mana = maxMana;

    this.clock = 0;
    this.state = "idle"; // "idle" | "windup" | "active" | "recovery" | "stunned"
    this.stateTime = 0;

    // Active move playback
    this.activeTrack = null;
    this.moveT = 0;
    this.moveMeta = null;

    // Spring knockback & hit reaction
    this.knockX = 0;
    this.knockVx = 0;
    this.flashT = 0;
    this.skin = null;
    this.skinT = 0;
    this.shiverT = 0;

    // Active elemental status overlay (e.g. "status/burning")
    this.statusId = null;
    this.statusFx = null;
    this.statusTimer = 0;
  }

  applyHit({ push = 2.0, flash = 0.08, skin = null, skinDur = 3.0, shiver = 0.25, statusFxId = null } = {}) {
    const dir = this.flip ? 1 : -1;
    this.knockVx += dir * push * 26;
    this.flashT = Math.max(this.flashT, flash);
    if (skin) {
      this.skin = skin;
      this.skinT = skinDur;
    }
    if (shiver > 0) this.shiverT = Math.max(this.shiverT, shiver);
    if (statusFxId) {
      this.setStatus(statusFxId, skinDur);
    }
  }

  setTint(hexStr) {
    this.tint = hexStr ? hex(hexStr) : null;
  }

  setCosmetics(cosmetics, classId = "spellblade") {
    this.cosmetics = cosmetics ? normalizeCosmetics(cosmetics, classId) : null;
  }

  setStatus(statusFxId, dur = 4.0) {
    const mod = getEffect(statusFxId);
    if (!mod) return;
    this.statusId = statusFxId;
    this.statusTimer = dur;
    this.statusFx = createFx(mod, { x: this.currentX(), y: FLOOR_Y, flip: this.flip, seed: 11 });
  }

  clearStatus() {
    this.statusId = null;
    this.statusFx = null;
    this.statusTimer = 0;
    this.skin = null;
    this.skinT = 0;
  }

  startPoseTrack(poses, startTime = -0.35, weaponOverride = undefined, twoOverride = undefined) {
    this.activeTrack = poses;
    this.moveT = startTime;
    if (weaponOverride !== undefined) this.weapon = weaponOverride;
    if (twoOverride !== undefined) this.twoHanded = twoOverride;
  }

  clearPoseTrack() {
    this.activeTrack = null;
    this.moveT = 0;
  }

  step(dt) {
    this.clock += dt;
    // Spring physics for horizontal knockback recovery
    this.knockVx += (-85 * this.knockX - 10 * this.knockVx) * dt;
    this.knockX += this.knockVx * dt;
    if (Math.abs(this.knockX) < 0.05 && Math.abs(this.knockVx) < 0.2) {
      this.knockX = 0;
      this.knockVx = 0;
    }
    if (this.flashT > 0) this.flashT = Math.max(0, this.flashT - dt);
    if (this.shiverT > 0) this.shiverT = Math.max(0, this.shiverT - dt);
    if (this.skinT > 0) {
      this.skinT -= dt;
      if (this.skinT <= 0) this.skin = null;
    }
    if (this.statusFx) {
      this.statusTimer -= dt;
      this.statusFx.options.x = this.currentX();
      this.statusFx.options.y = FLOOR_Y;
      this.statusFx.update(dt);
      if (this.statusTimer <= 0) this.clearStatus();
    }
  }

  currentX() {
    const shiver = this.shiverT > 0 ? (Math.floor(this.clock * 32) & 1 ? 1 : -1) : 0;
    const poseOffset = this.activeTrack ? (poseAt(this.activeTrack, this.moveT).x ?? 0) * (this.flip ? -1 : 1) : 0;
    return Math.round(this.baseX + this.knockX + shiver + poseOffset);
  }

  currentPose() {
    if (this.activeTrack) {
      return poseAt(this.activeTrack, this.moveT);
    }
    const breath = Math.floor(this.clock * 3) & 1;
    const wpn = this.weapon && this.weapon !== "none" ? this.weapon : undefined;
    const stunLean = this.state === "stunned" ? -4 : 0;
    return {
      ...READY,
      weapon: wpn,
      two: this.twoHanded,
      crouch: READY.crouch + breath + (this.state === "stunned" ? 3 : 0),
      lean: stunLean,
      fy: READY.fy + breath,
      by: READY.by + breath,
      sa: wpn ? -0.75 : 0,
    };
  }

  draw(frame) {
    const W = frame.w;
    const H = frame.h;
    const q = this.currentPose();
    const rx = Math.round(q.x ?? 0);
    const ry = Math.round(q.y ?? 0);
    const bx = Math.round(this.baseX + this.knockX + (this.shiverT > 0 ? (Math.floor(this.clock * 32) & 1 ? 1 : -1) : 0) + (this.flip ? -rx : rx));
    const by = FLOOR_Y + ry;

    // Ground shadow
    const hw = 10 + (Math.abs((q.ffx ?? 0) - (q.fbx ?? 0)) >> 1);
    for (let dy = 0; dy < 2; dy++) {
      for (let x = -hw + dy * 2; x <= hw - dy * 2; x++) {
        const px = bx + x;
        const py = FLOOR_Y + dy;
        if (px < 0 || px >= W || py < 0 || py >= H) continue;
        const i = py * W + px;
        frame.color[i] = (frame.color[i] & 0xffffff) | (Math.max(frame.color[i] >>> 24, 110) << 24);
      }
    }

    if (this.statusFx) {
      this.statusFx.draw(frame, "back");
    }

    const r = posed(q);
    const skinEntry = this.flashT > 0 ? SKINS.flash : this.skin && SKINS[this.skin] ? SKINS[this.skin] : null;
    const skel = this.cosmetics || this.overdriveReady ? skeleton(q) : null;
    if (skel?.joints) {
      drawCosmeticsBack(frame, skel.joints, {
        bx,
        by,
        flip: this.flip,
        tintCol: this.tint,
        clock: this.clock,
        vx: this.knockVx,
        cosmetics: this.cosmetics,
        skinEntry,
      });
    }

    for (let i = 0; i < r.n; i++) {
      const px = this.flip ? bx - r.xs[i] - 1 : bx + r.xs[i];
      const py = by + r.ys[i];
      if (px < 0 || py < 0 || px >= W || py >= H) continue;
      let col = r.color[i];
      // Apply subtle faction armor tint on mid-grey dummy pixels if configured
      if (this.tint && !r.ink[i] && luma(col) > 0.15 && luma(col) < 0.88) {
        col = mix(col, this.tint, 0.38);
      }
      if (skinEntry) {
        col = mix(col, skinEntry[0], skinEntry[1]);
      }
      frame.color[py * W + px] = col;
    }

    if (skel?.joints) {
      drawCosmeticsFront(frame, skel.joints, {
        bx,
        by,
        flip: this.flip,
        tintCol: this.tint,
        clock: this.clock,
        vx: this.knockVx,
        cosmetics: this.cosmetics,
        overdriveReady: this.overdriveReady,
        skinEntry,
      });
    }

    if (this.statusFx) {
      this.statusFx.draw(frame, "front");
    }
  }
}
