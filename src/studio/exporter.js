// Browser-and-Node compatible PNG, Contact Sheet, Aseprite Sprite Sheet, JS Module, WAV & ZIP Exporter.
// Uses fflate.zlibSync and fflate.zipSync with zero Node-only dependencies.

import { zlibSync, zipSync, strToU8 } from "fflate";
import {
  createFrame,
  clearFrame,
  createFx,
  createAct,
  actBounds,
  actTiming,
  composite,
  backdrop,
} from "../../vendor/pixelfx/src/core/index.js";
import { rasterText } from "../../vendor/pixelfx/src/core/font.js";
import { compileRecipe, normalizeRecipe, resolvePaletteRamp } from "../engine/recipe.js";
import { renderMoveAudioBuffer, encodeWAV } from "../engine/audio-bridge.js";

// ---- CRC32 & Pure-JS PNG Encoder (RGBA 8-bit)
const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c;
}

function crc32(bytes) {
  let c = -1;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function writeU32BE(arr, offset, val) {
  arr[offset] = (val >>> 24) & 255;
  arr[offset + 1] = (val >>> 16) & 255;
  arr[offset + 2] = (val >>> 8) & 255;
  arr[offset + 3] = val & 255;
}

function pngChunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  writeU32BE(out, 0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + data.length));
  writeU32BE(out, 8 + data.length, crc);
  return out;
}

export function encodePNG(w, h, rgba) {
  const stride = w * 4;
  const raw = new Uint8Array((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    const o = y * (stride + 1);
    raw[o] = 1; // PNG Sub filter for crisp pixel art compression
    for (let x = 0; x < stride; x++) {
      raw[o + 1 + x] = (rgba[y * stride + x] - (x >= 4 ? rgba[y * stride + x - 4] : 0)) & 255;
    }
  }
  const ihdr = new Uint8Array(13);
  writeU32BE(ihdr, 0, w);
  writeU32BE(ihdr, 4, h);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const cIHDR = pngChunk("IHDR", ihdr);
  const cIDAT = pngChunk("IDAT", zlibSync(raw, { level: 6 }));
  const cIEND = pngChunk("IEND", new Uint8Array(0));

  const out = new Uint8Array(sig.length + cIHDR.length + cIDAT.length + cIEND.length);
  let pos = 0;
  for (const part of [sig, cIHDR, cIDAT, cIEND]) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

function makeCanvas(w, h, fill = [12, 11, 16, 255]) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const j = i * 4;
    data[j] = fill[0];
    data[j + 1] = fill[1];
    data[j + 2] = fill[2];
    data[j + 3] = fill[3];
  }
  return {
    w,
    h,
    data,
    paste(src, sw, sh, x, y) {
      for (let yy = 0; yy < sh; yy++) {
        const ty = y + yy;
        if (ty < 0 || ty >= h) continue;
        for (let xx = 0; xx < sw; xx++) {
          const tx = x + xx;
          if (tx < 0 || tx >= w) continue;
          const s = (yy * sw + xx) * 4;
          const d = (ty * w + tx) * 4;
          const a = src[s + 3] / 255;
          if (a === 0) continue;
          if (a === 1 && data[d + 3] === 0) {
            data[d] = src[s];
            data[d + 1] = src[s + 1];
            data[d + 2] = src[s + 2];
            data[d + 3] = 255;
          } else {
            data[d] = Math.round(src[s] * a + data[d] * (1 - a));
            data[d + 1] = Math.round(src[s + 1] * a + data[d + 1] * (1 - a));
            data[d + 2] = Math.round(src[s + 2] * a + data[d + 2] * (1 - a));
            data[d + 3] = Math.max(data[d + 3], src[s + 3]);
          }
        }
      }
    },
    text(str, x, y, k = 2, rgb = [210, 206, 224]) {
      rasterText(str, "mini", (gx, gy) => {
        for (let yy = 0; yy < k; yy++) {
          for (let xx = 0; xx < k; xx++) {
            const tx = x + gx * k + xx;
            const ty = y + gy * k + yy;
            if (tx >= 0 && ty >= 0 && tx < w && ty < h) {
              const d = (ty * w + tx) * 4;
              data[d] = rgb[0];
              data[d + 1] = rgb[1];
              data[d + 2] = rgb[2];
              data[d + 3] = 255;
            }
          }
        }
      });
    },
    png() {
      return encodePNG(w, h, data);
    },
  };
}

function upscaleRGBA(rgba, w, h, k) {
  if (k <= 1) return rgba;
  const out = new Uint8ClampedArray(w * k * h * k * 4);
  for (let y = 0; y < h * k; y++) {
    const sy = (y / k) | 0;
    for (let x = 0; x < w * k; x++) {
      const sx = (x / k) | 0;
      const s = (sy * w + sx) * 4;
      const d = (y * w * k + x) * 4;
      out[d] = rgba[s];
      out[d + 1] = rgba[s + 1];
      out[d + 2] = rgba[s + 2];
      out[d + 3] = rgba[s + 3];
    }
  }
  return out;
}

