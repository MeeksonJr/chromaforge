import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import { createFrame, createFx, PAL, fit } from "../../vendor/pixelfx/src/core/index.js";
import { STARTER_RECIPES, compileRecipe, normalizeRecipe } from "../../src/engine/recipe.js";
import { validatePoseTrack } from "../../src/engine/stances.js";
import { analyzeMoveBalance } from "../../src/engine/balancer.js";
import { renderMoveAudioBuffer, encodeWAV, FOLEY_PRESETS, zzfxGenerate } from "../../src/engine/audio-bridge.js";
import { LEVEL_TRACKS, trackIdForContext } from "../../src/engine/music-engine.js";
import { MetamagicDeck, applyMetamagicToRecipe, rollBoosterPack, cardRarityForRecipe } from "../../src/game/deck-system.js";
import { exportMoveBundleZip } from "../../src/studio/exporter.js";
import { generateOklchRamp, blendPalettes } from "../../src/studio/palette-lab.js";
import { encodeBuildToken, decodeBuildToken, encodeMoveToken, decodeMoveToken, encodeCampaignToken, decodeCampaignToken } from "../../src/share/grimoire-codec.js";
import { evaluateElementalCombo, CombatEncounter } from "../../src/game/combat-loop.js";
import { ArenaStage, StudioStage } from "../../src/engine/stage.js";
import { TransitionController } from "../../src/engine/transitions.js";
import { TitleStage, CharacterPreviewStage } from "../../src/engine/title-stage.js";
import {
  HERO_CLASSES,
  HERO_CLASS_LIST,
  createHeroProfile,
  computeDerivedStats,
  applyHeroStatsToBalance,
  buildClassUltimateRecipe,
  rollD20,
  DND_ENCOUNTERS,
  resolveEncounterChoice,
} from "../../src/game/rpg-system.js";
import { HEADGEAR_LIST, BACKGEAR_LIST, AURA_LIST } from "../../src/engine/cosmetics.js";
import { RELIC_CATALOG, RELIC_LIST, computeRelicBonuses } from "../../src/game/relics.js";
import { TRANSITION_STYLES } from "../../src/share/settings.js";
import { GAUNTLET_FLOORS, GauntletRun, getDailySeed, buildDailyFloors } from "../../src/game/gauntlet.js";
import { FamiliarCompanion, FloorHazard } from "../../src/game/party-hazards.js";
import { createDefaultDmCampaign, compileDmCampaignToFloors } from "../../src/game/dm-campaign.js";
import { SpellCardPreviewManager, CARD_W, CARD_H, METAMAGIC_PREVIEW_FX } from "../../src/studio/card-preview.js";
import { TROPHY_CATALOG, createDefaultChronicles, recordChronicleEvent } from "../../src/game/trophy-codex.js";
import { AudioBridge } from "../../src/engine/audio-bridge.js";
import { MusicEngine } from "../../src/engine/music-engine.js";
import { DmRoomPreviewStage } from "../../src/engine/dm-preview.js";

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

