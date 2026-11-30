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
import { StudioStage, ArenaStage } from "./engine/stage.js";
import { exportMoveBundleZip, buildContactSheetPNG, renderMoveFrames } from "./studio/exporter.js";
import { generateOklchRamp } from "./studio/palette-lab.js";
import { encodeBuildToken, decodeBuildToken, decodeMoveToken } from "./share/grimoire-codec.js";
import { GauntletRun } from "./game/gauntlet.js";
import { CombatEncounter } from "./game/combat-loop.js";

const audio = new AudioBridge();
const studioStage = new StudioStage();
const arenaStage = new ArenaStage();

// Application State
let activeMode = "studio"; // "studio" | "arena" | "codex"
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
let encounter = null;
let ghostBuild = null;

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
const studioCanvas = $("studio-canvas");
const studioCtx = studioCanvas.getContext("2d");
const studioImg = studioCtx.createImageData(studioStage.w, studioStage.h);

const arenaCanvas = $("arena-canvas");
const arenaCtx = arenaCanvas.getContext("2d");
const arenaImg = arenaCtx.createImageData(arenaStage.w, arenaStage.h);

const codexCanvas = $("codex-canvas");
const codexCtx = codexCanvas.getContext("2d");
const codexImg = codexCtx.createImageData(CODEX_W, CODEX_H);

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

// ==================== ARENA / GAUNTLET ====================
function startEncounter(ghostDuel = null) {
  ghostBuild = ghostDuel;
  const floorData = gauntlet.currentFloor;
  $("reward-modal").classList.add("hidden");
  $("combat-log").innerHTML = "";

  encounter = new CombatEncounter({
    stage: arenaStage,
    heroMoves: grimoire,
    floorData,
    audioBridge: audio,
    ghostDuel,
    onLog: (msg) => {
      const logEl = $("combat-log");
      const row = document.createElement("div");
      row.textContent = msg;
      logEl.prepend(row);
    },
    onEnd: (result) => {
      if (result === "victory") {
        if (ghostBuild) {
          $("reward-title").textContent = `Ghost Duel Won vs ${ghostBuild.heroName}!`;
          $("reward-desc").textContent = "You defeated the shared build! Click below to return to the Gauntlet.";
          $("reward-choices").innerHTML = "";
          $("btn-next-floor").textContent = "Rematch / Continue →";
          $("btn-next-floor").classList.remove("hidden");
          $("reward-modal").classList.remove("hidden");
          return;
        }
        const rewards = gauntlet.rollRewards();
        $("reward-title").textContent = `Floor ${floorData.floor} Cleared!`;
        $("reward-desc").textContent = "Choose 1 Rune or Palette to unlock for your Move Forge:";
        $("btn-next-floor").textContent = gauntlet.floorIndex < gauntlet.totalFloors - 1 ? "Advance to Next Floor →" : "Complete Gauntlet! (New Run)";
        $("btn-next-floor").classList.add("hidden");
        const choicesEl = $("reward-choices");
        choicesEl.innerHTML = rewards
          .map(
            (rw, idx) =>
              `<button class="btn btn-ghost" data-reward-idx="${idx}"><strong>${rw.label}</strong><br><small>${rw.id}</small></button>`
          )
          .join("");
        choicesEl.querySelectorAll("button").forEach((b) => {
          b.addEventListener("click", () => {
            const picked = rewards[Number(b.dataset.rewardIdx)];
            gauntlet.claimReward(picked);
            choicesEl.innerHTML = `<div class="telemetry">Unlocked: ${picked.id}!</div>`;
            $("btn-next-floor").classList.remove("hidden");
          });
        });
        $("reward-modal").classList.remove("hidden");
      } else {
        $("reward-title").textContent = "Defeated in the Gauntlet";
        $("reward-desc").textContent = "Refine your moves' startup speed or elemental combos in the Forge, or try again!";
        $("reward-choices").innerHTML = "";
        $("btn-next-floor").textContent = "Retry Floor →";
        $("btn-next-floor").classList.remove("hidden");
        $("reward-modal").classList.remove("hidden");
      }
    },
  });

  renderGauntletHeader();
  renderArenaMoveCards();
}

function renderGauntletHeader() {
  const nodesEl = $("gauntlet-nodes");
  nodesEl.innerHTML = Array.from({ length: gauntlet.totalFloors }, (_, i) => {
    const cls = i < gauntlet.floorIndex ? "done" : i === gauntlet.floorIndex ? "active" : "";
    return `<span class="g-node ${cls}">F${i + 1}</span>`;
  }).join("");
  const f = gauntlet.currentFloor;
  $("arena-floor-title").textContent = ghostBuild ? `Ghost Duel: ${ghostBuild.heroName}` : `Floor ${f.floor}: ${f.title}`;
}