/**
 * Renders every frame of a compiled pixelfx move module.
 * includeActor = true bakes the 3D IK character and target; false renders the isolated transparent VFX.
 */
export function renderMoveFrames(compiledMod, { fps = 24, includeActor = true, bgKind = "ground" } = {}) {
  const { meta } = compiledMod;
  if (includeActor && compiledMod.act) {
    const b = actBounds(compiledMod);
    const pad = 6;
    const w = b.x1 - b.x0 + pad * 2;
    const h = b.y1 - b.y0 + pad * 2;
    const ox = pad - b.x0;
    const oy = pad - b.y0;
    const frame = createFrame(w, h);
    const bg = bgKind === "none" ? null : backdrop(bgKind, w, h, oy);
    const act = createAct(compiledMod, { x: ox, y: oy, seed: meta.options?.seed ?? 7 });
    const frames = [];
    const maxFrames = Math.round((meta.duration + 1.0) * fps);

    const capture = () => {
      clearFrame(frame);
      act.draw(frame, { body: true, target: true });
      const color = composite(frame, new Uint8ClampedArray(w * h * 4), bg);
      const clear = composite(frame, new Uint8ClampedArray(w * h * 4), null);
      frames.push({ t: act.t, color, clear });
    };

    capture();
    for (let i = 0; i < maxFrames && !act.done(); i++) {
      act.update(1 / fps);
      capture();
    }
    return { w, h, fps, n: frames.length, frames, pivot: [ox, oy] };
  }

  const [w, h] = meta.size;
  const [ox, oy] = meta.origin;
  const frame = createFrame(w, h);
  const bg = bgKind === "none" ? null : backdrop(bgKind, w, h, oy);
  const fx = createFx(compiledMod, { x: ox, y: oy, seed: meta.options?.seed ?? 7 });
  const n = Math.max(1, Math.round(meta.duration * fps) + 1);
  const frames = [];
  for (let i = 0; i < n; i++) {
    if (i > 0) fx.update(1 / fps);
    clearFrame(frame);
    fx.draw(frame);
    const color = composite(frame, new Uint8ClampedArray(w * h * 4), bg);
    const clear = composite(frame, new Uint8ClampedArray(w * h * 4), null);
    frames.push({ t: i / fps, color, clear });
  }
  return { w, h, fps, n, frames, pivot: [ox, oy] };
}

export function buildContactSheetPNG(compiledMod, rendered, { max = 16, zoom = 2 } = {}) {
  const { w, h, frames, fps } = rendered;
  const n = frames.length;
  const idx = n <= max ? [...Array(n).keys()] : Array.from({ length: max }, (_, i) => Math.round((i * (n - 1)) / (max - 1)));
  const k = zoom;
  const cw = w * k;
  const ch = h * k;
  const pad = 8;
  const label = 14;
  const cols = Math.min(4, idx.length);
  const rows = Math.ceil(idx.length / cols);
  const head = 26;

  const img = makeCanvas(pad + cols * (cw + pad), head + rows * (ch + label + pad) + pad);
  img.text(`${compiledMod.meta.name.toUpperCase()}  ${w}X${h}  ${frames.length}F @${fps}`, pad, 8, 2);

  idx.forEach((fi, j) => {
    const x = pad + (j % cols) * (cw + pad);
    const y = head + Math.floor(j / cols) * (ch + label + pad);
    img.text(`${fi}  ${frames[fi].t.toFixed(2)}S`, x, y, 2, [150, 146, 174]);
    img.paste(upscaleRGBA(frames[fi].color, w, h, k), cw, ch, x, y + label);
  });
  return img.png();
}

export function buildAsepriteSheet(compiledMod, rendered, name = "forged_move") {
  const { w, h, frames, fps, pivot } = rendered;
  const n = frames.length;
  const cols = Math.min(n, Math.max(1, Math.ceil(Math.sqrt((n * h) / w))));
  const rows = Math.ceil(n / cols);
  const sheetW = cols * w;
  const sheetH = rows * h;
  const img = makeCanvas(sheetW, sheetH, [0, 0, 0, 0]);
  const jsonFrames = [];

  frames.forEach((f, i) => {
    const x = (i % cols) * w;
    const y = Math.floor(i / cols) * h;
    img.paste(f.clear, w, h, x, y);
    jsonFrames.push({
      filename: `${name} ${i}`,
      frame: { x, y, w, h },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w, h },
      sourceSize: { w, h },
      duration: Math.round(1000 / fps),
    });
  });

  const json = {
    frames: jsonFrames,
    meta: {
      app: "https://github.com/patch-gg/pixelfx (ChromaForge Studio)",
      version: "1",
      image: `${name}.png`,
      format: "RGBA8888",
      size: { w: sheetW, h: sheetH },
      scale: "1",
      frameTags: [{ name, from: 0, to: n - 1, direction: "forward" }],
      pixelfx: {
        id: compiledMod.id,
        name: compiledMod.meta.name,
        fps,
        loop: false,
        frames: n,
        frameSize: [w, h],
        pivot,
        columns: cols,
        act: actTiming(compiledMod),
      },
    },
  };

  return { png: img.png(), json };
}

