// In-Buffer Pixel-Art d20 Dice Roller Overlay.
// Draws an animated tumbling faceted d20 badge directly into pixelfx's color + light buffers.

import { hex } from "../../vendor/pixelfx/src/core/color.js";
import { rasterText, textWidth } from "../../vendor/pixelfx/src/core/font.js";

function putPx(frame, x, y, col) {
  if (x >= 0 && y >= 0 && x < frame.w && y < frame.h) {
    frame.color[y * frame.w + x] = col;
  }
}

function addGlow(frame, cx, cy, radius, colHex, strength = 0.65) {
  const c = hex(colHex);
  const r0 = c & 255;
  const g0 = (c >>> 8) & 255;
  const b0 = (c >>> 16) & 255;
  const { w, h, light } = frame;
  const x0 = Math.max(0, Math.floor(cx - radius));
  const x1 = Math.min(w - 1, Math.ceil(cx + radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const y1 = Math.min(h - 1, Math.ceil(cy + radius));

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > radius) continue;
      const k = Math.pow(1 - d / radius, 1.5) * strength;
      const i = y * w + x;
      const dl = light[i];
      const nr = Math.min(255, (dl & 255) + Math.round(r0 * k));
      const ng = Math.min(255, ((dl >>> 8) & 255) + Math.round(g0 * k));
      const nb = Math.min(255, ((dl >>> 16) & 255) + Math.round(b0 * k));
      light[i] = (255 << 24) | (nb << 16) | (ng << 8) | nr;
    }
  }
}

function drawTextCentered(frame, text, cx, cy, colHex, shadowHex = "#0b0a14", font = "mini") {
  const col = hex(colHex);
  const shd = hex(shadowHex);
  const tw = textWidth(text, font);
  const x0 = Math.round(cx - tw / 2);
  const y0 = Math.round(cy - (font === "big" ? 3 : 2));
  rasterText(text, font, (gx, gy) => putPx(frame, x0 + gx + 1, y0 + gy + 1, shd));
  rasterText(text, font, (gx, gy) => putPx(frame, x0 + gx, y0 + gy, col));
}

export class DiceRollerOverlay {
  constructor() {
    this.active = false;
    this.t = 0;
    this.duration = 1.45;
    this.rollPhase = 0.55;
    this.finalValue = 20;
    this.label = "";
    this.isNat20 = false;
    this.isNat1 = false;
    this.x = 178;
    this.y = 56;
  }

  trigger({ finalValue = 15, label = "", isNat20 = false, isNat1 = false, x = 178, y = 56 } = {}) {
    this.active = true;
    this.t = 0;
    this.finalValue = finalValue;
    this.label = label;
    this.isNat20 = !!isNat20;
    this.isNat1 = !!isNat1;
    this.x = x;
    this.y = y;
  }

  step(dt) {
    if (!this.active) return;
    this.t += dt;
    if (this.t >= this.duration) {
      this.active = false;
    }
  }

  draw(frame) {
    if (!this.active) return;

    const rolling = this.t < this.rollPhase;
    const bounce = rolling ? Math.round(Math.sin(this.t * 34) * 3) : 0;
    const cx = Math.round(this.x + (rolling ? Math.round(Math.cos(this.t * 25) * 2) : 0));
    const cy = Math.round(this.y + bounce);

    const rimHex = this.isNat20 ? "#ffe27a" : this.isNat1 ? "#ff5a50" : "#4ce8d8";
    const fillHex = this.isNat20 ? "#3b2808" : this.isNat1 ? "#3a0d12" : "#132236";
    const facetHex = this.isNat20 ? "#7a5314" : this.isNat1 ? "#6e1c24" : "#224163";
    const ink = hex("#09080f");
    const rim = hex(rimHex);
    const fill = hex(fillHex);
    const facet = hex(facetHex);

    addGlow(frame, cx, cy, 24, rimHex, rolling ? 0.4 : this.isNat20 ? 0.95 : 0.6);

    // Draw 26x26 faceted hexagonal/diamond d20 silhouette
    const R = 13;
    for (let dy = -R; dy <= R; dy++) {
      const span = Math.round(R - Math.abs(dy) * 0.65);
      for (let dx = -span; dx <= span; dx++) {
        const edge = Math.abs(dy) >= R - 1 || Math.abs(dx) >= span - 1;
        const innerRim = !edge && (Math.abs(dy) === R - 2 || Math.abs(dx) === span - 2);
        let col = fill;
        if (edge) col = ink;
        else if (innerRim) col = rim;
        else if (dx + dy < -2) col = facet;
        putPx(frame, cx + dx, cy + dy, col);
      }
    }

    const shownNum = rolling ? ((Math.floor(this.t * 26) * 7 + this.finalValue) % 20) + 1 : this.finalValue;
    drawTextCentered(frame, String(shownNum), cx, cy, rolling ? "#ffffff" : rimHex, "#09080f", "big");

    if (!rolling && this.label) {
      drawTextCentered(frame, this.label, cx, cy + 19, rimHex, "#09080f", "mini");
    }
  }
}
