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
import { DiceRollerOverlay } from "./dice-overlay.js";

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

/**
 * Renders a weather effect into its native 320x180 frame (with floor anchored at meta.origin[1])
 * and blits it edge-to-edge onto the 356x244 stage so sky spans 0..FLOOR_Y and ground snow/grass/pools
 * sit directly on FLOOR_Y instead of floating mid-air.
 */
export function blitWeatherLayer(weatherFx, weatherFrame, targetFrame, layer, floorY = FLOOR_Y) {
  if (!weatherFx || !weatherFrame) return;
  const [ww, wh] = weatherFx.meta?.size ?? [320, 180];
  const [, woy] = weatherFx.meta?.origin ?? [160, 170];

  clearFrame(weatherFrame);
  weatherFx.draw(weatherFrame, layer);

  const dstW = targetFrame.w;
  const dstH = targetFrame.h;
  const groundOutH = woy < wh ? Math.min(dstH - floorY, Math.round((wh - woy) * (floorY / woy))) : 0;
  const maxDstY = floorY + groundOutH;

  const sxTable = new Int32Array(dstW);
  for (let dx = 0; dx < dstW; dx++) {
    sxTable[dx] = Math.min(ww - 1, Math.floor((dx * ww) / dstW));
  }

  const srcC = weatherFrame.color;
  const srcL = weatherFrame.light;
  const dstC = targetFrame.color;
  const dstL = targetFrame.light;

  for (let dy = 0; dy < maxDstY; dy++) {
    const sy =
      dy < floorY
        ? Math.min(woy - 1, Math.floor((dy * woy) / floorY))
        : Math.min(wh - 1, woy + Math.floor(((dy - floorY) * (wh - woy)) / Math.max(1, groundOutH)));
    const srcRow = sy * ww;
    const dstRow = dy * dstW;

    for (let dx = 0; dx < dstW; dx++) {
      const si = srcRow + sxTable[dx];
      const di = dstRow + dx;
      const sc = srcC[si];
      if (sc) {
        const sa = sc >>> 24;
        if (sa === 255 || !dstC[di]) {
          dstC[di] = sc;
        } else if (sa > 0) {
          const dc = dstC[di];
          const k = sa / 255;
          const r = Math.round((sc & 255) * k + (dc & 255) * (1 - k));
          const g = Math.round(((sc >>> 8) & 255) * k + ((dc >>> 8) & 255) * (1 - k));
          const b = Math.round(((sc >>> 16) & 255) * k + ((dc >>> 16) & 255) * (1 - k));
          const a = Math.max(sa, dc >>> 24);
          dstC[di] = (a << 24) | (b << 16) | (g << 8) | r;
        }
      }

      const sl = srcL[si] & 0xffffff;
      if (sl) {
        const dl = dstL[di];
        const r = Math.min(255, (dl & 255) + (sl & 255));
        const g = Math.min(255, ((dl >>> 8) & 255) + ((sl >>> 8) & 255));
        const b = Math.min(255, ((dl >>> 16) & 255) + ((sl >>> 16) & 255));
        dstL[di] = (255 << 24) | (b << 16) | (g << 8) | r;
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
    this.weatherFrame = null;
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
      this.weatherFrame = null;
      return;
    }
    const mod = getEffect(weatherId);
    if (mod) {
      const [ww, wh] = mod.meta?.size ?? [320, 180];
      const [wox, woy] = mod.meta?.origin ?? [160, 170];
      this.weatherFrame = createFrame(ww, wh);
      this.weatherFx = createFx(mod, { x: wox, y: woy, seed: 13 });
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
      blitWeatherLayer(this.weatherFx, this.weatherFrame, this.frame, "back");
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
      blitWeatherLayer(this.weatherFx, this.weatherFrame, this.frame, "front");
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
    this.weatherFrame = null;
    this.critters = [];
    this.allies = [];
    this.hazards = [];
    this.activeEffects = []; // { fx, layerMode, x, y, flip }
    this.popups = []; // { text, x, y, vy, age, life, color }
    this.transitionFx = null;
    this.transitionFrame = null;
    this.dice = new DiceRollerOverlay();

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
      this.weatherFrame = null;
      return;
    }
    const mod = getEffect(weatherId);
    if (mod) {
      const [ww, wh] = mod.meta?.size ?? [320, 180];
      const [wox, woy] = mod.meta?.origin ?? [160, 170];
      this.weatherFrame = createFrame(ww, wh);
      this.weatherFx = createFx(mod, { x: wox, y: woy, seed: 29 });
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

  addCritter(c, seedOffset = 0) {
    const mod = getEffect(c?.id);
    if (!mod) return;
    this.critters.push({
      fx: createFx(mod, { x: c.x, y: c.y, flip: !!c.flip, seed: 60 + this.critters.length + seedOffset }),
    });
  }

  setAllies(list = []) {
    this.allies = Array.isArray(list) ? [...list] : [];
  }

  setHazards(list = []) {
    this.hazards = Array.isArray(list) ? [...list] : [];
  }

  playTransition(transitionId = "transitions/diamond-wipe") {
    const mod = getEffect(transitionId);
    if (!mod) return;
    const [tw, th] = mod.meta?.size ?? [320, 180];
    const [ox, oy] = mod.meta?.origin ?? [0, 0];
    this.transitionFrame = createFrame(tw, th);
    this.transitionFx = createFx(mod, { x: ox, y: oy, seed: 99 });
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
    this.dice.step(dt);
    if (this.shakeT > 0) this.shakeT = Math.max(0, this.shakeT - dt);
    if (this.transitionFx) {
      this.transitionFx.update(dt);
      if (this.transitionFx.done()) {
        this.transitionFx = null;
        this.transitionFrame = null;
      }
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

    if (this.weatherFx) blitWeatherLayer(this.weatherFx, this.weatherFrame, this.frame, "back");
    for (const fx of this.activeEffects) fx.draw(this.frame, "back");

    for (const h of this.hazards) {
      h.fx?.draw(this.frame, "back");
      h.fx?.draw(this.frame, "front");
    }

    for (const c of this.critters) {
      c.fx.draw(this.frame, "back");
      c.fx.draw(this.frame, "front");
    }

    for (const a of this.allies) {
      a.fx?.draw(this.frame, "back");
      a.fx?.draw(this.frame, "front");
    }

    for (const fighter of fighters) {
      if (fighter.hp > 0 || fighter.flashT > 0) {
        fighter.draw(this.frame);
      }
    }

    for (const fx of this.activeEffects) fx.draw(this.frame, "front");
    if (this.weatherFx) blitWeatherLayer(this.weatherFx, this.weatherFrame, this.frame, "front");

    // In-buffer pixel combat popups
    for (const p of this.popups) {
      const tw = textWidth(p.text, "mini");
      drawPixelText(this.frame, p.text, Math.round(p.x - tw / 2), Math.round(p.y), p.color, "#0b0a14", 1, "mini");
    }

    this.dice.draw(this.frame);

    if (this.transitionFx && this.transitionFrame) {
      const tf = this.transitionFrame;
      clearFrame(tf);
      this.transitionFx.draw(tf, "back");
      this.transitionFx.draw(tf, "front");
      const dst = this.frame;
      for (let dy = 0; dy < dst.h; dy++) {
        const sy = Math.min(tf.h - 1, Math.floor((dy * tf.h) / dst.h));
        const sRow = sy * tf.w;
        const dRow = dy * dst.w;
        for (let dx = 0; dx < dst.w; dx++) {
          const sx = Math.min(tf.w - 1, Math.floor((dx * tf.w) / dst.w));
          const c = tf.color[sRow + sx];
          const l = tf.light[sRow + sx];
          if (c) dst.color[dRow + dx] = c;
          if (l & 0xffffff) dst.light[dRow + dx] = l;
        }
      }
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
