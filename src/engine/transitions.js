// Fullscreen pixelfx Screen Transition Controller (320x180 transparent RGBA overlay).

import { createFrame, clearFrame, createFx, composite } from "../../vendor/pixelfx/src/core/index.js";
import { getEffect } from "./catalog.js";

export const TRANSITION_W = 320;
export const TRANSITION_H = 180;

export class TransitionController {
  constructor() {
    this.w = TRANSITION_W;
    this.h = TRANSITION_H;
    this.frame = createFrame(this.w, this.h);
    this.rgba = new Uint8ClampedArray(this.w * this.h * 4);
    this.fx = null;
    this.active = false;
    this.swapped = false;
    this.speed = 2.6;
    this.midpointT = 0.9;
    this.onMidpoint = null;
    this.onFinish = null;
  }

  play(transitionId, onMidpoint, { speed = 2.6, reducedMotion = false, color = "#0b0a12", onFinish = null } = {}) {
    if (reducedMotion) {
      onMidpoint?.();
      onFinish?.();
      return false;
    }

    // If a transition is already mid-flight and hasn't swapped yet, complete its swap immediately
    if (this.active && !this.swapped) {
      this.onMidpoint?.();
    }

    const mod = getEffect(transitionId) ?? getEffect("transitions/diamond-wipe");
    if (!mod) {
      onMidpoint?.();
      onFinish?.();
      return false;
    }

    const dur = mod.meta?.duration ?? 2.0;
    this.speed = speed;
    this.midpointT = dur * 0.48;
    this.onMidpoint = onMidpoint;
    this.onFinish = onFinish;
    this.swapped = false;
    this.active = true;
    this.fx = createFx(mod, {
      x: 0,
      y: 0,
      color,
      seed: Math.floor(Math.random() * 900) + 1,
    });
    return true;
  }

  step(dt) {
    if (!this.active || !this.fx) return false;
    this.fx.update(dt * this.speed);

    if (!this.swapped && this.fx.t >= this.midpointT) {
      this.swapped = true;
      this.onMidpoint?.();
    }

    if (this.fx.done()) {
      this.active = false;
      this.fx = null;
      this.onFinish?.();
      return false;
    }
    return true;
  }

  render() {
    if (!this.active || !this.fx) return null;
    clearFrame(this.frame);
    this.fx.draw(this.frame);
    composite(this.frame, this.rgba, null);
    return this.rgba;
  }
}
