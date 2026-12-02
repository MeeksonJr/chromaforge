// ChromaForge Application Bootstrap: Studio, Shimmering Gauntlet Arena & 244 Effect Codex.

import {
  createFrame,
  clearFrame,
  createFx,
  createAct,
  composite,
  backdrop,
  PAL,
} from "../vendor/pixelfx/src/core/index.js";
import {
  ROLES,
  PAL_NAMES,
  categories,
  listAllEffects,
  getEffect,
  inferDeliveryKind,
  inferElement,
  skinForElement,
} from "./engine/catalog.js";
import { STANCES, STANCE_LIST, WEAPONS, validatePoseTrack } from "./engine/stances.js";
import { STARTER_RECIPES, compileRecipe, normalizeRecipe, resolvePaletteRamp } from "./engine/recipe.js";
import { analyzeMoveBalance } from "./engine/balancer.js";
import { AudioBridge } from "./engine/audio-bridge.js";
import { MusicEngine, trackIdForContext } from "./engine/music-engine.js";
import { StudioStage, ArenaStage } from "./engine/stage.js";
import { DmRoomPreviewStage } from "./engine/dm-preview.js";
import { exportMoveBundleZip, buildContactSheetPNG, renderMoveFrames } from "./studio/exporter.js";
import { generateOklchRamp } from "./studio/palette-lab.js";
import { encodeBuildToken, decodeBuildToken, decodeMoveToken, encodeCampaignToken, decodeCampaignToken } from "./share/grimoire-codec.js";
import { loadAppState, saveAppState, resetAppState, TRANSITION_STYLES } from "./share/settings.js";
import { TransitionController } from "./engine/transitions.js";
import { TitleStage, CharacterPreviewStage } from "./engine/title-stage.js";
import {
  HEADGEAR_LIST,
  BACKGEAR_LIST,
  AURA_LIST,
  DEFAULT_CLASS_COSMETICS,
  normalizeCosmetics,
} from "./engine/cosmetics.js";
import {
  RELIC_CATALOG,
  RELIC_LIST,
  RELIC_SLOTS,
  getRelicsBySlot,
  normalizeHeroRelics,
  normalizeUnlockedRelics,
} from "./game/relics.js";
import {
  HERO_CLASSES,
  HERO_CLASS_LIST,
  ARMOR_TINTS,
  STAT_KEYS,
  STAT_LABELS,
  computeDerivedStats,
  applyHeroStatsToBalance,
  rollD20,
  pickEncounterForFloor,
  resolveEncounterChoice,
} from "./game/rpg-system.js";
import {
  MetamagicDeck,
  STARTER_DECK_IDS,
  cardRarityForRecipe,
  rollBoosterPack,
} from "./game/deck-system.js";
import { GauntletRun, getDailySeed, buildDailyFloors } from "./game/gauntlet.js";
import { createDefaultDmRoom, createDefaultDmCampaign, normalizeDmCampaign, compileDmCampaignToFloors } from "./game/dm-campaign.js";
import { CombatEncounter } from "./game/combat-loop.js";
import { FAMILIAR_CATALOG, FAMILIAR_LIST, CLASS_DEFAULT_FAMILIAR } from "./game/party-hazards.js";
import { SpellCardPreviewManager, CARD_W, CARD_H, METAMAGIC_PREVIEW_FX } from "./studio/card-preview.js";
import { TROPHY_CATALOG, loadChronicles, saveChronicles, recordChronicleEvent } from "./game/trophy-codex.js";

const appState = loadAppState();
let settings = appState.settings;
let heroProfile = appState.heroProfile;

const audio = new AudioBridge();
audio.muted = settings.muted;
audio.volume = settings.volume;

const music = new MusicEngine();
music.setVolume(settings.musicVolume ?? 0.42);
music.setMuted(!!settings.musicMuted);

const studioStage = new StudioStage();
studioStage.setBackdrop(settings.defaultBackdrop ?? "ground");
const arenaStage = new ArenaStage();
const dmPreviewStage = new DmRoomPreviewStage();
const cardPreviews = new SpellCardPreviewManager();
const boosterPreviews = new SpellCardPreviewManager();
let chronicles = loadChronicles();
const transitionCtrl = new TransitionController();
const titleStage = new TitleStage(heroProfile);
const charPreviewStage = new CharacterPreviewStage(heroProfile);

// Application State
let activeMode = "title"; // "title" | "arena" | "character" | "studio" | "codex"
let activeSlotIndex = 0;
let grimoire = [
  structuredClone(STARTER_RECIPES[0]),
  structuredClone(STARTER_RECIPES[1]),
  structuredClone(STARTER_RECIPES[2]),
  structuredClone(STARTER_RECIPES[3]),
];
let currentRecipe = structuredClone(grimoire[0]);
let compiledCurrent = compileRecipe(currentRecipe);

let gauntlet = new GauntletRun(101);
let metamagicDeck = new MetamagicDeck(STARTER_DECK_IDS);
let dmCampaign = createDefaultDmCampaign();
let dmSelectedRoom = 0;
let encounter = null;
let ghostBuild = null;
let pendingAdvantage = false;
let carryOverHp = null;
let inCampfire = false;
let bootFinished = false;

// Codex state
const ALL_EFFECTS = listAllEffects();
let codexSelected = ALL_EFFECTS.find((e) => e.id === "ice/frost-nova") ?? ALL_EFFECTS[0];
let codexInst = null;
let codexIsAct = false;
const CODEX_W = 240;
const CODEX_H = 200;
const codexFrame = createFrame(CODEX_W, CODEX_H);
const codexRgba = new Uint8ClampedArray(CODEX_W * CODEX_H * 4);
const codexBg = backdrop("ground", CODEX_W, CODEX_H, 160);

// DOM references
const $ = (id) => document.getElementById(id);
const transitionCanvas = $("transition-canvas");
const transitionCtx = transitionCanvas.getContext("2d");
const transitionImg = transitionCtx.createImageData(transitionCtrl.w, transitionCtrl.h);

const titleCanvas = $("title-canvas");
const titleCtx = titleCanvas.getContext("2d");
const titleImg = titleCtx.createImageData(titleStage.w, titleStage.h);

const charCanvas = $("character-canvas");
const charCtx = charCanvas.getContext("2d");
const charImg = charCtx.createImageData(charPreviewStage.w, charPreviewStage.h);

const studioCanvas = $("studio-canvas");
const studioCtx = studioCanvas.getContext("2d");
const studioImg = studioCtx.createImageData(studioStage.w, studioStage.h);

const arenaCanvas = $("arena-canvas");
const arenaCtx = arenaCanvas.getContext("2d");
const arenaImg = arenaCtx.createImageData(arenaStage.w, arenaStage.h);

const codexCanvas = $("codex-canvas");
const codexCtx = codexCanvas.getContext("2d");
const codexImg = codexCtx.createImageData(CODEX_W, CODEX_H);

const dmCanvas = $("dm-preview-canvas");
const dmCtx = dmCanvas ? dmCanvas.getContext("2d") : null;
const dmImg = dmCtx ? dmCtx.createImageData(dmPreviewStage.w, dmPreviewStage.h) : null;

function persistState() {
  saveAppState({ settings, heroProfile });
}

function showToast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.add("hidden"), 2600);
}

