#!/usr/bin/env node
// Procedurally generates crisp pixel-art PWA & iOS touch icons using pixelfx + fflate PNG encoder.
// Zero external image assets required.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createFrame, createFx, composite, hex, PAL } from "../vendor/pixelfx/src/core/index.js";
import * as arcaneOrb from "../vendor/pixelfx/src/fx/arcane/arcane-orb.js";
import * as frostNova from "../vendor/pixelfx/src/fx/ice/frost-nova.js";
import { encodePNG } from "../src/studio/exporter.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = join(ROOT, "public", "icons");
mkdirSync(OUT_DIR, { recursive: true });

function renderBaseCrest(gridSize = 48, padScale = 1.0) {
  const frame = createFrame(gridSize, gridSize);
  const bg = new Uint32Array(gridSize * gridSize);

  const bgTop = hex("#100e1c");
  const bgBot = hex("#1b1533");
  const accentBorder = hex("#4ce8d8");
  const accentViolet = hex("#f53cd1");

  // Cosmic pixel background + subtle pixel frame border
  for (let y = 0; y < gridSize; y++) {
    const t = y / (gridSize - 1);
    const rowCol = t < 0.5 ? bgTop : bgBot;
    for (let x = 0; x < gridSize; x++) {
      let col = rowCol;
      if (padScale >= 0.9) {
        const edge = x === 1 || y === 1 || x === gridSize - 2 || y === gridSize - 2;
        if (edge) col = x + y < gridSize ? accentBorder : accentViolet;
      }
      bg[y * gridSize + x] = col;
    }
  }

  const cx = Math.floor(gridSize / 2);
  const cy = Math.floor(gridSize / 2);

  // Render Frost Nova ring + Arcane Orb core inside the pixel grid
  const nova = createFx(frostNova, { x: cx, y: cy + 2, seed: 7, palette: PAL.cyber });
  for (let i = 0; i < 6; i++) nova.update(1 / 30);
  nova.draw(frame);

  const orb = createFx(arcaneOrb, { x: cx, y: cy, seed: 19, palette: PAL.neon });
  for (let i = 0; i < 8; i++) orb.update(1 / 30);
  orb.draw(frame);

  const rgba = composite(frame, new Uint8ClampedArray(gridSize * gridSize * 4), bg);

  // Crisp pixel diamond rune center mark
  const mark = [
    [0, -4], [-1, -3], [0, -3], [1, -3],
    [-2, -2], [-1, -2], [1, -2], [2, -2],
    [-3, -1], [-2, -1], [2, -1], [3, -1],
    [-4, 0], [-3, 0], [3, 0], [4, 0],
    [-3, 1], [-2, 1], [2, 1], [3, 1],
    [-2, 2], [-1, 2], [1, 2], [2, 2],
    [-1, 3], [0, 3], [1, 3], [0, 4],
  ];
  for (const [dx, dy] of mark) {
    const px = cx + dx;
    const py = cy + dy;
    if (px >= 0 && px < gridSize && py >= 0 && py < gridSize) {
      const idx = (py * gridSize + px) * 4;
      rgba[idx] = 255;
      rgba[idx + 1] = 250;
      rgba[idx + 2] = 240;
      rgba[idx + 3] = 255;
    }
  }

  return rgba;
}

function upscaleNearest(srcRgba, srcSize, dstSize) {
  const out = new Uint8ClampedArray(dstSize * dstSize * 4);
  for (let y = 0; y < dstSize; y++) {
    const sy = Math.floor((y * srcSize) / dstSize);
    for (let x = 0; x < dstSize; x++) {
      const sx = Math.floor((x * srcSize) / dstSize);
      const s = (sy * srcSize + sx) * 4;
      const d = (y * dstSize + x) * 4;
      out[d] = srcRgba[s];
      out[d + 1] = srcRgba[s + 1];
      out[d + 2] = srcRgba[s + 2];
      out[d + 3] = srcRgba[s + 3];
    }
  }
  return out;
}

const standardGrid = renderBaseCrest(45, 1.0);
const maskableGrid = renderBaseCrest(64, 0.72); // Extra padding for Android adaptive maskable safe zone

const targets = [
  { file: "apple-touch-icon-180.png", size: 180, src: standardGrid, srcSize: 45 },
  { file: "icon-192.png", size: 192, src: standardGrid, srcSize: 45 },
  { file: "icon-512.png", size: 512, src: standardGrid, srcSize: 45 },
  { file: "icon-maskable-512.png", size: 512, src: maskableGrid, srcSize: 64 },
];

for (const t of targets) {
  const scaled = upscaleNearest(t.src, t.srcSize, t.size);
  const png = encodePNG(t.size, t.size, scaled);
  writeFileSync(join(OUT_DIR, t.file), png);
  console.log(`Generated public/icons/${t.file} (${t.size}x${t.size}, ${png.length} bytes)`);
}
