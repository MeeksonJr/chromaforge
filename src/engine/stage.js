// Dual-Mode PixelFX Stage Compositor:
// 1. Studio Mode: Runs pixelfx createAct() with onion-skinning, 3D IK skeleton overlay, scrubbing, and audio cues.
// 2. Arena Mode: Runs Hero + Enemy CombatantRigs, Critters, Weather, Transitions, and In-Buffer Pixel HUD Popups.

import {
  createFrame,
  clearFrame,
  createFx,
  composite,
  backdrop,
  createAct,
  actSpan,
  posed,
  skeleton,
} from "../../vendor/pixelfx/src/core/index.js";
import { rasterText, textWidth } from "../../vendor/pixelfx/src/core/font.js";
import { hex } from "../../vendor/pixelfx/src/core/color.js";
import { getEffect } from "./catalog.js";
import { STAGE_W, STAGE_H, FLOOR_Y } from "./combatant.js";

function drawPixelText(frame, text, x, y, colorHex = "#ffffff", shadowHex = "#0b0a14", scale = 1, font = "mini") {
  const col = hex(colorHex);
  const shd = shadowHex ? hex(shadowHex) : 0;
  const { w, h, color } = frame;
  const plotPx = (px, py, c) => {
    for (let sy = 0; sy < scale; sy++) {
      for (let sx = 0; sx < scale; sx++) {
        const tx = px + sx;
        const ty = py + sy;
        if (tx >= 0 && ty >= 0 && tx < w && ty < h) color[ty * w + tx] = c;
      }
    }
  };
  if (shd) {
    rasterText(text, font, (gx, gy) => plotPx(x + gx * scale + 1, y + gy * scale + 1, shd));
  }
  rasterText(text, font, (gx, gy) => plotPx(x + gx * scale, y + gy * scale, col));
}

function drawSkeletonOverlay(frame, pose, originX, originY, flip) {
  const sk = skeleton(pose);
  const { w, h, color } = frame;
  const rx = Math.round(pose.x ?? 0);
  const ry = Math.round(pose.y ?? 0);
  const bx = originX + (flip ? -rx : rx);
  const by = originY + ry;
  const toScreen = (pt) => [
    Math.round(bx + (flip ? -pt[0] : pt[0])),
    Math.round(by + pt[1]),
  ];

  const boneCol = hex("#4ce8d8");
  const jointCol = hex("#ffe27a");
  const handleCol = hex("#f53cd1");

  const line = (x0, y0, x1, y1, c) => {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let i = 0; i <= steps; i++) {
      const px = Math.round(x0 + ((x1 - x0) * i) / steps);
      const py = Math.round(y0 + ((y1 - y0) * i) / steps);
      if (px >= 0 && py >= 0 && px < w && py < h) color[py * w + px] = c;
    }
  };

  for (const [a, b] of sk.bones) {
    const pA = toScreen(sk.joints[a]);
    const pB = toScreen(sk.joints[b]);
    line(pA[0], pA[1], pB[0], pB[1], boneCol);
  }
  for (const [name, pt] of Object.entries(sk.joints)) {
    const [px, py] = toScreen(pt);
    const isHandle = sk.handles.includes(name);
    const c = isHandle ? handleCol : jointCol;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!isHandle && (dx !== 0 || dy !== 0)) continue;
        const tx = px + dx;
        const ty = py + dy;
        if (tx >= 0 && ty >= 0 && tx < w && ty < h) color[ty * w + tx] = c;
      }
    }
  }
}