function triggerDownload(bytes, filename, mime = "application/octet-stream") {
  const blob = new Blob([bytes], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// ==================== STUDIO INIT & BINDING ====================
function populateStudioDropdowns() {
  const presetSel = $("preset-select");
  presetSel.innerHTML = `<option value="">Load Starter Preset...</option>` +
    STARTER_RECIPES.map((r, i) => `<option value="${i}">${r.name}</option>`).join("");

  $("sel-stance").innerHTML = STANCE_LIST.map((s) => `<option value="${s.id}">${s.label}</option>`).join("");
  $("sel-weapon").innerHTML = WEAPONS.map((w) => `<option value="${w}">${w === "none" ? "Barehanded" : w}</option>`).join("");

  const fxOption = (id) => {
    const fx = getEffect(id);
    return `<option value="${id}">${fx?.meta?.name ?? id} (${id})</option>`;
  };

  $("sel-windup-fx").innerHTML = ROLES.charge.map(fxOption).join("");
  $("sel-delivery-fx").innerHTML = ROLES.delivery.map(fxOption).join("");
  $("sel-impact-fx").innerHTML = ROLES.impact.map(fxOption).join("");

  $("sel-palette").innerHTML =
    `<option value="custom">Custom OKLCH Ramp</option>` +
    PAL_NAMES.map((p) => `<option value="${p}">PAL.${p}</option>`).join("");

  $("sel-studio-weather").innerHTML =
    `<option value="none">None</option>` +
    ROLES.weather.map((id) => `<option value="${id}">${id.replace("weather/", "")}</option>`).join("");
}

function syncStudioControlsFromRecipe() {
  const r = normalizeRecipe(currentRecipe);
  currentRecipe = r;
  $("inp-move-name").value = r.name;
  $("sel-stance").value = r.stance;
  $("sel-weapon").value = r.weapon;

  $("chk-windup").checked = r.windup.enabled;
  $("sel-windup-fx").value = r.windup.fxId;
  $("rng-windup-dur").value = r.windup.duration;
  $("val-windup-dur").textContent = `${r.windup.duration.toFixed(2)}s`;

  $("chk-delivery").checked = r.delivery.enabled;
  $("sel-delivery-fx").value = r.delivery.fxId;
  $("sel-trajectory").value = r.delivery.trajectory;
  $("rng-dash").value = r.dashDist;
  $("rng-delivery-dur").value = r.delivery.duration;
  $("val-delivery-dur").textContent = `${r.delivery.duration.toFixed(2)}s`;

  $("chk-impact").checked = r.impact.enabled;
  $("sel-impact-fx").value = r.impact.fxId;
  $("rng-hit-stop").value = r.hit.stop;
  $("val-hit-stop").textContent = `${r.hit.stop.toFixed(2)}s`;
  $("rng-hit-amp").value = r.hit.amp;
  $("val-hit-amp").textContent = `${r.hit.amp}px`;
  $("rng-hit-push").value = r.hit.push;
  $("val-hit-push").textContent = `${r.hit.push.toFixed(1)}`;
  $("sel-hit-skin").value = r.hit.skin || "char";

  $("sel-palette").value = typeof r.palette === "string" ? r.palette : "custom";
  $("inp-seed").value = r.seed;

  renderSwatchesAndStats();
}

function renderSwatchesAndStats() {
  const ramp = resolvePaletteRamp(currentRecipe.palette);
  $("palette-swatches").innerHTML = ramp.map((c) => `<div class="swatch" style="background:${c}" title="${c}"></div>`).join("");

  const bal = analyzeMoveBalance(currentRecipe);
  $("balance-grid").innerHTML = [
    ["Element", bal.element.toUpperCase()],
    ["Mana Cost", `${bal.manaCost} MP`],
    ["Base Damage", `${bal.baseDamage} DMG`],
    ["Startup", `${bal.startupFrames}f (${bal.startupSec}s)`],
    ["Hit-Stop", `${bal.hitStopFrames}f (${bal.hitStopSec}s)`],
    ["Interrupt", bal.interruptSpeed],
    ["Stun Power", `${bal.stunPower}`],
    ["Est. DPS", `${bal.dps}/s`],
  ]
    .map(([k, v]) => `<div class="stat-item"><span>${k}</span><strong>${v}</strong></div>`)
    .join("");

  $("grimoire-mini-list").innerHTML = grimoire
    .map(
      (m, i) =>
        `<div class="grimoire-row"><span>[${i + 1}] ${m.name}</span><span style="color:var(--accent)">${m.element}</span></div>`
    )
    .join("");
}

function rebuildStudioModule() {
  currentRecipe = normalizeRecipe(currentRecipe);
  compiledCurrent = compileRecipe(currentRecipe);
  studioStage.loadModule(compiledCurrent);
  const tl = $("rng-timeline");
  tl.min = studioStage.span.from.toFixed(2);
  tl.max = studioStage.span.to.toFixed(2);
  renderSwatchesAndStats();
}

studioStage.onAudioEvent = (cue) => {
  if (activeMode === "studio") audio.playCue(currentRecipe, cue);
};

function bindStudioEvents() {
  $("preset-select").addEventListener("change", (e) => {
    const idx = e.target.value;
    if (idx === "") return;
    currentRecipe = structuredClone(STARTER_RECIPES[Number(idx)]);
    syncStudioControlsFromRecipe();
    rebuildStudioModule();
  });

  $("inp-move-name").addEventListener("input", (e) => {
    currentRecipe.name = e.target.value;
    compiledCurrent.meta.name = currentRecipe.name;
  });

  $("sel-stance").addEventListener("change", (e) => {
    currentRecipe.stance = e.target.value;
    const st = STANCES[e.target.value];
    if (st) {
      currentRecipe.weapon = st.defaultWeapon;
      currentRecipe.twoHanded = st.twoHanded;
      $("sel-weapon").value = currentRecipe.weapon;
    }
    rebuildStudioModule();
  });

  $("sel-weapon").addEventListener("change", (e) => {
    currentRecipe.weapon = e.target.value;
    rebuildStudioModule();
  });

  $("chk-windup").addEventListener("change", (e) => {
    currentRecipe.windup.enabled = e.target.checked;
    rebuildStudioModule();
  });
  $("sel-windup-fx").addEventListener("change", (e) => {
    currentRecipe.windup.fxId = e.target.value;
    rebuildStudioModule();
  });
  $("rng-windup-dur").addEventListener("input", (e) => {
    currentRecipe.windup.duration = Number(e.target.value);
    $("val-windup-dur").textContent = `${currentRecipe.windup.duration.toFixed(2)}s`;
    rebuildStudioModule();
  });

  $("chk-delivery").addEventListener("change", (e) => {
    currentRecipe.delivery.enabled = e.target.checked;
    rebuildStudioModule();
  });
  $("sel-delivery-fx").addEventListener("change", (e) => {
    currentRecipe.delivery.fxId = e.target.value;
    currentRecipe.delivery.trajectory = inferDeliveryKind(e.target.value);
    $("sel-trajectory").value = currentRecipe.delivery.trajectory;
    rebuildStudioModule();
  });
  $("sel-trajectory").addEventListener("change", (e) => {
    currentRecipe.delivery.trajectory = e.target.value;
    rebuildStudioModule();
  });
  $("rng-dash").addEventListener("input", (e) => {
    currentRecipe.dashDist = Number(e.target.value);
    rebuildStudioModule();
  });
  $("rng-delivery-dur").addEventListener("input", (e) => {
    currentRecipe.delivery.duration = Number(e.target.value);
    $("val-delivery-dur").textContent = `${currentRecipe.delivery.duration.toFixed(2)}s`;
    rebuildStudioModule();
  });

  $("chk-impact").addEventListener("change", (e) => {
    currentRecipe.impact.enabled = e.target.checked;
    rebuildStudioModule();
  });
  $("sel-impact-fx").addEventListener("change", (e) => {
    currentRecipe.impact.fxId = e.target.value;
    rebuildStudioModule();
  });
  $("rng-hit-stop").addEventListener("input", (e) => {
    currentRecipe.hit.stop = Number(e.target.value);
    $("val-hit-stop").textContent = `${currentRecipe.hit.stop.toFixed(2)}s`;
    rebuildStudioModule();
  });
  $("rng-hit-amp").addEventListener("input", (e) => {
    currentRecipe.hit.amp = Number(e.target.value);
    $("val-hit-amp").textContent = `${currentRecipe.hit.amp}px`;
    rebuildStudioModule();
  });
  $("rng-hit-push").addEventListener("input", (e) => {
    currentRecipe.hit.push = Number(e.target.value);
    $("val-hit-push").textContent = `${currentRecipe.hit.push.toFixed(1)}`;
    rebuildStudioModule();
  });
  $("sel-hit-skin").addEventListener("change", (e) => {
    currentRecipe.hit.skin = e.target.value;
    rebuildStudioModule();
  });

  // Palette Alchemy
  $("sel-palette").addEventListener("change", (e) => {
    if (e.target.value !== "custom") {
      currentRecipe.palette = e.target.value;
      currentRecipe.element = inferElement(e.target.value, currentRecipe.delivery.fxId);
      currentRecipe.hit.skin = skinForElement(currentRecipe.element);
      $("sel-hit-skin").value = currentRecipe.hit.skin;
      rebuildStudioModule();
    }
  });

  const applyOklch = () => {
    const hue = Number($("rng-oklch-hue").value);
    const shift = Number($("rng-oklch-shift").value);
    $("val-oklch-hue").textContent = `${hue}°`;
    $("val-oklch-shift").textContent = `${shift}°`;
    currentRecipe.palette = generateOklchRamp({ baseHue: hue, chroma: 0.19, hueShift: shift, steps: 7 });
    $("sel-palette").value = "custom";
    rebuildStudioModule();
  };

  $("rng-oklch-hue").addEventListener("input", (e) => {
    $("val-oklch-hue").textContent = `${e.target.value}°`;
  });
  $("rng-oklch-shift").addEventListener("input", (e) => {
    $("val-oklch-shift").textContent = `${e.target.value}°`;
  });
  $("btn-apply-oklch").addEventListener("click", applyOklch);
  $("btn-random-oklch").addEventListener("click", () => {
    $("rng-oklch-hue").value = Math.floor(Math.random() * 360);
    $("rng-oklch-shift").value = Math.floor(Math.random() * 72 - 36);
    applyOklch();
  });

  // Transport controls
  $("btn-play-pause").addEventListener("click", () => {
    studioStage.playing = !studioStage.playing;
    $("btn-play-pause").textContent = studioStage.playing ? "Pause" : "Play";
  });
  $("btn-replay").addEventListener("click", () => {
    studioStage.playing = true;
    $("btn-play-pause").textContent = "Pause";
    studioStage.reset();
    audio.playWholeMove(currentRecipe, compiledCurrent.timing);
  });
  $("btn-step-back").addEventListener("click", () => {
    studioStage.playing = false;
    $("btn-play-pause").textContent = "Play";
    studioStage.seek((studioStage.act?.t ?? 0) - 1 / 12);
  });
  $("btn-step-fwd").addEventListener("click", () => {
    studioStage.playing = false;
    $("btn-play-pause").textContent = "Play";
    studioStage.seek((studioStage.act?.t ?? 0) + 1 / 12);
  });
  $("chk-loop").addEventListener("change", (e) => (studioStage.loop = e.target.checked));
  $("chk-slowmo").addEventListener("change", (e) => (studioStage.speed = e.target.checked ? 0.25 : 1.0));
  $("chk-skeleton").addEventListener("change", (e) => (studioStage.showSkeleton = e.target.checked));
  $("chk-onion").addEventListener("change", (e) => (studioStage.onionSkin = e.target.checked));

  $("rng-timeline").addEventListener("input", (e) => {
    studioStage.playing = false;
    $("btn-play-pause").textContent = "Play";
    studioStage.seek(Number(e.target.value));
  });

  $("sel-studio-bg").addEventListener("change", (e) => studioStage.setBackdrop(e.target.value));
  $("sel-studio-weather").addEventListener("change", (e) => studioStage.setWeather(e.target.value));
  $("inp-seed").addEventListener("change", (e) => {
    currentRecipe.seed = Number(e.target.value) || 1;
    rebuildStudioModule();
  });

  // Quick Alchemy Presets
  $("btn-quick-fast")?.addEventListener("click", () => {
    currentRecipe.stance = "rapid_flurry";
    currentRecipe.windup.duration = 0.2;
    currentRecipe.delivery.duration = 0.3;
    currentRecipe.hit.stop = 0.09;
    currentRecipe.hit.amp = 2;
    syncStudioControlsFromRecipe();
    rebuildStudioModule();
    showToast("Applied Quick Alchemy: Fast Interrupt!");
  });

  $("btn-quick-heavy")?.addEventListener("click", () => {
    currentRecipe.stance = "ground_slam";
    currentRecipe.windup.duration = 0.62;
    currentRecipe.delivery.duration = 0.48;
    currentRecipe.hit.stop = 0.22;
    currentRecipe.hit.amp = 5;
    currentRecipe.hit.push = 3.8;
    syncStudioControlsFromRecipe();
    rebuildStudioModule();
    showToast("Applied Quick Alchemy: Heavy Finisher!");
  });

  $("btn-quick-surprise")?.addEventListener("click", () => {
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    currentRecipe.stance = pick(STANCE_LIST).id;
    currentRecipe.palette = pick(PAL_NAMES);
    currentRecipe.windup.enabled = true;
    currentRecipe.windup.fxId = pick(ROLES.charge);
    currentRecipe.delivery.enabled = true;
    currentRecipe.delivery.fxId = pick(ROLES.delivery);
    currentRecipe.delivery.trajectory = inferDeliveryKind(currentRecipe.delivery.fxId);
    currentRecipe.impact.enabled = true;
    currentRecipe.impact.fxId = pick(ROLES.impact);
    currentRecipe.name = `${currentRecipe.palette[0].toUpperCase()}${currentRecipe.palette.slice(1)} Arcana`;
    currentRecipe.seed = Math.floor(Math.random() * 900) + 1;
    syncStudioControlsFromRecipe();
    rebuildStudioModule();
    showToast(`Synthesized "${currentRecipe.name}"!`);
  });

  // Grimoire Slots
  document.querySelectorAll(".btn-slot").forEach((btn) => {
    btn.addEventListener("click", () => {
      const slot = Number(btn.dataset.slot);
      activeSlotIndex = slot;
      grimoire[slot] = structuredClone(normalizeRecipe(currentRecipe));
      document.querySelectorAll(".btn-slot").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderSwatchesAndStats();
      showToast(`Saved "${currentRecipe.name}" to Grimoire Slot ${slot + 1}`);
    });
  });

  // In-browser QA Audit
  $("btn-run-audit").addEventListener("click", () => {
    const report = runInBrowserAudit(compiledCurrent);
    $("audit-output").textContent = report.text;
    $("audit-output").style.color = report.ok ? "var(--good)" : "var(--danger)";
  });

  // Exporters
  $("btn-export-zip").addEventListener("click", () => {
    const { slug, zipBytes } = exportMoveBundleZip(currentRecipe, { includeActor: true, fps: 24 });
    triggerDownload(zipBytes, `${slug}-chromaforge.zip`, "application/zip");
    showToast(`Exported ${slug}-chromaforge.zip (PNG + Aseprite JSON + JS + WAV)`);
  });

  $("btn-export-contact").addEventListener("click", () => {
    const rendered = renderMoveFrames(compiledCurrent, { fps: 24, includeActor: true });
    const png = buildContactSheetPNG(compiledCurrent, rendered);
    triggerDownload(png, `${compiledCurrent.recipe.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-contact.png`, "image/png");
    showToast("Downloaded Contact Sheet PNG");
  });
}

function runInBrowserAudit(compiled) {
  const lines = [];
  let ok = true;

  // 1. 3D IK Bone Reach
  const poseIssues = validatePoseTrack(compiled.act.poses);
  if (poseIssues.length) {
    ok = false;
    lines.push(`FAIL IK Reach: ${poseIssues[0].message}`);
  } else {
    lines.push(`PASS IK Reach: All ${compiled.act.poses.length} keyframes within <= 3.5px shortfall.`);
  }

  // 2. Canvas spill & clean termination
  const M = 24;
  const [W, H] = compiled.meta.size;
  const [OX, OY] = compiled.meta.origin;
  const big = createFrame(W + M * 2, H + M * 2, -M, -M);
  const fx = createFx(compiled, { x: OX, y: OY, seed: compiled.meta.options.seed });
  let spills = 0;
  const steps = Math.ceil(compiled.meta.duration * 30);
  for (let i = 0; i <= steps; i++) {
    if (i > 0) fx.update(1 / 30);
    clearFrame(big);
    fx.draw(big);
    for (let y = 0; y < big.h; y++) {
      for (let x = 0; x < big.w; x++) {
        if (x >= M && x < M + W && y >= M && y < M + H) continue;
        if (big.color[y * big.w + x] || (big.light[y * big.w + x] & 0xffffff)) spills++;
      }
    }
  }
  lines.push(spills === 0 ? `PASS Canvas Bounds: 0px spill across ${steps} frames.` : `WARN Canvas Bounds: ${spills}px drawn in outer margin.`);

  // 3. Bitwise seed determinism check
  const fA = createFrame(W, H);
  const fB = createFrame(W, H);
  const instA = createFx(compiled, { x: OX, y: OY, seed: 99 });
  const instB = createFx(compiled, { x: OX, y: OY, seed: 99 });
  for (let i = 0; i < 20; i++) {
    instA.update(1 / 30);
    instB.update(1 / 30);
  }
  instA.draw(fA);
  instB.draw(fB);
  let mismatch = 0;
  for (let i = 0; i < fA.color.length; i++) {
    if (fA.color[i] !== fB.color[i] || fA.light[i] !== fB.light[i]) {
      mismatch++;
      break;
    }
  }
  if (mismatch) ok = false;
  lines.push(mismatch === 0 ? "PASS Determinism: Byte-identical buffers at seed=99." : "FAIL Determinism: Buffer mismatch!");

  return { ok, text: lines.join("\n") };
}

// ==================== ARENA / D&D GAUNTLET & METAMAGIC DECK ====================
function trackChronicle(eventName, payload = {}) {
  const { newlyUnlocked } = recordChronicleEvent(chronicles, eventName, payload);
  saveChronicles(chronicles);
  if (newlyUnlocked.length) {
    showToast(`🏆 Trophy Unlocked: ${newlyUnlocked.map((t) => t.name).join(", ")}!`);
  }
}

function mountArenaCardPreviews() {
  cardPreviews.clear();
  document.querySelectorAll("#arena-move-cards canvas[data-move-slot]").forEach((cv) => {
    const m = grimoire[Number(cv.dataset.moveSlot)];
    if (!m) return;
    const fxId = m.impact?.enabled ? m.impact.fxId : m.delivery?.fxId;
    cardPreviews.mount(cv, { fxId, palette: m.palette, seed: m.seed ?? 7 });
  });
  document.querySelectorAll("#metamagic-hand canvas[data-meta-id]").forEach((cv) => {
    const id = cv.dataset.metaId;
    cardPreviews.mount(cv, { fxId: METAMAGIC_PREVIEW_FX[id] ?? "arcane/mana-burst", seed: 19 });
  });
}

function syncLevelMusic() {
  const modeForMusic = activeMode === "dm" ? "studio" : activeMode;
  const trackId = trackIdForContext(modeForMusic, gauntlet.currentFloor?.floor ?? 1, !!ghostBuild, inCampfire);
  music.setTrack(trackId);
  const track = music.getCurrentTrack();
  const badge = $("now-playing-badge");
  if (badge) badge.textContent = `♪ ${track.title}`;
}

function renderMetamagicHand() {
  const handEl = $("metamagic-hand");
  const statusEl = $("deck-status");
  const pillEl = $("active-metamagic-pill");
  if (!handEl) return;

  statusEl.textContent = `Draw: ${metamagicDeck.drawPile.length} · Discard: ${metamagicDeck.discardPile.length}`;
  if (metamagicDeck.activeCard) {
    pillEl.textContent = `PRIMED: ${metamagicDeck.activeCard.name.toUpperCase()}`;
    pillEl.classList.remove("hidden");
  } else {
    pillEl.classList.add("hidden");
  }

  handEl.innerHTML = metamagicDeck.hand
    .map(
      (c, i) => `<button class="meta-card rarity-${c.rarity}" data-meta-idx="${i}" data-testid="meta-card-${i}">
        <div class="meta-card-head">
          <canvas class="meta-preview-canvas" width="${CARD_W}" height="${CARD_H}" data-meta-id="${c.id}"></canvas>
          <div class="meta-card-info">
            <div class="meta-card-top">
              <strong>${c.name}</strong>
              <span class="badge">${c.cost} MP · ${c.tag}</span>
            </div>
            <small>${c.desc}</small>
          </div>
        </div>
      </button>`
    )
    .join("");

  mountArenaCardPreviews();

  handEl.querySelectorAll(".meta-card").forEach((btn) => {
    btn.addEventListener("click", () => {
      const res = encounter?.playMetamagicCard(Number(btn.dataset.metaIdx));
      if (res?.ok) renderMetamagicHand();
    });
  });
}

function openCampfireEncounter(floorNum) {
  inCampfire = true;
  syncLevelMusic();
  const enc = gauntlet.customCampfires?.[gauntlet.floorIndex] ?? pickEncounterForFloor(floorNum);
  const modal = $("dnd-encounter-modal");
  $("dnd-enc-title").textContent = enc.title;
  $("dnd-enc-story").textContent = enc.story;
  $("dnd-enc-result").classList.add("hidden");
  $("dnd-enc-result").textContent = "";
  $("btn-dnd-continue").classList.add("hidden");

  const choicesEl = $("dnd-enc-choices");
  choicesEl.innerHTML = enc.choices
    .map(
      (c, i) =>
        `<button class="btn btn-ghost" data-dnd-choice="${i}" data-testid="dnd-choice-${i}">
          <strong>${c.label}</strong> <small>(${c.stat.toUpperCase()} DC ${c.dc})</small>
        </button>`
    )
    .join("");

  choicesEl.querySelectorAll("button").forEach((b) => {
    b.addEventListener("click", () => {
      const choice = enc.choices[Number(b.dataset.dndChoice)];
      const res = resolveEncounterChoice(choice, heroProfile);
      choicesEl.innerHTML = "";

      const eff = res.effect ?? {};
      if (eff.healHp) {
        carryOverHp = Math.min(computeDerivedStats(heroProfile).maxHp, (carryOverHp ?? computeDerivedStats(heroProfile).maxHp) + eff.healHp);
      }
      if (eff.damageHp) {
        carryOverHp = Math.max(25, (carryOverHp ?? computeDerivedStats(heroProfile).maxHp) - eff.damageHp);
      }
      if (eff.bonusStat) {
        heroProfile.stats[eff.bonusStat] = Math.min(20, (heroProfile.stats[eff.bonusStat] ?? 10) + 1);
      }
      if (eff.gold) {
        heroProfile.gold = Math.max(0, (heroProfile.gold ?? 0) + eff.gold);
      }
      if (eff.advantageNext) {
        pendingAdvantage = true;
      }
      persistState();
      refreshHeroUI();

      const resBox = $("dnd-enc-result");
      resBox.textContent = `d20 Roll: ${res.roll.raw} + ${res.roll.modifier} = ${res.roll.total} vs DC ${res.roll.dc} -> ${res.succeeded ? "SUCCESS!" : "FAILED!"}\n${res.summary}`;
      resBox.style.color = res.succeeded ? "var(--good)" : "var(--danger)";
      resBox.classList.remove("hidden");
      $("btn-dnd-continue").classList.remove("hidden");
    });
  });

  modal.classList.remove("hidden");
}

function startEncounter(ghostDuel = null) {
  ghostBuild = ghostDuel;
  inCampfire = false;
  const floorData = gauntlet.currentFloor;
  $("reward-modal").classList.add("hidden");
  $("dnd-encounter-modal").classList.add("hidden");
  $("booster-modal").classList.add("hidden");
  $("combat-log").innerHTML = "";

  encounter = new CombatEncounter({
    stage: arenaStage,
    heroMoves: grimoire,
    floorData,
    heroProfile,
    metamagicDeck,
    advantageNext: pendingAdvantage,
    initialHeroHp: ghostDuel ? null : carryOverHp,
    audioBridge: audio,
    ghostDuel,
    combatPacing: settings.combatPacing ?? "realtime",
    onLog: (msg) => {
      const logEl = $("combat-log");
      const first = logEl.firstElementChild;
      if (first && first.dataset.rawMsg === msg) {
        const nextCount = Number(first.dataset.count || 1) + 1;
        first.dataset.count = String(nextCount);
        first.textContent = `${msg} (×${nextCount})`;
        return;
      }
      const row = document.createElement("div");
      row.dataset.rawMsg = msg;
      row.dataset.count = "1";
      row.textContent = msg;
      logEl.prepend(row);
    },
    onEvent: (eventName, payload) => trackChronicle(eventName, payload),
    onEnd: (result) => {
      const recapEl = $("run-recap-grid");
      const defEl = $("defeat-actions");
      if (recapEl && encounter) {
        recapEl.innerHTML = [
          ["Damage Dealt", `${encounter.damageDealt} DMG`],
          ["Interrupts", String(encounter.interruptsLanded)],
          ["Turns Taken", String(encounter.turnsTaken)],
          ["Hero Gold", `${heroProfile.gold ?? 0}g`],
        ]
          .map(([k, v]) => `<div class="stat-item"><span>${k}</span><strong>${v}</strong></div>`)
          .join("");
        recapEl.classList.remove("hidden");
      }

      if (result === "victory") {
        defEl?.classList.add("hidden");
        carryOverHp = encounter.hero.hp;
        heroProfile.gold = (heroProfile.gold ?? 0) + 20;
        persistState();
        if (gauntlet.isDaily) {
          trackChronicle("daily_win", { label: gauntlet.dailyLabel });
        }
        if (ghostBuild) {
          $("reward-title").textContent = `Ghost Duel Won vs ${ghostBuild.heroName}!`;
          $("reward-desc").textContent = "You defeated the shared build! Click below to return to the Gauntlet.";
          $("reward-choices").innerHTML = "";
          $("btn-next-floor").textContent = "Rematch / Continue →";
          $("btn-next-floor").classList.remove("hidden");
          $("reward-modal").classList.remove("hidden");
          return;
        }
        const rewards = gauntlet.rollRewards(heroProfile.unlockedRelics);
        $("reward-title").textContent = `Floor ${floorData.floor} Cleared!`;
        $("reward-desc").textContent = "Choose 1 Rune, Mythic Relic, or Palette to unlock:";
        $("btn-next-floor").textContent = gauntlet.floorIndex < gauntlet.totalFloors - 1 ? "Continue to Campfire →" : "Complete Gauntlet! (New Run)";
        $("btn-next-floor").classList.add("hidden");
        const choicesEl = $("reward-choices");
        choicesEl.innerHTML = rewards
          .map(
            (rw, idx) =>
              `<button class="btn btn-ghost" data-reward-idx="${idx}"><strong>${rw.label}</strong><br><small>${rw.desc ?? rw.id}</small></button>`
          )
          .join("");
        choicesEl.querySelectorAll("button").forEach((b) => {
          b.addEventListener("click", () => {
            const picked = rewards[Number(b.dataset.rewardIdx)];
            gauntlet.claimReward(picked);
            if (picked.kind === "relic" && RELIC_CATALOG[picked.id]) {
              const nextUnlocked = normalizeUnlockedRelics([...(heroProfile.unlockedRelics ?? []), picked.id]);
              heroProfile.unlockedRelics = nextUnlocked;
              heroProfile.relics = normalizeHeroRelics({ ...(heroProfile.relics ?? {}), [picked.slot]: picked.id }, nextUnlocked);
              persistState();
              refreshHeroUI();
              trackChronicle("relic_unlock", { count: nextUnlocked.length });
            }
            choicesEl.innerHTML = `<div class="telemetry">Unlocked &amp; Equipped: ${picked.kind === "relic" ? RELIC_CATALOG[picked.id]?.name : picked.id}!</div>`;
            $("btn-next-floor").classList.remove("hidden");
          });
        });
        $("reward-modal").classList.remove("hidden");
      } else {
        carryOverHp = null;
        defEl?.classList.remove("hidden");
        $("reward-title").textContent = "Defeated in the Gauntlet";
        $("reward-desc").textContent = "Inspect your run telemetry below, tune your spells in the Forge, or retry!";
        $("reward-choices").innerHTML = "";
        $("btn-next-floor").textContent = "Retry Floor →";
        $("btn-next-floor").classList.remove("hidden");
        $("reward-modal").classList.remove("hidden");
      }
    },
  });
  pendingAdvantage = false;
  if (settings.defaultBackdrop && !ghostDuel && floorData.floor === 1) {
    arenaStage.setBackdrop(settings.defaultBackdrop);
  }

  renderGauntletHeader();
  renderArenaMoveCards();
  renderMetamagicHand();
  syncLevelMusic();
}

function renderGauntletHeader() {
  const nodesEl = $("gauntlet-nodes");
  nodesEl.innerHTML = Array.from({ length: gauntlet.totalFloors }, (_, i) => {
    const cls = i < gauntlet.floorIndex ? "done" : i === gauntlet.floorIndex ? "active" : "";
    return `<span class="g-node ${cls}">F${i + 1}</span>`;
  }).join("");
  const f = gauntlet.currentFloor;
  $("arena-floor-title").textContent = ghostBuild ? `Ghost Duel: ${ghostBuild.heroName}` : `Floor ${f.floor}: ${f.title}`;

  const badge = $("run-mode-badge");
  if (badge) {
    if (ghostBuild) {
      badge.textContent = "GHOST DUEL";
      badge.classList.remove("hidden");
    } else if (gauntlet.isDaily) {
      badge.textContent = `DAILY ${gauntlet.dailyLabel}`;
      badge.classList.remove("hidden");
    } else if (gauntlet.campaignTitle) {
      badge.textContent = `DM: ${gauntlet.campaignTitle}`;
      badge.classList.remove("hidden");
    } else {
      badge.classList.add("hidden");
    }
  }
}

function renderArenaMoveCards() {
  const el = $("arena-move-cards");
  el.innerHTML = grimoire
    .map((m, i) => {
      const bal = applyHeroStatsToBalance(analyzeMoveBalance(m), heroProfile, m);
      const rarity = cardRarityForRecipe(m, bal);
      const ramp = resolvePaletteRamp(m.palette).slice(0, 7);
      const strip = ramp.map((c) => `<span style="background:${c}"></span>`).join("");
      return `<button class="move-card rarity-${rarity}" data-cast-slot="${i}" data-testid="cast-move-${i}">
        <div class="move-card-head">
          <canvas class="card-preview-canvas" width="${CARD_W}" height="${CARD_H}" data-move-slot="${i}" data-testid="move-card-canvas-${i}"></canvas>
          <div class="move-card-info">
            <strong>[${i + 1}] ${m.name}</strong>
            <small>${bal.baseDamage} DMG · ${bal.manaCost} MP · ${bal.startupFrames}f</small>
            <small style="color:var(--accent)">${m.element.toUpperCase()} · ${m.weapon} · ${rarity.toUpperCase()}</small>
          </div>
        </div>
        <div class="card-swatch-strip" aria-hidden="true">${strip}</div>
      </button>`;
    })
    .join("");

  mountArenaCardPreviews();

  el.querySelectorAll(".move-card").forEach((btn) => {
    btn.addEventListener("click", () => {
      const res = encounter?.castHeroMove(Number(btn.dataset.castSlot));
      if (res?.ok) {
        renderMetamagicHand();
        if (!arenaStage.reducedMotion) navigator.vibrate?.(18);
      }
    });
  });
}

function updateArenaHUD() {
  if (!encounter) return;
  const { hero, enemy } = encounter;
  $("hero-hud-name").textContent = hero.name;
  $("hero-hp-bar").style.width = `${(hero.hp / hero.maxHp) * 100}%`;
  $("hero-hp-text").textContent = `${hero.hp} / ${hero.maxHp}`;
  $("hero-hp-track")?.setAttribute("aria-valuemax", String(hero.maxHp));
  $("hero-hp-track")?.setAttribute("aria-valuenow", String(hero.hp));

  $("hero-mp-bar").style.width = `${(hero.mana / hero.maxMana) * 100}%`;
  $("hero-mp-text").textContent = `${Math.floor(hero.mana)} / ${hero.maxMana} MP`;
  $("hero-mp-track")?.setAttribute("aria-valuemax", String(hero.maxMana));
  $("hero-mp-track")?.setAttribute("aria-valuenow", String(Math.floor(hero.mana)));

  const odPct = Math.max(0, Math.min(100, Math.floor(encounter.overdrive ?? 0)));
  if ($("hero-od-bar")) $("hero-od-bar").style.width = `${odPct}%`;
  if ($("hero-od-text")) $("hero-od-text").textContent = odPct >= 100 ? "OVERDRIVE MAX!" : `OD ${odPct}%`;
  $("hero-od-track")?.setAttribute("aria-valuenow", String(odPct));

  const cls = HERO_CLASSES[heroProfile.classId] ?? HERO_CLASSES.spellblade;
  $("hero-class-tag").textContent = `Lv.${heroProfile.level} ${cls.name} · Gold: ${heroProfile.gold ?? 0}`;

  $("hero-state-badge").textContent = hero.state.toUpperCase();
  $("hero-state-badge").className = `state-pill ${hero.state}`;

  $("enemy-hud-name").textContent = enemy.name;
  $("enemy-hp-bar").style.width = `${(enemy.hp / enemy.maxHp) * 100}%`;
  $("enemy-hp-text").textContent = `${enemy.hp} / ${enemy.maxHp}`;
  $("enemy-hp-track")?.setAttribute("aria-valuemax", String(enemy.maxHp));
  $("enemy-hp-track")?.setAttribute("aria-valuenow", String(enemy.hp));
  $("enemy-state-badge").textContent = enemy.state.toUpperCase();
  $("enemy-state-badge").className = `state-pill ${enemy.state}`;
  $("enemy-phase-badge")?.classList.toggle("hidden", encounter.bossPhase < 2);
  $("enemy-status-tag").textContent = `Status: ${enemy.statusId ? enemy.statusId.replace("status/", "").toUpperCase() : "Normal"}`;

  const diceEl = $("arena-dice-readout");
  if (encounter.lastRoll) {
    const r = encounter.lastRoll;
    diceEl.textContent = r.isNat20
      ? `d20: NAT 20! (${r.total})`
      : r.isNat1
        ? `d20: FUMBLE 1!`
        : `d20: ${r.raw} ${r.modifier >= 0 ? "+" : ""}${r.modifier} = ${r.total}`;
  } else {
    diceEl.textContent = encounter.advantageNext ? "d20: ADVANTAGE READY" : "d20 Ready";
  }

  const ts = $("arena-timeline-status");
  if (encounter.paused && !encounter.outcome) {
    ts.textContent = "PAUSED — Read Enemy Move or Adjust Strategy";
    ts.style.color = "var(--accent)";
  } else if (enemy.state === "windup") {
    ts.textContent = encounter.combatPacing === "tactical"
      ? "BULLET-TIME WIND-UP — STRIKE TO INTERRUPT!"
      : "ENEMY WINDING UP — STRIKE NOW TO INTERRUPT!";
    ts.style.color = "var(--accent-2)";
  } else if (encounter.outcome) {
    ts.textContent = encounter.outcome === "victory" ? "VICTORY!" : "DEFEATED";
    ts.style.color = "var(--accent)";
  } else {
    ts.textContent = encounter.combatPacing === "tactical"
      ? "Tactical Turn — Enemy Waits for Your Command"
      : "Watch Enemy Wind-Up for Counter-Interrupts";
    ts.style.color = "var(--warn)";
  }

  const castBar = $("enemy-cast-bar");
  if (castBar) {
    castBar.style.width = `${Math.round(encounter.getEnemyTelegraphProgress() * 100)}%`;
  }

  const pauseBtn = $("btn-arena-pause");
  if (pauseBtn) {
    pauseBtn.textContent = encounter.paused ? "Resume [P]" : "Pause [P]";
    pauseBtn.setAttribute("aria-pressed", encounter.paused ? "true" : "false");
    pauseBtn.disabled = !!encounter.outcome;
  }

  const pacingBtn = $("btn-combat-pacing");
  if (pacingBtn) {
    pacingBtn.textContent = (settings.combatPacing ?? "realtime") === "tactical" ? "Mode: Tactical Turn" : "Mode: Real-Time";
  }

  document.querySelectorAll("#arena-move-cards .move-card").forEach((btn, i) => {
    const bal = applyHeroStatsToBalance(analyzeMoveBalance(grimoire[i]), heroProfile, grimoire[i]);
    btn.disabled = !encounter.canHeroAct() || hero.mana < bal.manaCost;
  });
  document.querySelectorAll("#metamagic-hand .meta-card").forEach((btn, i) => {
    const card = metamagicDeck.hand[i];
    btn.disabled = !card || !encounter.canHeroAct() || !!metamagicDeck.activeCard || hero.mana < card.cost;
  });
  $("btn-hero-guard").disabled = !encounter.canHeroAct();
  const odBtn = $("btn-cast-overdrive");
  if (odBtn) {
    const ready = odPct >= 100;
    odBtn.disabled = !encounter.canHeroAct() || !ready;
    odBtn.classList.toggle("ready", ready);
    const sub = $("btn-overdrive-sub");
    if (sub) sub.textContent = ready ? cls.ultimateName : `Charge ${odPct}%`;
  }
  $("btn-redraw-hand").disabled = !encounter.canHeroAct();
  $("btn-open-booster").disabled = (heroProfile.gold ?? 0) < 25;

  const famCfg = FAMILIAR_CATALOG[encounter.getPreferredFamiliarId()] ?? FAMILIAR_CATALOG.wisp;
  const famCost = encounter.getPreferredFamiliarCost(famCfg.id);
  const sumBtn = $("btn-summon-familiar");
  if (sumBtn) {
    sumBtn.textContent = `Summon ${famCfg.name} (${famCost} MP)`;
    sumBtn.disabled = !encounter.canHeroAct() || hero.mana < famCost;
  }
  const famBadge = $("familiar-badge");
  if (famBadge) {
    famBadge.textContent = encounter.allies.length
      ? `Familiar: ${encounter.allies.map((a) => a.name).join(" + ")}`
      : "Familiar: None";
  }

  const nextHaz = encounter.getNextHazardConfig();
  const hazBtn = $("btn-deploy-hazard");
  if (hazBtn) {
    hazBtn.textContent = `Lay ${nextHaz.name} (${nextHaz.mpCost} MP)`;
    hazBtn.disabled = !encounter.canHeroAct() || hero.mana < nextHaz.mpCost;
  }
  const hazBadge = $("hazard-badge");
  if (hazBadge) {
    hazBadge.textContent = encounter.hazards.length
      ? `Hazards: ${encounter.hazards.length} (${encounter.hazards.map((h) => h.name).join(", ")})`
      : "Hazards: 0";
  }
}

function bindArenaEvents() {
  $("btn-hero-guard").addEventListener("click", () => encounter?.triggerHeroGuard());
  $("btn-cast-overdrive")?.addEventListener("click", () => encounter?.castOverdrive());
  $("btn-summon-familiar").addEventListener("click", () => encounter?.summonFamiliar());
  $("btn-deploy-hazard").addEventListener("click", () => encounter?.deployHazard());
  $("btn-arena-pause")?.addEventListener("click", () => encounter?.togglePaused());
  $("btn-combat-pacing")?.addEventListener("click", () => {
    settings.combatPacing = (settings.combatPacing ?? "realtime") === "tactical" ? "realtime" : "tactical";
    encounter?.setCombatPacing(settings.combatPacing);
    persistState();
    showToast(settings.combatPacing === "tactical" ? "Switched to Tactical Turn Pacing" : "Switched to Real-Time Action Pacing");
  });
  $("btn-defeat-forge")?.addEventListener("click", () => {
    $("reward-modal").classList.add("hidden");
    navigateTo("studio");
  });
  $("btn-defeat-hero")?.addEventListener("click", () => {
    $("reward-modal").classList.add("hidden");
    navigateTo("character");
  });
  $("btn-redraw-hand").addEventListener("click", () => {
    if (!encounter?.canHeroAct()) return;
    metamagicDeck.redrawHand();
    audio.playFoley("card_draw");
    renderMetamagicHand();
  });

  $("btn-open-booster").addEventListener("click", () => {
    if ((heroProfile.gold ?? 0) < 25) {
      showToast("Need 25 Gold to open a Booster Pack!");
      return;
    }
    heroProfile.gold -= 25;
    persistState();
    refreshHeroUI();
    audio.playFoley("booster_open");
    const pulls = rollBoosterPack();
    const grid = $("booster-choices");
    grid.innerHTML = pulls
      .map(
        (c, i) => `<button class="meta-card rarity-${c.rarity}" data-pull-idx="${i}" data-testid="booster-pick-${i}">
          <div class="meta-card-head">
            <canvas class="meta-preview-canvas" width="${CARD_W}" height="${CARD_H}" data-booster-id="${c.id}"></canvas>
            <div class="meta-card-info">
              <div class="meta-card-top">
                <strong>${c.name}</strong>
                <span class="badge">${c.cost} MP · ${c.tag}</span>
              </div>
              <small>${c.desc}</small>
            </div>
          </div>
        </button>`
      )
      .join("");
    boosterPreviews.clear();
    grid.querySelectorAll("canvas[data-booster-id]").forEach((cv) => {
      boosterPreviews.mount(cv, { fxId: METAMAGIC_PREVIEW_FX[cv.dataset.boosterId] ?? "arcane/mana-burst", seed: 29 });
    });
    grid.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => {
        const picked = pulls[Number(b.dataset.pullIdx)];
        metamagicDeck.addCard(picked.id);
        audio.playFoley("card_draw");
        $("booster-modal").classList.add("hidden");
        renderMetamagicHand();
        showToast(`Added ${picked.name} to your Campaign Deck!`);
      });
    });
    $("booster-modal").classList.remove("hidden");
  });
  $("btn-close-booster").addEventListener("click", () => $("booster-modal").classList.add("hidden"));

  $("btn-restart-run").addEventListener("click", () => {
    carryOverHp = null;
    pendingAdvantage = false;
    metamagicDeck = new MetamagicDeck(STARTER_DECK_IDS);
    gauntlet = new GauntletRun(Math.floor(Math.random() * 9000) + 100);
    startEncounter(null);
  });
  $("btn-daily-run")?.addEventListener("click", startDailyRun);
  $("btn-next-floor").addEventListener("click", () => {
    $("reward-modal").classList.add("hidden");
    if (ghostBuild) {
      startEncounter(null);
      return;
    }
    if (encounter?.outcome === "victory") {
      if (gauntlet.floorIndex < gauntlet.totalFloors - 1) {
        openCampfireEncounter(gauntlet.currentFloor.floor);
      } else {
        carryOverHp = null;
        gauntlet = new GauntletRun(gauntlet.seed + 1);
        startEncounter(null);
      }
      return;
    }
    startEncounter(null);
  });

  $("btn-dnd-continue").addEventListener("click", () => {
    $("dnd-encounter-modal").classList.add("hidden");
    gauntlet.advanceFloor();
    startEncounter(null);
  });

  window.addEventListener("keydown", (e) => {
    if (activeMode !== "arena") return;
    if (["1", "2", "3", "4"].includes(e.key)) {
      encounter?.castHeroMove(Number(e.key) - 1);
    } else if (e.code === "Space") {
      e.preventDefault();
      encounter?.triggerHeroGuard();
    } else if (e.key === "f" || e.key === "F") {
      encounter?.summonFamiliar();
    } else if (e.key === "h" || e.key === "H") {
      encounter?.deployHazard();
    } else if (e.key === "r" || e.key === "R" || e.key === "5") {
      encounter?.castOverdrive();
    } else if (e.key === "p" || e.key === "P") {
      encounter?.togglePaused();
    }
  });
}