function renderArenaMoveCards() {
  const el = $("arena-move-cards");
  el.innerHTML = grimoire
    .map((m, i) => {
      const bal = analyzeMoveBalance(m);
      return `<button class="move-card" data-cast-slot="${i}" data-testid="cast-move-${i}">
        <strong>[${i + 1}] ${m.name}</strong>
        <small>${bal.baseDamage} DMG · ${bal.manaCost} MP · ${bal.startupFrames}f</small>
        <small style="color:var(--accent)">${m.element.toUpperCase()} · ${m.weapon}</small>
      </button>`;
    })
    .join("");

  el.querySelectorAll(".move-card").forEach((btn) => {
    btn.addEventListener("click", () => {
      const res = encounter?.castHeroMove(Number(btn.dataset.castSlot));
      if (res?.ok && !arenaStage.reducedMotion) navigator.vibrate?.(18);
    });
  });
}

function updateArenaHUD() {
  if (!encounter) return;
  const { hero, enemy } = encounter;
  $("hero-hp-bar").style.width = `${(hero.hp / hero.maxHp) * 100}%`;
  $("hero-hp-text").textContent = `${hero.hp} / ${hero.maxHp}`;
  $("hero-hp-track")?.setAttribute("aria-valuemax", String(hero.maxHp));
  $("hero-hp-track")?.setAttribute("aria-valuenow", String(hero.hp));

  $("hero-mp-bar").style.width = `${(hero.mana / hero.maxMana) * 100}%`;
  $("hero-mp-text").textContent = `${Math.floor(hero.mana)} / ${hero.maxMana} MP`;
  $("hero-mp-track")?.setAttribute("aria-valuemax", String(hero.maxMana));
  $("hero-mp-track")?.setAttribute("aria-valuenow", String(Math.floor(hero.mana)));

  $("hero-state-badge").textContent = hero.state.toUpperCase();
  $("hero-state-badge").className = `state-pill ${hero.state}`;

  $("enemy-hud-name").textContent = enemy.name;
  $("enemy-hp-bar").style.width = `${(enemy.hp / enemy.maxHp) * 100}%`;
  $("enemy-hp-text").textContent = `${enemy.hp} / ${enemy.maxHp}`;
  $("enemy-hp-track")?.setAttribute("aria-valuemax", String(enemy.maxHp));
  $("enemy-hp-track")?.setAttribute("aria-valuenow", String(enemy.hp));
  $("enemy-state-badge").textContent = enemy.state.toUpperCase();
  $("enemy-state-badge").className = `state-pill ${enemy.state}`;
  $("enemy-status-tag").textContent = `Status: ${enemy.statusId ? enemy.statusId.replace("status/", "").toUpperCase() : "Normal"}`;

  const ts = $("arena-timeline-status");
  if (enemy.state === "windup") {
    ts.textContent = "ENEMY WINDING UP — STRIKE NOW TO INTERRUPT!";
    ts.style.color = "var(--accent-2)";
  } else if (encounter.outcome) {
    ts.textContent = encounter.outcome === "victory" ? "VICTORY!" : "DEFEATED";
    ts.style.color = "var(--accent)";
  } else {
    ts.textContent = "Watch Enemy Wind-Up for Counter-Interrupts";
    ts.style.color = "var(--warn)";
  }

  document.querySelectorAll("#arena-move-cards .move-card").forEach((btn, i) => {
    const bal = analyzeMoveBalance(grimoire[i]);
    btn.disabled = !encounter.canHeroAct() || hero.mana < bal.manaCost;
  });
  $("btn-hero-guard").disabled = !encounter.canHeroAct();
}

function bindArenaEvents() {
  $("btn-hero-guard").addEventListener("click", () => encounter?.triggerHeroGuard());
  $("btn-restart-run").addEventListener("click", () => {
    gauntlet = new GauntletRun(Math.floor(Math.random() * 9000) + 100);
    startEncounter(null);
  });
  $("btn-next-floor").addEventListener("click", () => {
    if (ghostBuild) {
      startEncounter(null);
      return;
    }
    if (encounter?.outcome === "victory") {
      if (!gauntlet.advanceFloor()) {
        gauntlet = new GauntletRun(gauntlet.seed + 1);
      }
    }
    startEncounter(null);
  });

  window.addEventListener("keydown", (e) => {
    if (activeMode !== "arena") return;
    if (["1", "2", "3", "4"].includes(e.key)) {
      encounter?.castHeroMove(Number(e.key) - 1);
    } else if (e.code === "Space") {
      e.preventDefault();
      encounter?.triggerHeroGuard();
    }
  });
}

// ==================== CODEX (ALL 244 EFFECTS) ====================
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
            <small>${item.id} · ${item.loop ? "LOOP" : `${item.duration}s`}${item.hasAct ? " · 3D ACT" : ""}</small>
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
    ["Duration", codexSelected.loop ? `${codexSelected.duration}s (Loop)` : `${codexSelected.duration}s`],
    ["Has 3D Act", codexSelected.hasAct ? (codexSelected.onBody ? "Yes (onBody)" : "Yes") : "No"],
    ["Native Size", `${codexSelected.size[0]}x${codexSelected.size[1]}`],
  ]
    .map(([k, v]) => `<div class="stat-item"><span>${k}</span><strong>${v}</strong></div>`)
    .join("");
}