export class StudioStage {
  constructor() {
    this.w = STAGE_W;
    this.h = STAGE_H;
    this.frame = createFrame(this.w, this.h);
    this.rgba = new Uint8ClampedArray(this.w * this.h * 4);
    this.bgKind = "ground";
    this.bgCache = backdrop(this.bgKind, this.w, this.h, FLOOR_Y);

    this.mod = null;
    this.act = null;
    this.span = { from: 0, to: 1 };
    this.weatherFx = null;
    this.weatherId = "none";

    this.playing = true;
    this.loop = true;
    this.speed = 1.0;
    this.showBody = true;
    this.showTarget = true;
    this.showSkeleton = false;
    this.onionSkin = false;
    this.reducedMotion = false;
    this.prevPose = null;

    this.onAudioEvent = null;
    this._audioFired = { windup: false, release: false, hit: false };
    this.lastRenderMs = 0;
  }

  setBackdrop(kind) {
    this.bgKind = kind;
    this.bgCache = kind === "none" ? null : backdrop(kind, this.w, this.h, FLOOR_Y);
  }

  setWeather(weatherId) {
    this.weatherId = weatherId;
    if (!weatherId || weatherId === "none") {
      this.weatherFx = null;
      return;
    }
    const mod = getEffect(weatherId);
    if (mod) {
      this.weatherFx = createFx(mod, { x: Math.round(this.w / 2), y: Math.round(this.h / 2), seed: 13 });
    }
  }

  loadModule(mod, opts = {}) {
    this.mod = mod;
    this.span = actSpan(mod);
    const origin = mod.meta?.origin ?? [72, FLOOR_Y];
    this.act = createAct(mod, {
      x: origin[0],
      y: origin[1],
      seed: opts.seed ?? mod.meta?.options?.seed ?? 7,
      palette: opts.palette,
    });
    this._audioFired = { windup: false, release: false, hit: false };
    this.prevPose = null;
    this.render();
  }

  reset() {
    if (!this.mod) return;
    this.loadModule(this.mod);
  }

  seek(targetTime) {
    if (!this.mod) return;
    const clamped = Math.max(this.span.from, Math.min(this.span.to, targetTime));
    const origin = this.mod.meta?.origin ?? [72, FLOOR_Y];
    this.act = createAct(this.mod, {
      x: origin[0],
      y: origin[1],
      seed: this.mod.meta?.options?.seed ?? 7,
    });
    const stepDt = 1 / 60;
    let steps = 0;
    while (this.act.t < clamped && steps < 1200) {
      this.act.update(stepDt);
      steps++;
    }
    this.render();
  }

  step(dt) {
    if (!this.act) return;
    if (this.weatherFx) this.weatherFx.update(dt);
    if (!this.playing) return;

    const scaledDt = dt * this.speed;
    const prevT = this.act.t;
    this.prevPose = this.act.pose;
    this.act.update(scaledDt);

    // Trigger synchronized audio cues when crossing windup, release, and hit thresholds
    if (this.onAudioEvent && this.mod?.timing) {
      const { releaseT, hitT } = this.mod.timing;
      if (!this._audioFired.windup && prevT < 0 && this.act.t >= 0) {
        this._audioFired.windup = true;
        this.onAudioEvent("windup");
      }
      if (!this._audioFired.release && prevT < releaseT && this.act.t >= releaseT) {
        this._audioFired.release = true;
        this.onAudioEvent("release");
      }
      if (!this._audioFired.hit && prevT < hitT && this.act.t >= hitT) {
        this._audioFired.hit = true;
        this.onAudioEvent("impact");
      }
    }

    if (this.act.done()) {
      if (this.loop) {
        this.reset();
      } else {
        this.playing = false;
      }
    }
  }