// ==================== CODEX (ALL 244 EFFECTS) ====================
const fmtDur = (d) => `${Number(Number(d ?? 0).toFixed(2))}s`;
function initCodex() {
  $("codex-category").innerHTML =
    `<option value="all">All ${categories.length} Categories (${ALL_EFFECTS.length})</option>` +
    categories.map((c) => `<option value="${c.id}">${c.name}</option>`).join("");

  $("codex-palette").innerHTML =
    `<option value="default">Default Palette</option>` +
    PAL_NAMES.map((p) => `<option value="${p}">PAL.${p}</option>`).join("");

  const renderGrid = () => {
    const q = $("codex-search").value.trim().toLowerCase();
    const cat = $("codex-category").value;
    const filtered = ALL_EFFECTS.filter((item) => {
      if (cat !== "all" && item.category !== cat) return false;
      if (!q) return true;
      return (
        item.id.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
    $("codex-count").textContent = `${filtered.length} effects`;
    $("codex-grid").innerHTML = filtered
      .map(
        (item) =>
          `<button class="codex-item ${codexSelected?.id === item.id ? "active" : ""}" data-fx-id="${item.id}">
            <strong>${item.name}</strong>
            <small>${item.id} · ${item.loop ? "LOOP" : fmtDur(item.duration)}${item.hasAct ? " · 3D ACT" : ""}</small>
          </button>`
      )
      .join("");

    $("codex-grid").querySelectorAll(".codex-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        codexSelected = ALL_EFFECTS.find((e) => e.id === btn.dataset.fxId);
        renderGrid();
        loadCodexPreview();
      });
    });
  };

  $("codex-search").addEventListener("input", renderGrid);
  $("codex-category").addEventListener("change", renderGrid);
  $("codex-palette").addEventListener("change", loadCodexPreview);
  $("codex-acted").addEventListener("change", loadCodexPreview);

  const sendToForge = (slotRole) => {
    if (!codexSelected) return;
    if (slotRole === "windup") {
      currentRecipe.windup.enabled = true;
      currentRecipe.windup.fxId = codexSelected.id;
    } else if (slotRole === "delivery") {
      currentRecipe.delivery.enabled = true;
      currentRecipe.delivery.fxId = codexSelected.id;
      currentRecipe.delivery.trajectory = inferDeliveryKind(codexSelected.id);
    } else {
      currentRecipe.impact.enabled = true;
      currentRecipe.impact.fxId = codexSelected.id;
    }
    switchMode("studio");
    syncStudioControlsFromRecipe();
    rebuildStudioModule();
    showToast(`Sent ${codexSelected.id} to Move Forge (${slotRole})`);
  };

  $("btn-send-windup").addEventListener("click", () => sendToForge("windup"));
  $("btn-send-delivery").addEventListener("click", () => sendToForge("delivery"));
  $("btn-send-impact").addEventListener("click", () => sendToForge("impact"));

  renderGrid();
  loadCodexPreview();
}

