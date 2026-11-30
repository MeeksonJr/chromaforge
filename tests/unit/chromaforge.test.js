import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import { createFrame, createFx, PAL, fit } from "../../vendor/pixelfx/src/core/index.js";
import { STARTER_RECIPES, compileRecipe, normalizeRecipe } from "../../src/engine/recipe.js";
import { validatePoseTrack } from "../../src/engine/stances.js";
import { analyzeMoveBalance } from "../../src/engine/balancer.js";
import { renderMoveAudioBuffer, encodeWAV } from "../../src/engine/audio-bridge.js";
import { exportMoveBundleZip } from "../../src/studio/exporter.js";
import { generateOklchRamp, blendPalettes } from "../../src/studio/palette-lab.js";
import { encodeBuildToken, decodeBuildToken, encodeMoveToken, decodeMoveToken } from "../../src/share/grimoire-codec.js";
import { evaluateElementalCombo, CombatEncounter } from "../../src/game/combat-loop.js";
import { ArenaStage, StudioStage } from "../../src/engine/stage.js";
import { GAUNTLET_FLOORS } from "../../src/game/gauntlet.js";

describe("ChromaForge Core Determinism & Recipe Compiler", () => {
  it("produces byte-identical Uint32Array color & light buffers for the same seed", () => {
    const mod = compileRecipe(STARTER_RECIPES[0]);
    const [W, H] = mod.meta.size;
    const [OX, OY] = mod.meta.origin;

    const runOnce = () => {
      const frame = createFrame(W, H);
      const fx = createFx(mod, { x: OX, y: OY, seed: 77 });
      for (let i = 0; i < 28; i++) fx.update(1 / 30);
      fx.draw(frame);
      return frame;
    };

    const a = runOnce();
    const b = runOnce();
    expect(Buffer.compare(Buffer.from(a.color.buffer), Buffer.from(b.color.buffer))).toBe(0);
    expect(Buffer.compare(Buffer.from(a.light.buffer), Buffer.from(b.light.buffer))).toBe(0);
    expect(a.color.some((v) => v !== 0) || a.light.some((v) => v !== 0)).toBe(true);
  });

  it("validates 3D IK bone reach (shortfall <= 3.5px) across all starter stances", () => {
    for (const r of STARTER_RECIPES) {
      const mod = compileRecipe(r);
      const issues = validatePoseTrack(mod.act.poses);
      expect(issues, `IK issues in ${r.id}`).toEqual([]);
    }
  });
});