  render() {
    const t0 = performance.now();
    clearFrame(this.frame);
    if (this.weatherFx) {
      this.weatherFx.draw(this.frame, "back");
    }

    if (this.act) {
      if (this.onionSkin && this.prevPose && this.showBody) {
        const origin = this.mod?.meta?.origin ?? [72, FLOOR_Y];
        const r = posed(this.prevPose);
        const rx = Math.round(this.prevPose.x ?? 0);
        const ry = Math.round(this.prevPose.y ?? 0);
        const bx = origin[0] + rx;
        const by = origin[1] + ry;
        const tint = hex("#7cc8ff");
        for (let i = 0; i < r.n; i++) {
          const px = bx + r.xs[i];
          const py = by + r.ys[i];
          if (px >= 0 && py >= 0 && px < this.w && py < this.h) {
            this.frame.light[py * this.w + px] = (255 << 24) | (tint & 0xffffff);
          }
        }
      }

      this.act.draw(this.frame, { body: this.showBody, target: this.showTarget });

      if (this.showSkeleton && this.act.pose) {
        const origin = this.mod?.meta?.origin ?? [72, FLOOR_Y];
        drawSkeletonOverlay(this.frame, this.act.pose, origin[0], origin[1], false);
      }
    }

    if (this.weatherFx) {
      this.weatherFx.draw(this.frame, "front");
    }

    composite(this.frame, this.rgba, this.bgCache);

    // Apply screen shake offset into a shifted copy if shaking (suppressed under reducedMotion)
    const [sx, sy] = this.act && !this.reducedMotion ? this.act.shake : [0, 0];
    if (sx || sy) {
      const copy = new Uint8ClampedArray(this.rgba);
      for (let y = 0; y < this.h; y++) {
        const srcY = Math.max(0, Math.min(this.h - 1, y - sy));
        for (let x = 0; x < this.w; x++) {
          const srcX = Math.max(0, Math.min(this.w - 1, x - sx));
          const d = (y * this.w + x) * 4;
          const s = (srcY * this.w + srcX) * 4;
          this.rgba[d] = copy[s];
          this.rgba[d + 1] = copy[s + 1];
          this.rgba[d + 2] = copy[s + 2];
          this.rgba[d + 3] = copy[s + 3];
        }
      }
    }

    this.lastRenderMs = performance.now() - t0;
    return this.rgba;
  }
}

export class ArenaStage {
  constructor() {
    this.w = STAGE_W;
    this.h = STAGE_H;
    this.frame = createFrame(this.w, this.h);
    this.rgba = new Uint8ClampedArray(this.w * this.h * 4);
    this.bgKind = "ground";
    this.bgCache = backdrop(this.bgKind, this.w, this.h, FLOOR_Y);

    this.weatherFx = null;
    this.critters = [];
    this.activeEffects = []; // { fx, layerMode, x, y, flip }
    this.popups = []; // { text, x, y, vy, age, life, color }
    this.transitionFx = null;

    this.stopT = 0;
    this.shakeT = 0;
    this.shake0 = 0;
    this.shakeAmp = 0;
    this.reducedMotion = false;
    this.lastRenderMs = 0;
  }

  setBackdrop(kind) {
    this.bgKind = kind;
    this.bgCache = backdrop(kind, this.w, this.h, FLOOR_Y);
  }

  setWeather(weatherId) {
    if (!weatherId || weatherId === "none") {
      this.weatherFx = null;
      return;
    }
    const mod = getEffect(weatherId);
    if (mod) {
      this.weatherFx = createFx(mod, { x: Math.round(this.w / 2), y: Math.round(this.h / 2), seed: 29 });
    }
  }

  setCritters(list = []) {
    this.critters = list
      .map((c, idx) => {
        const mod = getEffect(c.id);
        if (!mod) return null;
        return {
          fx: createFx(mod, { x: c.x, y: c.y, flip: !!c.flip, seed: 50 + idx }),
        };
      })
      .filter(Boolean);
  }

  playTransition(transitionId = "transitions/diamond-wipe") {
    const mod = getEffect(transitionId);
    if (!mod) return;
    this.transitionFx = createFx(mod, { x: Math.round(this.w / 2), y: Math.round(this.h / 2), seed: 99 });
  }

  spawnEffect(mod, opts = {}) {
    if (!mod) return null;
    const fx = createFx(mod, opts);
    this.activeEffects.push(fx);
    return fx;
  }