function loadCodexPreview() {
  if (!codexSelected) return;
  const palKey = $("codex-palette").value;
  const opts = palKey !== "default" && PAL[palKey] ? { palette: PAL[palKey] } : {};
  const useAct = $("codex-acted").checked && codexSelected.hasAct;
  codexIsAct = useAct;
  if (useAct) {
    codexInst = createAct(codexSelected.mod, { x: 82, y: 160, seed: 7, ...opts });
  } else {
    codexInst = createFx(codexSelected.mod, { x: 120, y: 140, seed: 7, ...opts });
  }
  $("codex-detail-name").textContent = codexSelected.name;
  $("codex-detail-desc").textContent = codexSelected.desc;
  $("codex-detail-meta").innerHTML = [
    ["ID", codexSelected.id],
    ["Duration", codexSelected.loop ? `${fmtDur(codexSelected.duration)} (Loop)` : fmtDur(codexSelected.duration)],
    ["Has 3D Act", codexSelected.hasAct ? (codexSelected.onBody ? "Yes (onBody)" : "Yes") : "No"],
    ["Native Size", `${codexSelected.size[0]}x${codexSelected.size[1]}`],
  ]
    .map(([k, v]) => `<div class="stat-item"><span>${k}</span><strong>${v}</strong></div>`)
    .join("");
}