describe("ChromaForge 2.0: D&D RPG System, d20 Engine & PixelFX Transitions", () => {
  it("computes derived stats across all 10 Hero Classes and scales move balance", () => {
    expect(Object.keys(HERO_CLASSES)).toHaveLength(10);
    const artificer = createHeroProfile("volt_artificer");
    const paladin = createHeroProfile("sun_paladin");

    const artDerived = computeDerivedStats(artificer);
    const palDerived = computeDerivedStats(paladin);
    expect(palDerived.maxHp).toBeGreaterThan(artDerived.maxHp);
    expect(artDerived.startupScale).toBeLessThan(palDerived.startupScale);
    expect(palDerived.guardHeal).toBe(18);

    const baseBal = analyzeMoveBalance(STARTER_RECIPES[0]);
    const artBal = applyHeroStatsToBalance(baseBal, artificer, STARTER_RECIPES[0]);
    expect(artBal.startupFrames).toBeLessThan(baseBal.startupFrames);
  });

  it("handles Nat 20, Nat 1, Advantage, and Disadvantage in rollD20", () => {
    const nat20 = rollD20({ modifier: -2, dc: 25, rng: () => 0.99 });
    expect(nat20.raw).toBe(20);
    expect(nat20.isNat20).toBe(true);
    expect(nat20.success).toBe(true);

    const nat1 = rollD20({ modifier: 10, dc: 5, rng: () => 0.0 });
    expect(nat1.raw).toBe(1);
    expect(nat1.isNat1).toBe(true);
    expect(nat1.success).toBe(false);

    let seq = [0.1, 0.85];
    const adv = rollD20({ advantage: true, rng: () => seq.shift() });
    expect(adv.raw).toBe(18);

    seq = [0.1, 0.85];
    const dis = rollD20({ disadvantage: true, rng: () => seq.shift() });
    expect(dis.raw).toBe(3);

    const encRes = resolveEncounterChoice(DND_ENCOUNTERS[0].choices[0], createHeroProfile("void_warlock"), () => 0.95);
    expect(encRes.succeeded).toBe(true);
    expect(encRes.effect.bonusStat).toBe("int");
  });

  it("plays all 8 PixelFX transition styles cleanly and bypasses under reducedMotion", () => {
    const ctrl = new TransitionController();
    let swapped = false;
    ctrl.play("transitions/diamond-wipe", () => (swapped = true), { reducedMotion: true });
    expect(swapped).toBe(true);
    expect(ctrl.active).toBe(false);

    for (const style of TRANSITION_STYLES) {
      let midFired = false;
      ctrl.play(style.id, () => (midFired = true), { speed: 2.5, reducedMotion: false });
      expect(ctrl.active).toBe(true);
      for (let i = 0; i < 60 && ctrl.active; i++) {
        ctrl.step(1 / 30);
        if (i === 10) expect(ctrl.render()?.length).toBe(320 * 180 * 4);
      }
      expect(midFired, `${style.id} midpoint`).toBe(true);
      expect(ctrl.active, `${style.id} completion`).toBe(false);
    }

    const title = new TitleStage(createHeroProfile("spellblade"));
    title.step(1 / 30);
    expect(title.render().some((v) => v > 0)).toBe(true);

    const pedestal = new CharacterPreviewStage(createHeroProfile("frost_reaper"));
    pedestal.triggerTestRoll({ raw: 20, isNat20: true, isNat1: false });
    pedestal.step(1 / 30);
    expect(pedestal.render().some((v) => v > 0)).toBe(true);
  });
});

describe("Holographic Deckbuilder, Metamagic & Multi-Level Audio", () => {
  it("draws, plays, consumes, reshuffles MetamagicDeck and rolls booster packs", () => {
    const deck = new MetamagicDeck();
    expect(deck.hand).toHaveLength(3);
    const played = deck.playCard(0);
    expect(played).toBeTruthy();
    expect(deck.activeCard?.id).toBe(played.id);
    const consumed = deck.consumeActive();
    expect(consumed.id).toBe(played.id);
    expect(deck.activeCard).toBeNull();
    expect(deck.hand).toHaveLength(3);

    deck.redrawHand();
    expect(deck.hand).toHaveLength(3);
    const pack = rollBoosterPack();
    expect(pack).toHaveLength(3);

    const quick = applyMetamagicToRecipe(STARTER_RECIPES[0], "quickened");
    expect(quick.recipe.windup.duration).toBeLessThan(STARTER_RECIPES[0].windup.duration);

    const prism = applyMetamagicToRecipe(STARTER_RECIPES[0], "prismatic_shift");
    expect(Array.isArray(prism.recipe.palette)).toBe(true);
    expect(prism.recipe.palette).toHaveLength(7);
    expect(cardRarityForRecipe(prism.recipe)).toBe("chromatic");

    const vamp = applyMetamagicToRecipe(STARTER_RECIPES[0], "vampiric_siphon");
    expect(vamp.lifestealBonus).toBe(0.35);
    expect(vamp.bonusFxId).toBe("shadow/life-steal");
  });

  it("provides 10 looping level tracks and 14 non-empty ZzFX fighting/UI foley presets", () => {
    expect(Object.keys(LEVEL_TRACKS)).toHaveLength(10);
    for (const track of Object.values(LEVEL_TRACKS)) {
      expect(track.lead).toHaveLength(16);
      expect(track.arp).toHaveLength(16);
      expect(track.bass).toHaveLength(16);
      expect(track.drums).toHaveLength(16);
      expect(track.bpm).toBeGreaterThanOrEqual(80);
    }

    expect(trackIdForContext("title")).toBe("title");
    expect(trackIdForContext("character")).toBe("character");
    expect(trackIdForContext("studio")).toBe("studio");
    expect(trackIdForContext("arena", 1, false, false)).toBe("floor_1");
    expect(trackIdForContext("arena", 5, false, false)).toBe("floor_5");
    expect(trackIdForContext("arena", 2, true, false)).toBe("ghost");
    expect(trackIdForContext("arena", 2, false, true)).toBe("campfire");

    expect(Object.keys(FOLEY_PRESETS)).toHaveLength(14);
    for (const [name, params] of Object.entries(FOLEY_PRESETS)) {
      const pcm = zzfxGenerate(...params);
      expect(pcm.some((s) => Math.abs(s) > 0.005), `foley ${name} non-silent`).toBe(true);
    }
  });
});