  addPopup(text, x, y, color = "#ffe27a") {
    this.popups.push({ text: String(text), x, y, vy: -24, age: 0, life: 1.05, color });
  }

  triggerHitStop(stop = 0.14, shake = 0.25, amp = 3) {
    this.stopT = Math.max(this.stopT, stop);
    if (shake > 0) {
      this.shakeT = this.shake0 = Math.max(this.shakeT, shake);
      this.shakeAmp = Math.max(this.shakeAmp, amp);
    }
  }

  get shakeOffset() {
    if (this.reducedMotion || this.shakeT <= 0 || this.shake0 <= 0) return [0, 0];
    const k = this.shakeAmp * (this.shakeT / this.shake0);
    const f = Math.floor(this.shakeT * 60);
    return [Math.round(Math.sin(f * 2.4) * k), Math.round(Math.cos(f * 3.7) * k * 0.7)];
  }

  step(dt, fighters = []) {
    if (this.shakeT > 0) this.shakeT = Math.max(0, this.shakeT - dt);
    if (this.transitionFx) {
      this.transitionFx.update(dt);
      if (this.transitionFx.done()) this.transitionFx = null;
    }

    if (this.stopT > 0) {
      this.stopT = Math.max(0, this.stopT - dt);
      return false; // frozen frame
    }

    if (this.weatherFx) this.weatherFx.update(dt);
    for (const c of this.critters) c.fx.update(dt);
    for (const f of fighters) f.step(dt);

    for (let i = this.activeEffects.length - 1; i >= 0; i--) {
      const fx = this.activeEffects[i];
      fx.update(dt);
      if (fx.done() && !fx.meta?.loop) {
        this.activeEffects.splice(i, 1);
      }
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.age += dt;
      p.y += p.vy * dt;
      p.vy *= 1 - 2.5 * dt;
      if (p.age >= p.life) this.popups.splice(i, 1);
    }
    return true;
  }

  render(fighters = []) {
    const t0 = performance.now();
    clearFrame(this.frame);

    if (this.weatherFx) this.weatherFx.draw(this.frame, "back");
    for (const fx of this.activeEffects) fx.draw(this.frame, "back");

    for (const c of this.critters) {
      c.fx.draw(this.frame, "back");
      c.fx.draw(this.frame, "front");
    }

    for (const fighter of fighters) {
      if (fighter.hp > 0 || fighter.flashT > 0) {
        fighter.draw(this.frame);
      }
    }

    for (const fx of this.activeEffects) fx.draw(this.frame, "front");
    if (this.weatherFx) this.weatherFx.draw(this.frame, "front");

    // In-buffer pixel combat popups
    for (const p of this.popups) {
      const tw = textWidth(p.text, "mini");
      drawPixelText(this.frame, p.text, Math.round(p.x - tw / 2), Math.round(p.y), p.color, "#0b0a14", 1, "mini");
    }

    if (this.transitionFx) {
      this.transitionFx.draw(this.frame, "front");
    }

    composite(this.frame, this.rgba, this.bgCache);

    const [sx, sy] = this.shakeOffset;
    if (sx || sy) {
      const copy = new Uint8ClampedArray(this.rgba);
      for (let y = 0; y < this.h; y++) {
        const srcY = Math.max(0, Math.min(this.h - 1, y - sy));
        for (let x = 0; x < this.w; x++) {
          const srcX = Math.max(0, Math.min(this.w - 1, x - sx));
          const d = (y * this.w + x) * 4;
          const s = (srcY * this.w + srcX) * 4;
          this.rgba[d] = copy[s];
          this.rgba[d + 1] = copy[s + 1];
          this.rgba[d + 2] = copy[s + 2];
          this.rgba[d + 3] = copy[s + 3];
        }
      }
    }

    this.lastRenderMs = performance.now() - t0;
    return this.rgba;
  }
}