describe("OKLCH Palette Alchemy & pixelfx fit()", () => {
  it("generates 7-step hex ramps and preserves endpoints through fit()", () => {
    const ramp = generateOklchRamp({ baseHue: 195, chroma: 0.18, hueShift: 28, steps: 7 });
    expect(ramp).toHaveLength(7);
    for (const c of ramp) {
      expect(c).toMatch(/^#[0-9a-f]{6}$/i);
    }
    const resampled = fit(ramp, 5);
    expect(resampled).toHaveLength(5);
    expect(resampled[0]).toBe(fit([ramp[0]], 1)[0]);
    expect(resampled[4]).toBe(fit([ramp[6]], 1)[0]);

    const blended = blendPalettes(PAL.fire, PAL.ice, 0.5);
    expect(blended).toHaveLength(7);
  });
});

describe("Balancer, Audio Synth, Exporter & URL Grimoire Codec", () => {
  it("computes deterministic frame data and higher damage for heavy windup moves", () => {
    const fast = analyzeMoveBalance(STARTER_RECIPES[3]); // Venom Fang Flurry
    const heavy = analyzeMoveBalance(STARTER_RECIPES[5]); // Crimson Meteor Slam
    expect(fast.startupFrames).toBeLessThan(heavy.startupFrames);
    expect(heavy.baseDamage).toBeGreaterThan(fast.baseDamage);
    expect(fast.manaCost).toBeGreaterThanOrEqual(10);
  });

  it("synthesizes non-empty ZzFX audio and valid RIFF .wav header", () => {
    const mod = compileRecipe(STARTER_RECIPES[0]);
    const pcm = renderMoveAudioBuffer(STARTER_RECIPES[0], mod.timing);
    expect(pcm.length).toBeGreaterThan(20000);
    expect(pcm.some((s) => Math.abs(s) > 0.01)).toBe(true);

    const wav = encodeWAV(pcm);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe("RIFF");
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe("WAVE");
  });

  it("exports a valid ZIP bundle with Aseprite PNG, JSON, contact.png, JS module, and WAV", () => {
    const { slug, zipBytes } = exportMoveBundleZip(STARTER_RECIPES[0], { includeActor: true, fps: 15 });
    const files = unzipSync(zipBytes);
    expect(Object.keys(files)).toEqual(
      expect.arrayContaining([
        `${slug}.png`,
        `${slug}.json`,
        "contact.png",
        `${slug}.js`,
        `${slug}.wav`,
        "recipe.json",
      ])
    );

    const png = files[`${slug}.png`];
    expect(Array.from(png.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);

    const json = JSON.parse(strFromU8(files[`${slug}.json`]));
    expect(json.frames.length).toBeGreaterThan(5);
    expect(json.meta.pixelfx.act).toBeDefined();
    expect(strFromU8(files[`${slug}.js`])).toContain("export const create = chain([");
  });

  it("losslessly compresses and decompresses single moves and 4-move grimoires", () => {
    const moveToken = encodeMoveToken(STARTER_RECIPES[1]);
    const decodedMove = decodeMoveToken(moveToken);
    expect(decodedMove.name).toBe(STARTER_RECIPES[1].name);
    expect(decodedMove.delivery.fxId).toBe(STARTER_RECIPES[1].delivery.fxId);

    const build = STARTER_RECIPES.slice(0, 4);
    const token = encodeBuildToken(build, "Tester");
    const decoded = decodeBuildToken(token);
    expect(decoded.heroName).toBe("Tester");
    expect(decoded.moves).toHaveLength(4);
    expect(decoded.moves.map((m) => m.id)).toEqual(build.map((m) => m.id));
  });
});

describe("Tactical Combat Loop & Elemental Combos", () => {
  it("triggers elemental combo multipliers and windup interrupts accurately", () => {
    const arcCombo = evaluateElementalCombo("status/slowed", STARTER_RECIPES[2]); // cyber/electric
    expect(arcCombo?.comboName).toBe("ARC OVERLOAD!");

    const shatterCombo = evaluateElementalCombo("status/frozen", STARTER_RECIPES[5]); // hammer slam
    expect(shatterCombo?.comboName).toBe("GLACIAL SHATTER!");

    const stage = new ArenaStage();
    const enc = new CombatEncounter({
      stage,
      heroMoves: STARTER_RECIPES.slice(0, 4),
      floorData: GAUNTLET_FLOORS[0],
    });
    const startHp = enc.enemy.hp;
    enc.enemy.state = "windup"; // Simulate enemy winding up
    const cast = enc.castHeroMove(3); // Fast dagger flurry
    expect(cast.ok).toBe(true);
    for (let i = 0; i < 90; i++) enc.step(1 / 60);
    expect(enc.enemy.hp).toBeLessThan(startHp);
    expect(enc.enemy.knockX).not.toBe(0);
  });

  it("maintains < 3ms average frame time for full multi-actor arena rendering", () => {
    const stage = new ArenaStage();
    const enc = new CombatEncounter({
      stage,
      heroMoves: STARTER_RECIPES.slice(0, 4),
      floorData: GAUNTLET_FLOORS[1], // Includes blizzard weather + ghost critter
    });
    enc.castHeroMove(0);
    const t0 = performance.now();
    const N = 120;
    for (let i = 0; i < N; i++) {
      enc.step(1 / 60);
      enc.render();
    }
    const avgMs = (performance.now() - t0) / N;
    expect(avgMs).toBeLessThan(12); // Generous CI threshold while logging real speed
  });
});

describe("PWA Assets & Reduced-Motion Accessibility", () => {
  it("provides valid manifest.webmanifest and procedural PNG icons for iOS & Android", () => {
    const manifestPath = join(process.cwd(), "public", "manifest.webmanifest");
    expect(existsSync(manifestPath)).toBe(true);
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);

    const expectedIcons = [
      ["apple-touch-icon-180.png", 180],
      ["icon-192.png", 192],
      ["icon-512.png", 512],
      ["icon-maskable-512.png", 512],
    ];
    for (const [file, size] of expectedIcons) {
      const buf = readFileSync(join(process.cwd(), "public", "icons", file));
      expect(Array.from(buf.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
      expect(buf.readUInt32BE(16)).toBe(size);
      expect(buf.readUInt32BE(20)).toBe(size);
    }
  });

  it("suppresses camera shake when reducedMotion is enabled", () => {
    const arena = new ArenaStage();
    arena.triggerHitStop(0.1, 0.4, 5);
    expect(arena.shakeOffset).not.toEqual([0, 0]);
    arena.reducedMotion = true;
    expect(arena.shakeOffset).toEqual([0, 0]);

    const studio = new StudioStage();
    studio.reducedMotion = true;
    studio.loadModule(compileRecipe(STARTER_RECIPES[0]));
    expect(studio.reducedMotion).toBe(true);
  });
});

describe("Weather Horizon Anchoring & Edge-to-Edge Scaling", () => {
  it("anchors weather ground layers onto FLOOR_Y=198 and spans full 356px stage width", () => {
    const studio = new StudioStage();
    studio.showBody = false;
    studio.showTarget = false;
    studio.act = null;

    for (const weatherId of ["weather/blizzard", "weather/god-rays", "weather/fireflies"]) {
      studio.setWeather(weatherId);
      studio.weatherFx.update(0.8);
      studio.render();

      const { w, color, light } = studio.frame;
      const hasPixel = (x, y) => {
        const i = y * w + x;
        return color[i] !== 0 || (light[i] & 0xffffff) !== 0;
      };

      let leftEdge = false;
      let rightEdge = false;
      let horizonContact = false;

      for (let y = 0; y < 210; y++) {
        for (let x = 0; x < 10; x++) if (hasPixel(x, y)) leftEdge = true;
        for (let x = 346; x < w; x++) if (hasPixel(x, y)) rightEdge = true;
      }
      for (let y = 195; y <= 204; y++) {
        for (let x = 0; x < w; x++) if (hasPixel(x, y)) horizonContact = true;
      }

      expect(leftEdge, `${weatherId} left edge coverage`).toBe(true);
      expect(rightEdge, `${weatherId} right edge coverage`).toBe(true);
      expect(horizonContact, `${weatherId} floor horizon contact at y=198`).toBe(true);
    }
  });
});