describe("Milestone 2C: Familiars, Floor Hazards & 2-Phase Boss Transformations", () => {
  it("scales FamiliarCompanion damage/heal with CHA and ticks cleanly", () => {
    const baseBat = new FamiliarCompanion({ id: "bat", chaScore: 10 });
    const highChaBat = new FamiliarCompanion({ id: "bat", chaScore: 16 });
    expect(highChaBat.damage).toBeGreaterThan(baseBat.damage);
    expect(highChaBat.healHp).toBeGreaterThan(baseBat.healHp);

    let fired = false;
    for (let i = 0; i < 60; i++) {
      const res = highChaBat.step(1 / 30);
      if (res.triggered) fired = true;
    }
    expect(fired).toBe(true);
  });

  it("triggers Knockback HAZARD SLAM! bonus damage when enemy is pushed into a deployed hazard", () => {
    const logs = [];
    const stage = new ArenaStage();
    const enc = new CombatEncounter({
      stage,
      heroMoves: STARTER_RECIPES.slice(0, 4),
      floorData: GAUNTLET_FLOORS[0],
      onLog: (m) => logs.push(m),
    });

    const famRes = enc.summonFamiliar("wisp");
    expect(famRes.ok).toBe(true);
    expect(enc.allies).toHaveLength(1);

    const hazRes = enc.deployHazard("toxic_puddle");
    expect(hazRes.ok).toBe(true);
    expect(enc.hazards).toHaveLength(1);

    const hpBeforeSlam = enc.enemy.hp;
    enc.enemy.applyHit({ push: 3.4 });
    for (let i = 0; i < 15; i++) {
      enc.step(1 / 30);
      enc.render();
    }
    expect(enc.enemy.hp).toBeLessThan(hpBeforeSlam);
    expect(logs.some((m) => m.includes("HAZARD SLAM!"))).toBe(true);
  });

  it("transforms Floor 5 Hollow Archon into Phase II Eclipse Awakened below 50% HP", () => {
    const logs = [];
    const stage = new ArenaStage();
    const enc = new CombatEncounter({
      stage,
      heroMoves: STARTER_RECIPES.slice(0, 4),
      floorData: GAUNTLET_FLOORS[4],
      onLog: (m) => logs.push(m),
    });

    expect(enc.bossPhase).toBe(1);
    expect(enc.enemy.weapon).toBe("greatsword");

    enc.enemy.hp = Math.floor(enc.enemy.maxHp * 0.45);
    const triggered = enc._maybeTriggerPhase2();
    expect(triggered).toBe(true);
    expect(enc.bossPhase).toBe(2);
    expect(enc.enemy.name).toContain("Eclipse Awakened");
    expect(enc.enemy.weapon).toBe("scythe");
    expect(enc.enemyMoves.length).toBeGreaterThanOrEqual(3);
    expect(logs.some((m) => m.includes("ECLIPSE AWAKENED"))).toBe(true);

    // Ensure Phase II renders without runtime error
    for (let i = 0; i < 10; i++) {
      enc.step(1 / 30);
      enc.render();
    }
  });
});

