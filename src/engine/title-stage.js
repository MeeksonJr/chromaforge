// Animated Game Title Diorama (campfire + aurora + fireflies + hero) & Character Creator Pedestal.

import {
  createFrame,
  clearFrame,
  createFx,
  composite,
  backdrop,
  posed,
  READY,
  skeleton,
} from "../../vendor/pixelfx/src/core/index.js";
import { hex, mix, luma } from "../../vendor/pixelfx/src/core/color.js";
import { getEffect } from "./catalog.js";
import { CombatantRig, STAGE_W, STAGE_H, FLOOR_Y } from "./combatant.js";
import { blitWeatherLayer } from "./stage.js";
import { DiceRollerOverlay } from "./dice-overlay.js";
import { drawCosmeticsBack, drawCosmeticsFront, normalizeCosmetics } from "./cosmetics.js";

/**
 * Merges a stone ground strip from `ground` backdrop below floorY onto `sky` backdrop above floorY
 * so the Title Screen shows a starry night sky AND a solid stone ledge under the campfire.
 */
function buildTitleBackdrop(w, h, floorY) {
  const sky = backdrop("sky", w, h, floorY);
  const ground = backdrop("ground", w, h, floorY);
  for (let y = floorY; y < h; y++) {
    for (let x = 0; x < w; x++) {
      sky[y * w + x] = ground[y * w + x];
    }
  }
  return sky;
}

export class TitleStage {
  constructor(heroProfile) {
    this.w = STAGE_W;
    this.h = STAGE_H;
    this.frame = createFrame(this.w, this.h);
    this.rgba = new Uint8ClampedArray(this.w * this.h * 4);
    this.bgCache = buildTitleBackdrop(this.w, this.h, FLOOR_Y);

    const auroraMod = getEffect("weather/aurora");
    const fireflyMod = getEffect("weather/fireflies");
    const campMod = getEffect("fire/campfire");

    this.auroraFrame = auroraMod ? createFrame(...(auroraMod.meta?.size ?? [320, 180])) : null;
    this.auroraFx = auroraMod
      ? createFx(auroraMod, { x: auroraMod.meta.origin[0], y: auroraMod.meta.origin[1], seed: 7 })
      : null;

    this.fireflyFrame = fireflyMod ? createFrame(...(fireflyMod.meta?.size ?? [320, 180])) : null;
    this.fireflyFx = fireflyMod
      ? createFx(fireflyMod, { x: fireflyMod.meta.origin[0], y: fireflyMod.meta.origin[1], seed: 11 })
      : null;

    this.campFx = campMod ? createFx(campMod, { x: 224, y: FLOOR_Y, seed: 19 }) : null;

    this.hero = new CombatantRig({
      id: "title-hero",
      name: heroProfile?.name ?? "Kaelen",
      x: 126,
      flip: false,
      tint: heroProfile?.tint ?? "#4ce8d8",
      weapon: heroProfile?.weapon ?? "sword",
      twoHanded: !!heroProfile?.twoHanded,
      cosmetics: normalizeCosmetics(heroProfile?.cosmetics, heroProfile?.classId ?? "spellblade"),
    });
    this.clock = 0;
  }

  syncHero(heroProfile) {
    if (!heroProfile) return;
    this.hero.name = heroProfile.name;
    this.hero.tint = heroProfile.tint ? hex(heroProfile.tint) : null;
    this.hero.weapon = heroProfile.weapon ?? "sword";
    this.hero.twoHanded = !!heroProfile.twoHanded;
    this.hero.setCosmetics(heroProfile.cosmetics, heroProfile.classId ?? "spellblade");
  }

  step(dt) {
    this.clock += dt;
    if (this.auroraFx) this.auroraFx.update(dt);
    if (this.fireflyFx) this.fireflyFx.update(dt);
    if (this.campFx) this.campFx.update(dt);
    this.hero.step(dt);
  }

  render() {
    clearFrame(this.frame);
    if (this.auroraFx) blitWeatherLayer(this.auroraFx, this.auroraFrame, this.frame, "back", FLOOR_Y);
    if (this.fireflyFx) blitWeatherLayer(this.fireflyFx, this.fireflyFrame, this.frame, "back", FLOOR_Y);
    if (this.campFx) this.campFx.draw(this.frame, "back");

    this.hero.draw(this.frame);

    if (this.campFx) this.campFx.draw(this.frame, "front");
    if (this.fireflyFx) blitWeatherLayer(this.fireflyFx, this.fireflyFrame, this.frame, "front", FLOOR_Y);

    composite(this.frame, this.rgba, this.bgCache);
    return this.rgba;
  }
}