// ==================== MODE ROUTING, PWA, ACCESSIBILITY & MAIN LOOP ====================
function switchMode(mode) {
  if (!["studio", "arena", "codex"].includes(mode)) return;
  activeMode = mode;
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
  }
}

function checkUrlParamsAndHash() {
  const modeParam = new URLSearchParams(window.location.search).get("mode");
  if (modeParam && ["studio", "arena", "codex"].includes(modeParam)) {
    switchMode(modeParam);
  }
  const hash = window.location.hash || "";
  if (hash.startsWith("#grimoire=")) {
    try {
      const decoded = decodeBuildToken(hash.slice(10));
      grimoire = decoded.moves.slice(0, 4);
      while (grimoire.length < 4) grimoire.push(structuredClone(STARTER_RECIPES[grimoire.length]));
      currentRecipe = structuredClone(grimoire[0]);
      syncStudioControlsFromRecipe();
      rebuildStudioModule();
      showToast(`Loaded shared Grimoire (${decoded.heroName})`);
    } catch {
      // Ignore malformed hash
    }
  } else if (hash.startsWith("#move=")) {
    try {
      currentRecipe = decodeMoveToken(hash.slice(6));
      syncStudioControlsFromRecipe();
      rebuildStudioModule();
      showToast(`Loaded shared Move: ${currentRecipe.name}`);
    } catch {
      // Ignore malformed hash
    }
  }
}

function setReducedMotion(enabled) {
  studioStage.reducedMotion = !!enabled;
  arenaStage.reducedMotion = !!enabled;
  const btn = $("btn-motion-toggle");
  if (btn) {
    btn.textContent = enabled ? "Motion: REDUCED" : "Motion: ON";
    btn.setAttribute("aria-pressed", enabled ? "true" : "false");
  }
}

function setupMobileAndPwa() {
  // iOS Safari WebAudio unlock on first touch/pointer/key gesture
  const unlockOnce = () => audio.unlock();
  window.addEventListener("touchstart", unlockOnce, { once: true, passive: true });
  window.addEventListener("pointerdown", unlockOnce, { once: true, passive: true });
  window.addEventListener("keydown", unlockOnce, { once: true, passive: true });

  // Respect OS reduced-motion preference initially
  const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  if (mq?.matches) setReducedMotion(true);

  $("btn-motion-toggle")?.addEventListener("click", () => {
    setReducedMotion(!studioStage.reducedMotion);
  });

  // Register offline Service Worker
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }

  // Chromium/Android install prompt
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

  // iOS Safari Add-to-Home-Screen hint (non-standalone iOS devices)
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
  btn.addEventListener("click", () => switchMode(btn.dataset.mode));
});

$("btn-audio-toggle").addEventListener("click", () => {
  audio.muted = !audio.muted;
  if (!audio.muted) audio.unlock();
  const btn = $("btn-audio-toggle");
  btn.textContent = audio.muted ? "SFX: OFF" : "SFX: ON";
  btn.setAttribute("aria-pressed", audio.muted ? "true" : "false");
});

$("btn-share-build").addEventListener("click", async () => {
  const token = encodeBuildToken(grimoire, "ChromaMancer");
  const url = `${window.location.origin}${window.location.pathname}#grimoire=${token}`;
  window.history.replaceState(null, "", `#grimoire=${token}`);
  try {
    await navigator.clipboard?.writeText(url);
    showToast("Copied shareable #grimoire URL to clipboard!");
  } catch {
    showToast("Updated URL hash with #grimoire build!");
  }
});

$("btn-ghost-duel").addEventListener("click", () => {
  const ghostMoves = [STARTER_RECIPES[4], STARTER_RECIPES[1], STARTER_RECIPES[5], STARTER_RECIPES[2]];
  switchMode("arena");
  startEncounter({ heroName: "Shadow Weaver (Ghost)", moves: ghostMoves });
  showToast("Started Ghost Duel!");
});

// Boot
populateStudioDropdowns();
bindStudioEvents();
bindArenaEvents();
initCodex();
syncStudioControlsFromRecipe();
rebuildStudioModule();
setupMobileAndPwa();
checkUrlParamsAndHash();

// Expose read-only inspection metrics for automated E2E verification
window.__CHROMAFORGE__ = {
  getMode: () => activeMode,
  getStudioStage: () => studioStage,
  getArenaStage: () => arenaStage,
  getEncounter: () => encounter,
  getCurrentRecipe: () => currentRecipe,
  getGrimoire: () => grimoire,
  isReducedMotion: () => studioStage.reducedMotion,
};

let lastTime = performance.now();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) lastTime = performance.now();
});

function frameLoop(now) {
  if (document.hidden) {
    lastTime = now;
    requestAnimationFrame(frameLoop);
    return;
  }
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  if (activeMode === "studio") {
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
  }

  requestAnimationFrame(frameLoop);
}
requestAnimationFrame(frameLoop);