// ==================== CHARACTER CREATOR, TITLE SCREEN & SETTINGS ====================
function refreshHeroUI() {
  heroProfile.cosmetics = normalizeCosmetics(heroProfile.cosmetics, heroProfile.classId);
  heroProfile.unlockedRelics = normalizeUnlockedRelics(heroProfile.unlockedRelics);
  heroProfile.relics = normalizeHeroRelics(heroProfile.relics, heroProfile.unlockedRelics);

  titleStage.syncHero(heroProfile);
  charPreviewStage.syncHero(heroProfile);

  const cls = HERO_CLASSES[heroProfile.classId] ?? HERO_CLASSES.spellblade;
  const derived = computeDerivedStats(heroProfile);

  const pill = $("title-hero-pill");
  if (pill) pill.textContent = `Hero: ${heroProfile.name} · Lv.${heroProfile.level} ${cls.name}`;

  $("inp-hero-name").value = heroProfile.name;
  $("sel-hero-weapon").value = heroProfile.weapon;
  if ($("sel-hero-headgear")) $("sel-hero-headgear").value = heroProfile.cosmetics.headgear;
  if ($("sel-hero-backgear")) $("sel-hero-backgear").value = heroProfile.cosmetics.backgear;
  if ($("sel-hero-aura")) $("sel-hero-aura").value = heroProfile.cosmetics.aura;

  const unlockedSet = new Set(heroProfile.unlockedRelics);
  for (const slot of RELIC_SLOTS) {
    const sel = $(`sel-relic-${slot}`);
    if (!sel) continue;
    sel.innerHTML = getRelicsBySlot(slot)
      .map((r) => {
        const owned = unlockedSet.has(r.id);
        return `<option value="${r.id}" ${owned ? "" : "disabled"}>${r.name}${owned ? "" : " (Locked)"}</option>`;
      })
      .join("");
    sel.value = heroProfile.relics[slot];
  }
  const lockedCount = RELIC_LIST.filter((r) => !unlockedSet.has(r.id)).length;
  const forgeBtn = $("btn-forge-relic");
  if (forgeBtn) {
    forgeBtn.disabled = lockedCount === 0 || (heroProfile.gold ?? 0) < 35;
    forgeBtn.textContent = lockedCount === 0 ? "All Relics Owned" : `Forge Relic (${heroProfile.unlockedRelics.length}/12 · 35g)`;
  }
  const relSummary = $("char-relic-summary");
  if (relSummary) {
    relSummary.textContent = RELIC_SLOTS.map((s) => `${RELIC_CATALOG[heroProfile.relics[s]]?.name}: ${RELIC_CATALOG[heroProfile.relics[s]]?.desc}`).join(" | ");
  }

  const famId = heroProfile.familiarId ?? CLASS_DEFAULT_FAMILIAR[heroProfile.classId] ?? "wisp";
  if ($("sel-hero-familiar")) $("sel-hero-familiar").value = famId;
  if ($("char-familiar-desc")) $("char-familiar-desc").textContent = (FAMILIAR_CATALOG[famId] ?? FAMILIAR_CATALOG.wisp).desc;
  $("val-points-left").textContent = String(heroProfile.bonusPoints ?? 0);

  $("char-derived-grid").innerHTML = [
    ["Max HP", `${derived.maxHp}`],
    ["Max Mana", `${derived.maxMana}`],
    ["Melee / Spell", `+${derived.meleeBonus} / +${derived.spellBonus}`],
    ["Startup Speed", `${Math.round(derived.startupScale * 100)}%`],
    ["Crit Threshold", `${derived.critMin}+`],
    ["Gold", `${heroProfile.gold ?? 0}`],
  ]
    .map(([k, v]) => `<div class="stat-item"><span>${k}</span><strong>${v}</strong></div>`)
    .join("");
  $("char-passive-desc").textContent = cls.passive;
  if ($("char-ultimate-desc")) {
    $("char-ultimate-desc").textContent = `Overdrive [${cls.ultimateName}]: ${cls.ultimateDesc}`;
  }

  document.querySelectorAll(".tint-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tint === heroProfile.tint);
  });
  document.querySelectorAll(".class-card").forEach((b) => {
    b.classList.toggle("active", b.dataset.classId === heroProfile.classId);
  });

  const allocEl = $("stat-allocator");
  allocEl.innerHTML = STAT_KEYS.map((k) => {
    const val = heroProfile.stats[k];
    const mod = Math.floor((val - 10) / 2);
    return `<div class="stat-alloc-row">
      <div class="stat-alloc-label">
        <strong>${k.toUpperCase()} (${mod >= 0 ? "+" : ""}${mod})</strong>
        <small>${STAT_LABELS[k]}</small>
      </div>
      <div class="stat-alloc-ctrl">
        <button class="btn btn-mini" data-stat-dec="${k}" aria-label="Decrease ${k}" ${val <= 8 ? "disabled" : ""}>-</button>
        <b data-testid="stat-val-${k}">${val}</b>
        <button class="btn btn-mini" data-stat-inc="${k}" data-testid="btn-inc-${k}" aria-label="Increase ${k}" ${(heroProfile.bonusPoints ?? 0) <= 0 || val >= 20 ? "disabled" : ""}>+</button>
      </div>
    </div>`;
  }).join("");

  allocEl.querySelectorAll("[data-stat-inc]").forEach((b) => {
    b.addEventListener("click", () => {
      const k = b.dataset.statInc;
      if ((heroProfile.bonusPoints ?? 0) > 0 && heroProfile.stats[k] < 20) {
        heroProfile.stats[k]++;
        heroProfile.bonusPoints--;
        persistState();
        refreshHeroUI();
      }
    });
  });

  allocEl.querySelectorAll("[data-stat-dec]").forEach((b) => {
    b.addEventListener("click", () => {
      const k = b.dataset.statDec;
      if (heroProfile.stats[k] > 8) {
        heroProfile.stats[k]--;
        heroProfile.bonusPoints = (heroProfile.bonusPoints ?? 0) + 1;
        persistState();
        refreshHeroUI();
      }
    });
  });
}

