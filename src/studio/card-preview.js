// Live Animated Pixel Spell-Card Mini-Canvas Manager using pixelfx core.
// Renders compact 72x44 pixel-art effect previews inside Arena Move Cards & Metamagic Cards.

import {
  createFrame,
  clearFrame,
  createFx,
  composite,
  backdrop,
} from "../../vendor/pixelfx/src/core/index.js";
import { getEffect } from "../engine/catalog.js";
import { resolvePaletteRamp } from "../engine/recipe.js";

export const CARD_W = 72;
export const CARD_H = 44;

export const METAMAGIC_PREVIEW_FX = {
  twin_echo: "arcane/rune-circle",
  quickened: "lightning/charge-up",
  prismatic_shift: "arcane/mana-burst",
  vampiric_siphon: "shadow/life-steal",
  meteor_augment: "fire/meteor",
  fatespin_focus: "holy/sunburst",
};

export class SpellCardPreviewManager {
  constructor() {
    this.entries = [];
    this.acc = 0;
  }

  clear() {
    this.entries = [];
  }

  mount(canvas, { fxId = "arcane/mana-burst", palette = null, seed = 7, bgKind = "dark" } = {}) {
    if (!canvas) return null;
    const mod = getEffect(fxId) ?? getEffect("arcane/mana-burst");
    if (!mod) return null;

    const pal = palette ? resolvePaletteRamp(palette) : null;
    const ox = Math.round(CARD_W / 2);
    const oy = Math.round(CARD_H * 0.62);
    const opts = { x: ox, y: oy, seed, ...(pal ? { palette: pal } : {}) };

    const frame = createFrame(CARD_W, CARD_H);
    const rgba = new Uint8ClampedArray(CARD_W * CARD_H * 4);
    const bg = backdrop(bgKind, CARD_W, CARD_H, CARD_H - 6);
    const fx = createFx(mod, opts);

    // Pre-step so frame 0 shows bright visible pixel particles immediately
    fx.update(0.28);

    const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
    const imgData = ctx ? ctx.createImageData(CARD_W, CARD_H) : null;

    const entry = { canvas, ctx, imgData, frame, rgba, bg, fx, mod, opts };
    this._renderEntry(entry);
    this.entries.push(entry);
    return entry;
  }

  _renderEntry(entry) {
    clearFrame(entry.frame);
    entry.fx.draw(entry.frame, "back");
    entry.fx.draw(entry.frame, "front");
    composite(entry.frame, entry.rgba, entry.bg);
    if (entry.ctx && entry.imgData) {
      entry.imgData.data.set(entry.rgba);
      entry.ctx.putImageData(entry.imgData, 0, 0);
    }
  }

  stepAndRender(dt, { reducedMotion = false } = {}) {
    if (!this.entries.length || reducedMotion) return false;
    this.acc += dt;
    if (this.acc < 1 / 15) return false;
    const stepDt = Math.min(0.12, this.acc);
    this.acc = 0;

    for (const entry of this.entries) {
      entry.fx.update(stepDt);
      if (entry.fx.done()) {
        entry.fx = createFx(entry.mod, entry.opts);
        entry.fx.update(0.12);
      }
      this._renderEntry(entry);
    }
    return true;
  }
}