export function generateStandaloneJS(rawRecipe) {
  const r = normalizeRecipe(rawRecipe);
  const compiled = compileRecipe(r);
  const ramp = resolvePaletteRamp(r.palette);
  const imports = [];
  const cues = [];

  if (r.windup.enabled) {
    imports.push(`import * as windupFx from "pixelfx/fx/${r.windup.fxId}";`);
    cues.push(`  { fx: windupFx, t: 0.02, until: ${(compiled.timing.releaseT + 0.05).toFixed(3)}, x: 4, y: ${r.delivery.trajectory === "projectile" ? -20 : 0}, palette: RAMP }`);
  }
  if (r.delivery.enabled) {
    imports.push(`import * as deliveryFx from "pixelfx/fx/${r.delivery.fxId}";`);
    const startX = Math.min(44, 18 + r.dashDist * 0.45);
    const flyDur = Math.max(0.12, compiled.timing.hitT - compiled.timing.releaseT);
    if (r.delivery.trajectory === "projectile") {
      cues.push(`  { fx: deliveryFx, t: ${compiled.timing.releaseT}, until: ${(compiled.timing.hitT + 0.02).toFixed(3)}, x: (t) => ${startX} + (${r.targetX - startX}) * Math.min(1, Math.max(0, (t - ${compiled.timing.releaseT}) / ${flyDur.toFixed(3)})), y: ${r.delivery.offsetY}, palette: RAMP }`);
    } else {
      cues.push(`  { fx: deliveryFx, t: ${compiled.timing.releaseT}, until: ${(compiled.timing.releaseT + r.delivery.duration).toFixed(3)}, x: ${r.delivery.trajectory === "instant_target" ? r.targetX : Math.min(r.targetX - 16, Math.max(24, r.dashDist + 16))}, y: 0, palette: RAMP }`);
    }
  }
  if (r.impact.enabled) {
    imports.push(`import * as impactFx from "pixelfx/fx/${r.impact.fxId}";`);
    cues.push(`  { fx: impactFx, t: ${compiled.timing.hitT}, until: ${(compiled.timing.hitT + r.impact.duration).toFixed(3)}, x: ${r.targetX}, y: 0, palette: RAMP }`);
  }

  return `// Generated by ChromaForge Studio for pixelfx (MIT)
import { chain } from "pixelfx";
${imports.join("\n")}

const RAMP = ${JSON.stringify(ramp)};

export const meta = ${JSON.stringify(compiled.meta, null, 2)};

export const act = ${JSON.stringify(compiled.act, null, 2)};

export const create = chain([
${cues.join(",\n")}
]);
`;
}

export function slugifyName(name) {
  return (
    String(name || "forged-move")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "forged-move"
  );
}

/**
 * Generates an in-memory .zip archive containing:
 * - <slug>.png (Aseprite sprite sheet)
 * - <slug>.json (Aseprite JSON + pixelfx act timing)
 * - contact.png (Contact sheet)
 * - <slug>.js (Standalone pixelfx ESM move module)
 * - <slug>.wav (Synthesized ZzFX move audio)
 * - recipe.json (Portable ChromaForge recipe)
 */
export function exportMoveBundleZip(rawRecipe, { includeActor = true, fps = 24 } = {}) {
  const r = normalizeRecipe(rawRecipe);
  const slug = slugifyName(r.name);
  const compiled = compileRecipe(r);
  const rendered = renderMoveFrames(compiled, { fps, includeActor, bgKind: "ground" });
  const sheet = buildAsepriteSheet(compiled, rendered, slug);
  const contact = buildContactSheetPNG(compiled, rendered, { max: 16, zoom: 2 });
  const jsCode = generateStandaloneJS(r);
  const audioSamples = renderMoveAudioBuffer(r, compiled.timing);
  const wavBytes = encodeWAV(audioSamples);

  const files = {
    [`${slug}.png`]: sheet.png,
    [`${slug}.json`]: strToU8(JSON.stringify(sheet.json, null, 2)),
    "contact.png": contact,
    [`${slug}.js`]: strToU8(jsCode),
    [`${slug}.wav`]: wavBytes,
    "recipe.json": strToU8(JSON.stringify(r, null, 2)),
  };

  return {
    slug,
    zipBytes: zipSync(files, { level: 6 }),
    sheet,
    contact,
  };
}