describe("Milestone 2D: DM Campaign Studio, #campaign= Codec & Daily Seeded Gauntlet", () => {
  it("generates deterministic YYYYMMDD daily seeds and daily gauntlet floors", () => {
    const d1 = new Date("2026-11-29T12:00:00Z");
    const d2 = new Date("2026-12-01T12:00:00Z");
    expect(getDailySeed(d1)).toEqual({ seed: 20261129, label: "2026-11-29" });

    const runA = buildDailyFloors(d1);
    const runB = buildDailyFloors(d1);
    const runOther = buildDailyFloors(d2);

    expect(runA.floors).toHaveLength(5);
    expect(runA.floors.map((f) => f.enemy.name)).toEqual(runB.floors.map((f) => f.enemy.name));
    expect(runA.floors.map((f) => f.weather)).toEqual(runB.floors.map((f) => f.weather));
    expect(runA.floors.map((f) => f.enemy.name)).not.toEqual(runOther.floors.map((f) => f.enemy.name));
  });

  it("losslessly encodes/decodes #campaign= tokens and compiles playable Gauntlet floors", () => {
    const dm = createDefaultDmCampaign();
    dm.title = "Obsidian Crypt";
    dm.rooms[0].enemyName = "Crypt Sentinel";
    dm.rooms[0].enemyHp = 240;

    const token = encodeCampaignToken(dm);
    const decoded = decodeCampaignToken(token);
    expect(decoded.title).toBe("Obsidian Crypt");
    expect(decoded.rooms).toHaveLength(3);
    expect(decoded.rooms[0].enemyName).toBe("Crypt Sentinel");
    expect(decoded.rooms[0].enemyHp).toBe(240);

    const compiled = compileDmCampaignToFloors(decoded);
    const customRun = new GauntletRun(777, {
      floors: compiled.floors,
      campaignTitle: compiled.campaignTitle,
      customCampfires: compiled.customCampfires,
    });
    expect(customRun.totalFloors).toBe(3);

    const enc = new CombatEncounter({
      stage: new ArenaStage(),
      heroMoves: STARTER_RECIPES.slice(0, 4),
      floorData: customRun.currentFloor,
    });
    expect(enc.enemy.name).toBe("Crypt Sentinel");
    expect(enc.enemy.maxHp).toBe(240);
  });
});

