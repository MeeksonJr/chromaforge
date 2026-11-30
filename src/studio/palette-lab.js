// Perceptual OKLCH Pixel-Art Palette Alchemy Lab powered by culori.
// Generates hue-shifted 7-step dark-to-bright ramps compatible with pixelfx's fit(palette, n).

import { converter, formatHex, clampChroma } from "culori";
import { PAL, mix, hex, toHex, fit } from "../../vendor/pixelfx/src/core/color.js";

const toOklch = converter("oklch");

/**
 * Generates a 7-step pixel art ramp in OKLCH space with classic pixel-art hue shifting:
 * shadows shift cool/deep (-hueShift), highlights shift warm/bright (+hueShift) into white/cream.
 */
export function generateOklchRamp({ baseHue = 28, chroma = 0.18, hueShift = 24, steps = 7 } = {}) {
  const out = [];
  for (let i = 0; i < steps; i++) {
    const u = i / Math.max(1, steps - 1);
    const l = 0.14 + u * 0.82; // 0.14 (deep shadow) -> 0.96 (hot highlight)
    const c = chroma * Math.sin(Math.pow(u, 0.75) * Math.PI * 0.92);
    const h = (baseHue + (u - 0.5) * 2 * hueShift + 360) % 360;
    const clamped = clampChroma({ mode: "oklch", l, c, h }, "oklch");
    out.push(formatHex(clamped));
  }
  return out;
}

/**
 * Blends two named PAL presets (or hex arrays) smoothly into a 7-step ramp.
 */
export function blendPalettes(palA, palB, ratio = 0.5) {
  const a = fit(Array.isArray(palA) ? palA : (PAL[palA] ?? PAL.fire), 7);
  const b = fit(Array.isArray(palB) ? palB : (PAL[palB] ?? PAL.ice), 7);
  return a.map((ca, i) => toHex(mix(hex(ca), hex(b[i]), ratio)));
}

/**
 * Extracts approximate OKLCH hue & chroma from an existing hex ramp.
 */
export function inspectRampOklch(ramp) {
  const mid = ramp[Math.floor(ramp.length / 2)] ?? "#ff7722";
  const c = toOklch(mid);
  return {
    hue: Math.round(c?.h ?? 0),
    chroma: Number((c?.c ?? 0.15).toFixed(3)),
  };
}