export class CharacterPreviewStage {
  constructor(heroProfile) {
    this.w = 220;
    this.h = 170;
    this.floorY = 136;
    this.frame = createFrame(this.w, this.h);
    this.rgba = new Uint8ClampedArray(this.w * this.h * 4);
    this.bgCache = backdrop("ground", this.w, this.h, this.floorY);

    const runeMod = getEffect("arcane/rune-circle");
    this.runeFx = runeMod ? createFx(runeMod, { x: 110, y: this.floorY, seed: 5 }) : null;
    this.dice = new DiceRollerOverlay();

    this.tintHex = heroProfile?.tint ?? "#4ce8d8";
    this.weapon = heroProfile?.weapon ?? "sword";
    this.twoHanded = !!heroProfile?.twoHanded;
    this.cosmetics = normalizeCosmetics(heroProfile?.cosmetics, heroProfile?.classId ?? "spellblade");

    this.spin = false;
    this.yaw = 0;
    this.flourishT = 0;
    this.clock = 0;
  }

  syncHero(heroProfile) {
    if (!heroProfile) return;
    this.tintHex = heroProfile.tint ?? "#4ce8d8";
    this.weapon = heroProfile.weapon ?? "sword";
    this.twoHanded = !!heroProfile.twoHanded;
    this.cosmetics = normalizeCosmetics(heroProfile.cosmetics, heroProfile.classId ?? "spellblade");
  }

  triggerFlourish() {
    this.flourishT = 0.55;
  }

  triggerTestRoll(roll) {
    this.dice.trigger({
      finalValue: roll.raw,
      isNat20: roll.isNat20,
      isNat1: roll.isNat1,
      label: roll.isNat20 ? "NAT 20!" : roll.isNat1 ? "FUMBLE!" : `ROLL ${roll.raw}`,
      x: 110,
      y: 36,
    });
  }

  step(dt) {
    this.clock += dt;
    if (this.runeFx) this.runeFx.update(dt);
    if (this.spin) this.yaw = (this.yaw + dt * 2.1) % (Math.PI * 2);
    if (this.flourishT > 0) this.flourishT = Math.max(0, this.flourishT - dt);
    this.dice.step(dt);
  }

  render() {
    clearFrame(this.frame);
    if (this.runeFx) this.runeFx.draw(this.frame, "back");

    const wpn = this.weapon && this.weapon !== "none" ? this.weapon : undefined;
    const breath = Math.floor(this.clock * 3) & 1;
    let pose = {
      ...READY,
      weapon: wpn,
      two: this.twoHanded,
      yaw: this.yaw,
      crouch: READY.crouch + breath,
      fy: READY.fy + breath,
      by: READY.by + breath,
      sa: wpn ? -0.75 : 0,
    };

    if (this.flourishT > 0) {
      const u = 1 - this.flourishT / 0.55;
      pose = {
        ...pose,
        crouch: 5,
        lean: u < 0.4 ? -4 : 6,
        fx: u < 0.4 ? -6 : 15,
        fy: u < 0.4 ? -32 : -18,
        sa: u < 0.4 ? -2.4 : 0.45,
      };
    }

    const r = posed(pose);
    const skel = skeleton(pose);
    const bx = 110;
    const by = this.floorY;
    const tintCol = hex(this.tintHex);

    // Shadow
    for (let dy = 0; dy < 2; dy++) {
      for (let x = -10 + dy * 2; x <= 10 - dy * 2; x++) {
        const i = (by + dy) * this.w + (bx + x);
        if (i >= 0 && i < this.frame.color.length) {
          this.frame.color[i] = (this.frame.color[i] & 0xffffff) | (110 << 24);
        }
      }
    }

    drawCosmeticsBack(this.frame, skel.joints, {
      bx,
      by,
      flip: false,
      tintCol,
      clock: this.clock,
      vx: 0,
      cosmetics: this.cosmetics,
    });

    for (let i = 0; i < r.n; i++) {
      const px = bx + r.xs[i];
      const py = by + r.ys[i];
      if (px < 0 || py < 0 || px >= this.w || py >= this.h) continue;
      let col = r.color[i];
      if (!r.ink[i] && luma(col) > 0.15 && luma(col) < 0.88) {
        col = mix(col, tintCol, 0.42);
      }
      this.frame.color[py * this.w + px] = col;
    }

    drawCosmeticsFront(this.frame, skel.joints, {
      bx,
      by,
      flip: false,
      tintCol,
      clock: this.clock,
      vx: 0,
      cosmetics: this.cosmetics,
    });

    if (this.runeFx) this.runeFx.draw(this.frame, "front");
    this.dice.draw(this.frame);

    composite(this.frame, this.rgba, this.bgCache);
    return this.rgba;
  }
}