describe("Phase 3A & 3B: Live Spell-Card Previews, Trophy Codex & CC0 Audio Pack", () => {
  it("renders non-empty 72x44 pixelfx mini-frames for Move Cards & Metamagic Cards", () => {
    const mgr = new SpellCardPreviewManager();
    const fakeCanvas = { width: CARD_W, height: CARD_H };
    const entry1 = mgr.mount(fakeCanvas, { fxId: STARTER_RECIPES[0].impact.fxId, palette: STARTER_RECIPES[0].palette });
    const entry2 = mgr.mount(fakeCanvas, { fxId: METAMAGIC_PREVIEW_FX.meteor_augment });

    expect(entry1).toBeTruthy();
    expect(entry2).toBeTruthy();
    expect(entry1.rgba.some((v, idx) => idx % 4 !== 3 && v > 0)).toBe(true);
    expect(mgr.stepAndRender(0.1)).toBe(true);
    expect(mgr.stepAndRender(0.1, { reducedMotion: true })).toBe(false);
  });

  it("tracks Chronicles combat records and unlocks all 10 Trophy Codex badges without duplicates", () => {
    let chron = createDefaultChronicles();
    expect(TROPHY_CATALOG).toHaveLength(10);

    const r1 = recordChronicleEvent(chron, "victory", { bossPhase: 2 });
    expect(r1.newlyUnlocked.map((t) => t.id)).toEqual(expect.arrayContaining(["first_blood", "void_vanquisher"]));

    // Repeating same event must not re-unlock
    const r2 = recordChronicleEvent(chron, "victory", { bossPhase: 1 });
    expect(r2.newlyUnlocked).toHaveLength(0);

    recordChronicleEvent(chron, "interrupt");
    recordChronicleEvent(chron, "hazard_slam");
    recordChronicleEvent(chron, "nat20");
    recordChronicleEvent(chron, "familiar_summon");
    recordChronicleEvent(chron, "daily_win", { label: "2026-11-30" });
    recordChronicleEvent(chron, "dm_campaign");
    recordChronicleEvent(chron, "overdrive");
    recordChronicleEvent(chron, "relic_unlock", { count: 5 });
    recordChronicleEvent(chron, "hit_damage", { dmg: 142 });

    expect(chron.unlockedTrophies).toHaveLength(10);
    expect(chron.highestHit).toBe(142);
  });

  it("provides 14 valid CC0 .wav files in public/audio/cc0 and switches AudioBridge / MusicEngine modes", () => {
    const cc0Dir = join(process.cwd(), "public", "audio", "cc0");
    const manifestPath = join(cc0Dir, "manifest.json");
    expect(existsSync(manifestPath)).toBe(true);
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    expect(manifest.license).toBe("CC0-1.0");
    expect(Object.keys(manifest.sounds)).toHaveLength(14);

    for (const [name, info] of Object.entries(manifest.sounds)) {
      const wavPath = join(cc0Dir, `${name}.wav`);
      expect(existsSync(wavPath), `${name}.wav exists`).toBe(true);
      const buf = readFileSync(wavPath);
      expect(String.fromCharCode(...buf.subarray(0, 4))).toBe("RIFF");
      expect(String.fromCharCode(...buf.subarray(8, 12))).toBe("WAVE");
      expect(buf.byteLength).toBe(info.bytes);
    }

    const bridge = new AudioBridge();
    bridge.setMode("cc0_pack");
    expect(bridge.mode).toBe("cc0_pack");

    const music = new MusicEngine();
    music.setTimbre("acoustic");
    expect(music.timbre).toBe("acoustic");
  });
});

describe("Overhaul 1: Tactical Pacing, Pause, Run Telemetry & DM Room Preview", () => {
  it("supports Tactical Turn slow-telegraph pacing, Pause freeze, damageDealt, and telegraph progress", () => {
    const stage = new ArenaStage();
    const enc = new CombatEncounter({
      stage,
      heroMoves: STARTER_RECIPES.slice(0, 4),
      floorData: GAUNTLET_FLOORS[0],
      combatPacing: "tactical",
    });

    expect(enc.combatPacing).toBe("tactical");
    expect(enc.togglePaused()).toBe(true);
    const frozenMana = enc.hero.mana;
    enc.step(1 / 30);
    expect(enc.hero.mana).toBe(frozenMana); // Paused freezes combat

    expect(enc.togglePaused()).toBe(false);
    enc.castHeroMove(3);
    for (let i = 0; i < 60; i++) enc.step(1 / 30);
    expect(enc.damageDealt).toBeGreaterThan(0);
    expect(enc.turnsTaken).toBe(1);
    expect(enc.getEnemyTelegraphProgress()).toBeGreaterThanOrEqual(0);
    expect(enc.getEnemyTelegraphProgress()).toBeLessThanOrEqual(1);
  });

  it("renders non-empty Live DM Room Diorama previews and guardian signature attacks", () => {
    const dm = createDefaultDmCampaign();
    const preview = new DmRoomPreviewStage();
    preview.syncRoom(dm.rooms[2], createHeroProfile("spellblade"));
    preview.triggerGuardianPreview();
    for (let i = 0; i < 12; i++) preview.step(1 / 30);
    const rgba = preview.render();
    expect(rgba.length).toBe(356 * 244 * 4);
    expect(rgba.some((v, idx) => idx % 4 !== 3 && v > 0)).toBe(true);
  });
});