function initCharacterAndTitle() {
  $("sel-hero-weapon").innerHTML = WEAPONS.map((w) => `<option value="${w}">${w === "none" ? "Barehanded" : w}</option>`).join("");
  if ($("sel-hero-headgear")) {
    $("sel-hero-headgear").innerHTML = HEADGEAR_LIST.map((h) => `<option value="${h.id}">${h.name}</option>`).join("");
    $("sel-hero-headgear").addEventListener("change", (e) => {
      heroProfile.cosmetics = normalizeCosmetics({ ...(heroProfile.cosmetics ?? {}), headgear: e.target.value }, heroProfile.classId);
      persistState();
      refreshHeroUI();
    });
  }
  if ($("sel-hero-backgear")) {
    $("sel-hero-backgear").innerHTML = BACKGEAR_LIST.map((b) => `<option value="${b.id}">${b.name}</option>`).join("");
    $("sel-hero-backgear").addEventListener("change", (e) => {
      heroProfile.cosmetics = normalizeCosmetics({ ...(heroProfile.cosmetics ?? {}), backgear: e.target.value }, heroProfile.classId);
      persistState();
      refreshHeroUI();
    });
  }
  if ($("sel-hero-aura")) {
    $("sel-hero-aura").innerHTML = AURA_LIST.map((a) => `<option value="${a.id}">${a.name}</option>`).join("");
    $("sel-hero-aura").addEventListener("change", (e) => {
      heroProfile.cosmetics = normalizeCosmetics({ ...(heroProfile.cosmetics ?? {}), aura: e.target.value }, heroProfile.classId);
      persistState();
      refreshHeroUI();
    });
  }

  for (const slot of RELIC_SLOTS) {
    $(`sel-relic-${slot}`)?.addEventListener("change", (e) => {
      heroProfile.relics = normalizeHeroRelics({ ...(heroProfile.relics ?? {}), [slot]: e.target.value }, heroProfile.unlockedRelics);
      persistState();
      refreshHeroUI();
    });
  }
  $("btn-forge-relic")?.addEventListener("click", () => {
    const owned = new Set(normalizeUnlockedRelics(heroProfile.unlockedRelics));
    const pool = RELIC_LIST.filter((r) => !owned.has(r.id));
    if (!pool.length) {
      showToast("All 12 Mythic Relics are already unlocked!");
      return;
    }
    if ((heroProfile.gold ?? 0) < 35) {
      showToast("Need 35 Gold to forge a random Mythic Relic!");
      return;
    }
    const picked = pool[Math.floor(Math.random() * pool.length)];
    heroProfile.gold -= 35;
    heroProfile.unlockedRelics = [...owned, picked.id];
    heroProfile.relics = normalizeHeroRelics({ ...(heroProfile.relics ?? {}), [picked.slot]: picked.id }, heroProfile.unlockedRelics);
    persistState();
    refreshHeroUI();
    trackChronicle("relic_unlock", { count: heroProfile.unlockedRelics.length });
    audio.playFoley("booster_open");
    showToast(`Forged & Equipped Relic: ${picked.name}!`);
  });

  $("sel-hero-familiar").innerHTML = FAMILIAR_LIST.map(
    (f) => `<option value="${f.id}">${f.name} (${f.mpCost} MP)</option>`
  ).join("");
  $("sel-hero-familiar").addEventListener("change", (e) => {
    heroProfile.familiarId = e.target.value;
    persistState();
    refreshHeroUI();
  });

  $("hero-tint-swatches").innerHTML = ARMOR_TINTS.map(
    (hexCol) => `<button class="tint-btn" data-tint="${hexCol}" style="background:${hexCol}" aria-label="Select armor tint ${hexCol}"></button>`
  ).join("");

  $("hero-tint-swatches").querySelectorAll(".tint-btn").forEach((b) => {
    b.addEventListener("click", () => {
      heroProfile.tint = b.dataset.tint;
      persistState();
      refreshHeroUI();
    });
  });

  $("class-cards-grid").innerHTML = HERO_CLASS_LIST.map(
    (c) => `<button class="class-card" data-class-id="${c.id}" data-testid="class-card-${c.id}">
      <strong>${c.name}</strong>
      <small>${c.weapon === "none" ? "Arcane Focus" : c.weapon.toUpperCase()} · ${c.passive}</small>
    </button>`
  ).join("");

  $("class-cards-grid").querySelectorAll(".class-card").forEach((b) => {
    b.addEventListener("click", () => {
      const cls = HERO_CLASSES[b.dataset.classId];
      if (!cls) return;
      heroProfile.classId = cls.id;
      heroProfile.tint = cls.tint;
      heroProfile.weapon = cls.weapon;
      heroProfile.twoHanded = cls.twoHanded;
      heroProfile.familiarId = CLASS_DEFAULT_FAMILIAR[cls.id] ?? "wisp";
      heroProfile.cosmetics = { ...(DEFAULT_CLASS_COSMETICS[cls.id] ?? cls.cosmetics) };
      heroProfile.stats = { ...cls.stats };
      heroProfile.bonusPoints = 6;
      persistState();
      refreshHeroUI();
      charPreviewStage.triggerFlourish();
    });
  });

  $("inp-hero-name").addEventListener("input", (e) => {
    heroProfile.name = e.target.value || "Kaelen";
    persistState();
    titleStage.syncHero(heroProfile);
    const cls = HERO_CLASSES[heroProfile.classId] ?? HERO_CLASSES.spellblade;
    $("title-hero-pill").textContent = `Hero: ${heroProfile.name} · Lv.${heroProfile.level} ${cls.name}`;
  });

  $("sel-hero-weapon").addEventListener("change", (e) => {
    heroProfile.weapon = e.target.value;
    heroProfile.twoHanded = ["greatsword", "scythe", "hammer", "spear"].includes(heroProfile.weapon);
    persistState();
    refreshHeroUI();
  });

  $("btn-char-spin").addEventListener("click", () => {
    charPreviewStage.spin = !charPreviewStage.spin;
    $("btn-char-spin").setAttribute("aria-pressed", charPreviewStage.spin ? "true" : "false");
    $("btn-char-spin").textContent = charPreviewStage.spin ? "Stop Spin" : "Spin 360°";
  });

  $("btn-char-flourish").addEventListener("click", () => {
    charPreviewStage.triggerFlourish();
  });

  $("btn-test-d20").addEventListener("click", () => {
    const roll = rollD20({ modifier: Math.floor((heroProfile.stats.int - 10) / 2), dc: 12 });
    charPreviewStage.triggerTestRoll(roll);
    audio.playFoley("dice_roll");
    if (roll.isNat20) audio.playFoley("nat20_fanfare");
    else if (roll.isNat1) audio.playFoley("nat1_fumble");
  });

  $("btn-save-enter-campaign").addEventListener("click", () => {
    carryOverHp = null;
    startEncounter(null);
    navigateTo("arena");
  });

  // Title Menu Buttons
  $("menu-start-campaign").addEventListener("click", () => navigateTo("arena"));
  $("menu-character").addEventListener("click", () => navigateTo("character"));
  $("menu-forge").addEventListener("click", () => navigateTo("studio"));
  $("menu-codex").addEventListener("click", () => navigateTo("codex"));
  $("menu-daily-run")?.addEventListener("click", () => startDailyRun(true));
  $("menu-dm-studio")?.addEventListener("click", () => navigateTo("dm"));
  $("menu-ghost-duel").addEventListener("click", () => {
    const ghostMoves = [STARTER_RECIPES[4], STARTER_RECIPES[1], STARTER_RECIPES[5], STARTER_RECIPES[2]];
    navigateTo("arena", () => {
      startEncounter({ heroName: "Shadow Weaver (Ghost)", moves: ghostMoves });
      showToast("Started Ghost Duel!");
    });
  });
  $("menu-settings").addEventListener("click", openSettingsModal);
  $("menu-trophies")?.addEventListener("click", openTrophyModal);
  $("btn-go-title").addEventListener("click", () => navigateTo("title"));

  refreshHeroUI();
}

function openTrophyModal() {
  const statsGrid = $("chronicles-stats-grid");
  if (statsGrid) {
    const dailyStr = chronicles.dailyClears?.length ? `${chronicles.dailyClears.length} (${chronicles.dailyClears.slice(-2).join(", ")})` : "0";
    statsGrid.innerHTML = [
      ["Victories", String(chronicles.totalVictories ?? 0)],
      ["Highest Hit", `${chronicles.highestHit ?? 0} DMG`],
      ["Nat 20 Crits", String(chronicles.nat20Count ?? 0)],
      ["Interrupts", String(chronicles.interrupts ?? 0)],
      ["Hazard Slams", String(chronicles.hazardSlams ?? 0)],
      ["Daily Clears", dailyStr],
    ]
      .map(([k, v]) => `<div class="stat-item"><span>${k}</span><strong>${v}</strong></div>`)
      .join("");
  }

  const grid = $("trophy-grid");
  if (grid) {
    const unlockedSet = new Set(chronicles.unlockedTrophies ?? []);
    grid.innerHTML = TROPHY_CATALOG.map((t) => {
      const unlocked = unlockedSet.has(t.id);
      return `<div class="trophy-item ${unlocked ? "unlocked" : ""}" data-testid="trophy-${t.id}">
        <div class="trophy-icon" aria-hidden="true">${unlocked ? t.icon : "🔒"}</div>
        <div class="trophy-body">
          <strong>${t.name} ${unlocked ? "· UNLOCKED" : ""}</strong>
          <small>${t.desc}</small>
        </div>
      </div>`;
    }).join("");
  }

  $("trophy-modal")?.classList.remove("hidden");
}

function applySettingsToRuntime() {
  audio.volume = settings.volume;
  audio.muted = settings.muted;
  audio.setMode?.(settings.audioMode ?? "synth");
  music.setVolume(settings.musicVolume ?? 0.42);
  music.setMuted(!!settings.musicMuted);
  music.setTimbre?.(settings.audioMode === "cc0_pack" ? "acoustic" : "retro");

  const audioBtn = $("btn-audio-toggle");
  if (audioBtn) {
    audioBtn.textContent = settings.muted ? "SFX: OFF" : "SFX: ON";
    audioBtn.setAttribute("aria-pressed", settings.muted ? "true" : "false");
  }
  const musicBtn = $("btn-music-toggle");
  if (musicBtn) {
    musicBtn.textContent = settings.musicMuted ? "Music: OFF" : "Music: ON";
    musicBtn.setAttribute("aria-pressed", settings.musicMuted ? "true" : "false");
  }
  setReducedMotion(settings.reducedMotion);
  document.body.classList.toggle("crt-scanlines", !!settings.crtScanlines);
  studioStage.setBackdrop(settings.defaultBackdrop ?? "ground");
  $("sel-studio-bg").value = settings.defaultBackdrop ?? "ground";
}

function openSettingsModal() {
  $("rng-set-volume").value = settings.volume;
  $("val-set-volume").textContent = `${Math.round(settings.volume * 100)}%`;
  $("rng-set-music-vol").value = settings.musicVolume ?? 0.42;
  $("val-set-music-vol").textContent = `${Math.round((settings.musicVolume ?? 0.42) * 100)}%`;
  $("chk-set-muted").checked = settings.muted;
  $("chk-set-music-muted").checked = !!settings.musicMuted;
  $("chk-set-reduced").checked = settings.reducedMotion;
  $("chk-set-crt").checked = settings.crtScanlines;
  $("sel-set-backdrop").value = settings.defaultBackdrop ?? "ground";
  $("sel-set-transition").value = settings.transitionStyle ?? "transitions/diamond-wipe";
  if ($("sel-set-audio-mode")) $("sel-set-audio-mode").value = settings.audioMode ?? "synth";
  $("settings-modal").classList.remove("hidden");
}

function initSettingsModal() {
  $("sel-set-transition").innerHTML = TRANSITION_STYLES.map(
    (t) => `<option value="${t.id}">${t.label}</option>`
  ).join("");

  $("btn-open-trophies")?.addEventListener("click", openTrophyModal);
  $("btn-close-trophies")?.addEventListener("click", () => $("trophy-modal").classList.add("hidden"));
  $("btn-open-settings").addEventListener("click", openSettingsModal);
  $("btn-close-settings").addEventListener("click", () => $("settings-modal").classList.add("hidden"));
  $("btn-settings-done").addEventListener("click", () => {
    $("settings-modal").classList.add("hidden");
    showToast("Settings saved!");
  });

  $("rng-set-volume").addEventListener("input", (e) => {
    settings.volume = Number(e.target.value);
    $("val-set-volume").textContent = `${Math.round(settings.volume * 100)}%`;
    applySettingsToRuntime();
    persistState();
  });

  $("rng-set-music-vol").addEventListener("input", (e) => {
    settings.musicVolume = Number(e.target.value);
    $("val-set-music-vol").textContent = `${Math.round(settings.musicVolume * 100)}%`;
    applySettingsToRuntime();
    persistState();
  });

  $("chk-set-muted").addEventListener("change", (e) => {
    settings.muted = e.target.checked;
    applySettingsToRuntime();
    persistState();
  });

  $("chk-set-music-muted").addEventListener("change", (e) => {
    settings.musicMuted = e.target.checked;
    applySettingsToRuntime();
    persistState();
  });

  $("chk-set-reduced").addEventListener("change", (e) => {
    settings.reducedMotion = e.target.checked;
    applySettingsToRuntime();
    persistState();
  });

  $("chk-set-crt").addEventListener("change", (e) => {
    settings.crtScanlines = e.target.checked;
    applySettingsToRuntime();
    persistState();
  });

  $("sel-set-backdrop").addEventListener("change", (e) => {
    settings.defaultBackdrop = e.target.value;
    applySettingsToRuntime();
    persistState();
  });

  $("sel-set-transition").addEventListener("change", (e) => {
    settings.transitionStyle = e.target.value;
    persistState();
  });

  $("sel-set-audio-mode")?.addEventListener("change", (e) => {
    settings.audioMode = e.target.value;
    applySettingsToRuntime();
    persistState();
    showToast(settings.audioMode === "cc0_pack" ? "Switched to Acoustic CC0 Audio Pack!" : "Switched to Zero-Asset Retro Synth!");
  });

  $("btn-preview-audio-pack")?.addEventListener("click", () => {
    audio.unlock();
    audio.playFoley("nat20_fanfare");
  });

  $("btn-reset-profile").addEventListener("click", () => {
    const fresh = resetAppState();
    settings = fresh.settings;
    heroProfile = fresh.heroProfile;
    applySettingsToRuntime();
    refreshHeroUI();
    showToast("Hero & Settings reset to defaults!");
  });
}

// ==================== DUNGEON MASTER STUDIO & DAILY SEED RUN ====================
function startDailyRun(shouldNavigate = false) {
  const daily = buildDailyFloors();
  carryOverHp = null;
  pendingAdvantage = false;
  metamagicDeck = new MetamagicDeck(STARTER_DECK_IDS);
  gauntlet = new GauntletRun(daily.seed, {
    floors: daily.floors,
    isDaily: true,
    dailyLabel: daily.label,
  });
  const launch = () => {
    startEncounter(null);
    showToast(`Started Daily Gauntlet (${daily.label})!`);
  };
  if (shouldNavigate || activeMode !== "arena") {
    navigateTo("arena", launch);
  } else {
    launch();
  }
}

function startDmCampaign(campaign, { transition = true } = {}) {
  dmCampaign = normalizeDmCampaign(campaign);
  trackChronicle("dm_campaign", { title: dmCampaign.title });
  const compiled = compileDmCampaignToFloors(dmCampaign);
  carryOverHp = null;
  pendingAdvantage = false;
  metamagicDeck = new MetamagicDeck(STARTER_DECK_IDS);
  gauntlet = new GauntletRun(777, {
    floors: compiled.floors,
    campaignTitle: compiled.campaignTitle,
    customCampfires: compiled.customCampfires,
  });
  const launch = () => {
    startEncounter(null);
    showToast(`Launching DM Campaign: ${compiled.campaignTitle}`);
  };
  if (transition && activeMode !== "arena") {
    navigateTo("arena", launch);
  } else {
    switchModeImmediate("arena");
    launch();
  }
}

function renderDmStudio() {
  if (!$("view-dm")) return;
  dmCampaign = normalizeDmCampaign(dmCampaign);
  dmSelectedRoom = Math.max(0, Math.min(dmCampaign.rooms.length - 1, dmSelectedRoom));
  const room = dmCampaign.rooms[dmSelectedRoom];

  $("inp-dm-title").value = dmCampaign.title;
  $("inp-dm-author").value = dmCampaign.author;
  $("dm-room-heading").textContent = `Room ${dmSelectedRoom + 1} of ${dmCampaign.rooms.length} Editor`;

  $("dm-room-tabs").innerHTML = dmCampaign.rooms
    .map(
      (r, idx) =>
        `<button class="btn dm-room-btn ${idx === dmSelectedRoom ? "active" : ""}" data-dm-room="${idx}" data-testid="dm-room-tab-${idx}">R${idx + 1}: ${r.title}</button>`
    )
    .join("");
  $("dm-room-tabs").querySelectorAll("button").forEach((b) => {
    b.addEventListener("click", () => {
      dmSelectedRoom = Number(b.dataset.dmRoom);
      renderDmStudio();
    });
  });

  $("btn-dm-add-room").disabled = dmCampaign.rooms.length >= 5;
  $("btn-dm-del-room").disabled = dmCampaign.rooms.length <= 3;

  $("inp-dm-room-title").value = room.title;
  $("sel-dm-backdrop").value = room.backdrop;
  $("sel-dm-weather").value = room.weather;
  $("sel-dm-hazard").value = room.startingHazard;
  $("inp-dm-enemy-name").value = room.enemyName;
  $("inp-dm-enemy-hp").value = String(room.enemyHp);
  $("sel-dm-enemy-weapon").value = room.enemyWeapon;
  $("sel-dm-move-preset").value = room.enemyMoveRecipe?.id ?? STARTER_RECIPES[0].id;
  $("chk-dm-phase2").checked = !!room.phase2Enabled;
  $("inp-dm-enc-title").value = room.campfire.title;
  $("inp-dm-enc-story").value = room.campfire.story;
  $("sel-dm-enc-stat").value = room.campfire.stat;
  $("inp-dm-enc-dc").value = String(room.campfire.dc);

  $("dm-tint-swatches").querySelectorAll(".tint-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tint.toLowerCase() === room.enemyTint.toLowerCase());
  });
  dmPreviewStage.syncRoom(room, heroProfile);
}

function initDmStudio() {
  $("sel-dm-weather").innerHTML =
    `<option value="none">None</option>` +
    ROLES.weather.map((w) => `<option value="${w}">${w.replace("weather/", "")}</option>`).join("");
  $("sel-dm-enemy-weapon").innerHTML = WEAPONS.map((w) => `<option value="${w}">${w === "none" ? "Barehanded" : w}</option>`).join("");
  $("sel-dm-move-preset").innerHTML = STARTER_RECIPES.map((r) => `<option value="${r.id}">${r.name}</option>`).join("");

  $("dm-tint-swatches").innerHTML = ARMOR_TINTS.map(
    (hexCol) => `<button class="tint-btn" data-tint="${hexCol}" style="background:${hexCol}" aria-label="Select enemy armor tint ${hexCol}"></button>`
  ).join("");
  $("dm-tint-swatches").querySelectorAll(".tint-btn").forEach((b) => {
    b.addEventListener("click", () => {
      dmCampaign.rooms[dmSelectedRoom].enemyTint = b.dataset.tint;
      renderDmStudio();
    });
  });

  $("inp-dm-title").addEventListener("input", (e) => {
    dmCampaign.title = e.target.value || "Custom Dungeon";
  });
  $("inp-dm-author").addEventListener("input", (e) => {
    dmCampaign.author = e.target.value || "Dungeon Master";
  });

  $("btn-dm-add-room").addEventListener("click", () => {
    if (dmCampaign.rooms.length >= 5) return;
    dmCampaign.rooms.push(createDefaultDmRoom(dmCampaign.rooms.length));
    dmSelectedRoom = dmCampaign.rooms.length - 1;
    renderDmStudio();
  });
  $("btn-dm-del-room").addEventListener("click", () => {
    if (dmCampaign.rooms.length <= 3) return;
    dmCampaign.rooms.splice(dmSelectedRoom, 1);
    dmSelectedRoom = Math.max(0, Math.min(dmSelectedRoom, dmCampaign.rooms.length - 1));
    renderDmStudio();
  });

  const curRoom = () => dmCampaign.rooms[dmSelectedRoom];
  $("inp-dm-room-title").addEventListener("input", (e) => {
    curRoom().title = e.target.value || `Room ${dmSelectedRoom + 1}`;
    const tabBtn = $("dm-room-tabs").querySelector(`[data-dm-room="${dmSelectedRoom}"]`);
    if (tabBtn) tabBtn.textContent = `R${dmSelectedRoom + 1}: ${curRoom().title}`;
  });
  $("sel-dm-backdrop").addEventListener("change", (e) => { curRoom().backdrop = e.target.value; dmPreviewStage.syncRoom(curRoom(), heroProfile); });
  $("sel-dm-weather").addEventListener("change", (e) => { curRoom().weather = e.target.value; dmPreviewStage.syncRoom(curRoom(), heroProfile); });
  $("sel-dm-hazard").addEventListener("change", (e) => { curRoom().startingHazard = e.target.value; dmPreviewStage.syncRoom(curRoom(), heroProfile); });
  $("inp-dm-enemy-name").addEventListener("input", (e) => { curRoom().enemyName = e.target.value || "Guardian"; dmPreviewStage.syncRoom(curRoom(), heroProfile); });
  $("inp-dm-enemy-hp").addEventListener("change", (e) => {
    curRoom().enemyHp = Math.min(500, Math.max(80, Number(e.target.value) || 180));
    e.target.value = String(curRoom().enemyHp);
  });
  $("sel-dm-enemy-weapon").addEventListener("change", (e) => { curRoom().enemyWeapon = e.target.value; dmPreviewStage.syncRoom(curRoom(), heroProfile); });
  $("sel-dm-move-preset").addEventListener("change", (e) => {
    const found = STARTER_RECIPES.find((r) => r.id === e.target.value);
    if (found) {
      curRoom().enemyMoveRecipe = structuredClone(found);
      dmPreviewStage.syncRoom(curRoom(), heroProfile);
      dmPreviewStage.triggerGuardianPreview();
    }
  });
  $("btn-dm-import-forge").addEventListener("click", () => {
    curRoom().enemyMoveRecipe = structuredClone(currentRecipe);
    dmPreviewStage.syncRoom(curRoom(), heroProfile);
    dmPreviewStage.triggerGuardianPreview();
    showToast(`Assigned forged spell "${currentRecipe.name}" to Room ${dmSelectedRoom + 1}!`);
  });
  $("btn-dm-preview-attack")?.addEventListener("click", () => dmPreviewStage.triggerGuardianPreview());
  $("chk-dm-phase2").addEventListener("change", (e) => { curRoom().phase2Enabled = e.target.checked; dmPreviewStage.syncRoom(curRoom(), heroProfile); });
  $("inp-dm-enc-title").addEventListener("input", (e) => { curRoom().campfire.title = e.target.value || "Shrine"; });
  $("inp-dm-enc-story").addEventListener("input", (e) => { curRoom().campfire.story = e.target.value || ""; });
  $("sel-dm-enc-stat").addEventListener("change", (e) => { curRoom().campfire.stat = e.target.value; });
  $("inp-dm-enc-dc").addEventListener("change", (e) => {
    curRoom().campfire.dc = Math.min(20, Math.max(6, Number(e.target.value) || 12));
    e.target.value = String(curRoom().campfire.dc);
  });

  $("btn-dm-playtest").addEventListener("click", () => startDmCampaign(dmCampaign));
  $("btn-dm-share").addEventListener("click", async () => {
    dmCampaign = normalizeDmCampaign(dmCampaign);
    trackChronicle("dm_campaign", { title: dmCampaign.title });
    const token = encodeCampaignToken(dmCampaign);
    const url = `${window.location.origin}${window.location.pathname}#campaign=${token}`;
    window.history.replaceState(null, "", `#campaign=${token}`);
    try {
      await navigator.clipboard?.writeText(url);
      showToast("Copied shareable #campaign URL to clipboard!");
    } catch {
      showToast("Updated URL hash with #campaign adventure!");
    }
  });

  renderDmStudio();
}