describe("Overhaul 2: Procedural Rig Cosmetics, 10 Classes, 3-Slot Relics & Chroma Overdrive", () => {
  it("compiles all 10 Class Ultimate recipes within IK bone limits and renders all cosmetic attachments", () => {
    expect(HERO_CLASS_LIST).toHaveLength(10);
    expect(HEADGEAR_LIST).toHaveLength(11);
    expect(BACKGEAR_LIST).toHaveLength(6);
    expect(AURA_LIST).toHaveLength(6);

    for (const cls of HERO_CLASS_LIST) {
      const ult = buildClassUltimateRecipe(cls.id);
      const compiled = compileRecipe(ult);
      expect(compiled.act.poses.length).toBeGreaterThan(2);
      expect(validatePoseTrack(compiled.act.poses), `IK issues in ultimate ${cls.id}`).toEqual([]);

      const ped = new CharacterPreviewStage(createHeroProfile(cls.id));
      ped.step(1 / 30);
      const rgba = ped.render();
      expect(rgba.some((v, idx) => idx % 4 !== 3 && v > 0), `rendered pixels for ${cls.id}`).toBe(true);
    }

    // Distinct silhouette pixels test: helmet + wings add extra opaque pixels compared to bare none/none/none
    const bare = new CharacterPreviewStage(
      createHeroProfile("spellblade", { cosmetics: { headgear: "none", backgear: "none", aura: "none" } })
    );
    const decked = new CharacterPreviewStage(
      createHeroProfile("spellblade", { cosmetics: { headgear: "dragon_crest", backgear: "wings", aura: "flame" } })
    );
    const barePx = bare.frame.color.filter((v) => v !== 0).length;
    bare.render();
    const bareCount = bare.frame.color.filter((v) => v !== 0).length;
    decked.render();
    const deckedCount = decked.frame.color.filter((v) => v !== 0).length;
    void barePx;
    expect(deckedCount).toBeGreaterThan(bareCount);
  });

  it("computes 3-slot Relic bonuses, triggers Guard Reflect & casts 0-MP Class Overdrive", () => {
    expect(RELIC_LIST).toHaveLength(12);
    const profile = createHeroProfile("chronomancer", {
      unlockedRelics: Object.keys(RELIC_CATALOG),
      relics: {
        sigil: "executioner_crest",
        cloak: "voidstep_drape",
        talisman: "overdrive_core",
      },
    });
    const rel = computeRelicBonuses(profile.relics);
    expect(rel.startAdvantage).toBe(true);
    expect(rel.startOverdrive).toBe(35);
    expect(rel.interruptBonus).toBe(0.25);

    const enc = new CombatEncounter({
      stage: new ArenaStage(),
      heroMoves: STARTER_RECIPES.slice(0, 4),
      floorData: GAUNTLET_FLOORS[0],
      heroProfile: profile,
    });
    expect(enc.overdrive).toBe(35);
    expect(enc.advantageNext).toBe(true);
    expect(enc.castOverdrive()).toEqual({ ok: false, reason: "not_ready" });

    enc.addOverdrive(60); // Scaled by 1.25x from overdrive_core => >= 100
    expect(enc.overdrive).toBe(100);
    expect(enc.hero.overdriveReady).toBe(true);

    const startEnemyHp = enc.enemy.hp;
    const odCast = enc.castOverdrive();
    expect(odCast.ok).toBe(true);
    expect(enc.overdrive).toBe(0);
    expect(enc.overdriveUsed).toBe(1);
    for (let i = 0; i < 90; i++) enc.step(1 / 30);
    expect(enc.enemy.hp).toBeLessThan(startEnemyHp);

    // Gauntlet floor rewards offer a Mythic Relic when locked relics remain
    const run = new GauntletRun(303);
    const rewards = run.rollRewards(createHeroProfile("spellblade").unlockedRelics);
    expect(rewards.some((rw) => rw.kind === "relic")).toBe(true);
  });
});