// ==================== MODE ROUTING, TRANSITIONS, PWA & MAIN LOOP ====================
function switchModeImmediate(mode) {
  if (!["title", "studio", "arena", "character", "codex", "dm"].includes(mode)) return;
  activeMode = mode;
  document.body.dataset.mode = mode;
  $("reward-modal")?.classList.add("hidden");
  $("dnd-encounter-modal")?.classList.add("hidden");
  $("booster-modal")?.classList.add("hidden");
  document.querySelectorAll(".tab-btn, .mob-tab-btn").forEach((b) => {
    const on = b.dataset.mode === mode;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", on ? "true" : "false");
  });
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
  $(`view-${mode}`).classList.add("active");

  if (mode === "arena" && !encounter) {
    startEncounter(null);
  } else if (mode === "arena") {
    renderArenaMoveCards();
    renderMetamagicHand();
  }
  syncLevelMusic();
}

function navigateTo(mode, afterSwap = null) {
  if (mode === activeMode && !afterSwap) return;
  if (settings.reducedMotion || !bootFinished) {
    switchModeImmediate(mode);
    afterSwap?.();
    return;
  }

  audio.playFoley("transition_whoosh");
  transitionCanvas.classList.remove("hidden");
  transitionCtrl.play(
    settings.transitionStyle,
    () => {
      switchModeImmediate(mode);
      afterSwap?.();
    },
    {
      speed: 2.8,
      reducedMotion: settings.reducedMotion,
      onFinish: () => transitionCanvas.classList.add("hidden"),
    }
  );
}

function finishBootScreen() {
  if (bootFinished) return;
  bootFinished = true;
  const bootEl = $("boot-screen");
  if (!bootEl) return;
  bootEl.classList.add("fade-out");
  setTimeout(() => bootEl.classList.add("hidden"), 260);
}

function runBootSequence() {
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash || "";
  const deepLink = params.has("mode") || params.has("skipTitle") || hash.startsWith("#grimoire=") || hash.startsWith("#move=") || hash.startsWith("#campaign=");
  if (deepLink || settings.reducedMotion) {
    $("boot-screen")?.classList.add("hidden");
    bootFinished = true;
    return;
  }

  const fill = $("boot-bar-fill");
  const start = performance.now();
  const duration = 680;

  const tickBoot = (now) => {
    if (bootFinished) return;
    const u = Math.min(1, (now - start) / duration);
    if (fill) fill.style.width = `${Math.round(u * 100)}%`;
    if (u >= 1) {
      finishBootScreen();
    } else {
      requestAnimationFrame(tickBoot);
    }
  };
  requestAnimationFrame(tickBoot);

  $("btn-skip-boot")?.addEventListener("click", finishBootScreen);
  $("boot-screen")?.addEventListener("click", finishBootScreen);
  window.addEventListener("keydown", finishBootScreen, { once: true });
}

function checkUrlParamsAndHash() {
  const modeParam = new URLSearchParams(window.location.search).get("mode");
  if (modeParam && ["title", "studio", "arena", "character", "codex", "dm"].includes(modeParam)) {
    switchModeImmediate(modeParam);
  }
  const hash = window.location.hash || "";
  if (hash.startsWith("#campaign=")) {
    try {
      const decoded = decodeCampaignToken(hash.slice(10));
      startDmCampaign(decoded, { transition: false });
      showToast(`Loaded shared DM Campaign: ${decoded.title}`);
    } catch {
      // Ignore malformed hash
    }
  } else if (hash.startsWith("#grimoire=")) {
    try {
      const decoded = decodeBuildToken(hash.slice(10));
      grimoire = decoded.moves.slice(0, 4);
      while (grimoire.length < 4) grimoire.push(structuredClone(STARTER_RECIPES[grimoire.length]));
      currentRecipe = structuredClone(grimoire[0]);
      syncStudioControlsFromRecipe();
      rebuildStudioModule();
      switchModeImmediate("studio");
      showToast(`Loaded shared Grimoire (${decoded.heroName})`);
    } catch {
      // Ignore malformed hash
    }
  } else if (hash.startsWith("#move=")) {
    try {
      currentRecipe = decodeMoveToken(hash.slice(6));
      syncStudioControlsFromRecipe();
      rebuildStudioModule();
      switchModeImmediate("studio");
      showToast(`Loaded shared Move: ${currentRecipe.name}`);
    } catch {
      // Ignore malformed hash
    }
  }
}

function setReducedMotion(enabled) {
  settings.reducedMotion = !!enabled;
  studioStage.reducedMotion = !!enabled;
  arenaStage.reducedMotion = !!enabled;
  const btn = $("btn-motion-toggle");
  if (btn) {
    btn.textContent = enabled ? "Motion: REDUCED" : "Motion: ON";
    btn.setAttribute("aria-pressed", enabled ? "true" : "false");
  }
}

function setupMobileAndPwa() {
  const unlockOnce = () => {
    audio.unlock();
    const ctx = audio.getContext() ?? audio.ensureContext();
    if (ctx) {
      music.unlock(ctx);
      syncLevelMusic();
    }
  };
  window.addEventListener("touchstart", unlockOnce, { once: true, passive: true });
  window.addEventListener("pointerdown", unlockOnce, { once: true, passive: true });
  window.addEventListener("keydown", unlockOnce, { once: true, passive: true });

  const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  if (mq?.matches) setReducedMotion(true);

  $("btn-motion-toggle")?.addEventListener("click", () => {
    setReducedMotion(!studioStage.reducedMotion);
    persistState();
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }

  let deferredPrompt = null;
  const installBtn = $("btn-install-pwa");
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    installBtn?.classList.remove("hidden");
  });
  installBtn?.addEventListener("click", async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice.catch(() => {});
    deferredPrompt = null;
    installBtn.classList.add("hidden");
  });

  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isStandalone = window.navigator.standalone === true || window.matchMedia?.("(display-mode: standalone)")?.matches;
  const dismissed = localStorage.getItem("chromaforge_ios_tip_dismissed") === "1";
  if (isIos && !isStandalone && !dismissed) {
    $("ios-install-banner")?.classList.remove("hidden");
  }
  $("btn-dismiss-ios")?.addEventListener("click", () => {
    $("ios-install-banner")?.classList.add("hidden");
    try {
      localStorage.setItem("chromaforge_ios_tip_dismissed", "1");
    } catch {
      // Ignore storage quota errors
    }
  });
}

document.querySelectorAll(".tab-btn, .mob-tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => navigateTo(btn.dataset.mode));
});

$("btn-music-toggle")?.addEventListener("click", () => {
  settings.musicMuted = !settings.musicMuted;
  if (!settings.musicMuted) {
    audio.unlock();
    const ctx = audio.getContext() ?? audio.ensureContext();
    if (ctx) music.unlock(ctx);
  }
  applySettingsToRuntime();
  persistState();
});

$("btn-audio-toggle").addEventListener("click", () => {
  settings.muted = !settings.muted;
  if (!settings.muted) audio.unlock();
  applySettingsToRuntime();
  persistState();
});

$("btn-share-build").addEventListener("click", async () => {
  const token = encodeBuildToken(grimoire, heroProfile.name || "ChromaMancer", {
    classId: heroProfile.classId,
    tint: heroProfile.tint,
    cosmetics: heroProfile.cosmetics,
    relics: heroProfile.relics,
  });
  const url = `${window.location.origin}${window.location.pathname}#grimoire=${token}`;
  window.history.replaceState(null, "", `#grimoire=${token}`);
  try {
    await navigator.clipboard?.writeText(url);
    showToast("Copied shareable #grimoire URL to clipboard!");
  } catch {
    showToast("Updated URL hash with #grimoire build!");
  }
});

// Boot
populateStudioDropdowns();
bindStudioEvents();
bindArenaEvents();
initCodex();
initDmStudio();
initCharacterAndTitle();
initSettingsModal();
syncStudioControlsFromRecipe();
rebuildStudioModule();
setupMobileAndPwa();
applySettingsToRuntime();
document.body.dataset.mode = activeMode;
checkUrlParamsAndHash();
syncLevelMusic();
runBootSequence();

// Expose read-only inspection metrics for automated E2E verification
window.__CHROMAFORGE__ = {
  getMode: () => activeMode,
  getStudioStage: () => studioStage,
  getArenaStage: () => arenaStage,
  getEncounter: () => encounter,
  getCurrentRecipe: () => currentRecipe,
  getGrimoire: () => grimoire,
  getDmCampaign: () => dmCampaign,
  getDmPreviewStage: () => dmPreviewStage,
  getGauntlet: () => gauntlet,
  getChronicles: () => chronicles,
  getHeroProfile: () => heroProfile,
  getSettings: () => settings,
  getLastRoll: () => encounter?.lastRoll ?? null,
  getMusicTrack: () => music.getCurrentTrack(),
  isReducedMotion: () => studioStage.reducedMotion,
  skipBoot: finishBootScreen,
};

let lastTime = performance.now();
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    music.pause();
  } else {
    lastTime = performance.now();
    music.resume();
  }
});

function frameLoop(now) {
  if (document.hidden) {
    lastTime = now;
    requestAnimationFrame(frameLoop);
    return;
  }
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  if (transitionCtrl.active) {
    transitionCtrl.step(dt);
    const trRgba = transitionCtrl.render();
    if (trRgba) {
      transitionImg.data.set(trRgba);
      transitionCtx.putImageData(transitionImg, 0, 0);
    }
  }

  if (activeMode === "title") {
    titleStage.step(dt);
    const rgba = titleStage.render();
    titleImg.data.set(rgba);
    titleCtx.putImageData(titleImg, 0, 0);
  } else if (activeMode === "character") {
    charPreviewStage.step(dt);
    const rgba = charPreviewStage.render();
    charImg.data.set(rgba);
    charCtx.putImageData(charImg, 0, 0);
  } else if (activeMode === "studio") {
    studioStage.step(dt);
    const rgba = studioStage.render();
    studioImg.data.set(rgba);
    studioCtx.putImageData(studioImg, 0, 0);

    const t = studioStage.act?.t ?? 0;
    $("studio-time-readout").textContent = `t = ${t.toFixed(2)}s`;
    $("studio-frozen-pill").classList.toggle("hidden", !studioStage.act?.frozen);
    $("rng-timeline").value = t.toFixed(2);
    $("telemetry-badge").textContent = `${studioStage.lastRenderMs.toFixed(1)} ms/f`;
  } else if (activeMode === "arena" && encounter) {
    encounter.step(dt);
    const rgba = encounter.render();
    arenaImg.data.set(rgba);
    arenaCtx.putImageData(arenaImg, 0, 0);
    cardPreviews.stepAndRender(dt, { reducedMotion: arenaStage.reducedMotion });
    if (!$("booster-modal")?.classList.contains("hidden")) {
      boosterPreviews.stepAndRender(dt, { reducedMotion: arenaStage.reducedMotion });
    }
    updateArenaHUD();
    $("telemetry-badge").textContent = `${arenaStage.lastRenderMs.toFixed(1)} ms/f`;
  } else if (activeMode === "codex" && codexInst) {
    codexInst.update(dt);
    if (codexInst.done()) loadCodexPreview();
    clearFrame(codexFrame);
    if (codexIsAct) codexInst.draw(codexFrame);
    else codexInst.draw(codexFrame);
    composite(codexFrame, codexRgba, codexBg);
    codexImg.data.set(codexRgba);
    codexCtx.putImageData(codexImg, 0, 0);
  } else if (activeMode === "dm" && dmCtx && dmImg) {
    dmPreviewStage.step(dt);
    const rgba = dmPreviewStage.render();
    dmImg.data.set(rgba);
    dmCtx.putImageData(dmImg, 0, 0);
  }

  requestAnimationFrame(frameLoop);
}
requestAnimationFrame(frameLoop);
