// Curated & full registry over all 244 pixelfx effects, organized by ChromaForge Studio Roles.

import { effects } from "../../vendor/pixelfx/src/fx/index.js";
import { categories } from "../../vendor/pixelfx/src/fx/categories.js";
import { PAL } from "../../vendor/pixelfx/src/core/color.js";

export { effects, categories, PAL };

export const PAL_NAMES = Object.keys(PAL);

export const ROLES = {
  charge: [
    "arcane/spell-charge",
    "arcane/magic-circle-cast",
    "arcane/rune-circle",
    "lightning/charge-up",
    "holy/blessing",
    "holy/halo",
    "shadow/hex-sigil",
    "fire/fire-ring",
    "fire/spirit-flame",
    "scifi/energy-core",
    "scifi/force-field",
    "nature/healing-bloom",
    "water/whirlpool",
    "ice/ice-crystal",
  ],
  delivery: [
    "fire/fireball",
    "fire/fire-breath",
    "fire/flamethrower",
    "ice/ice-lance",
    "ice/frost-breath",
    "projectiles/arrow",
    "projectiles/energy-disc",
    "projectiles/homing-missile",
    "projectiles/cannonball",
    "projectiles/laser-bolt",
    "projectiles/magic-missile",
    "projectiles/plasma-shot",
    "projectiles/rocket",
    "arcane/arcane-beam",
    "arcane/arcane-missiles",
    "arcane/arcane-orb",
    "lightning/ball-lightning",
    "lightning/chain-lightning",
    "lightning/spark-arc",
    "melee/sword-slash",
    "melee/heavy-cleave",
    "melee/scythe-reap",
    "melee/hammer-smash",
    "melee/dagger-flurry",
    "melee/claw-swipe",
    "melee/double-slash",
    "melee/spear-sweep",
    "melee/spin-slash",
    "melee/thrust",
    "melee/uppercut",
    "melee/whip-crack",
    "water/water-jet",
    "water/water-orb",
    "shadow/void-orb",
    "shadow/shadow-tendrils",
    "nature/vine-whip",
  ],
  impact: [
    "explosions/small-explosion",
    "explosions/big-explosion",
    "explosions/plasma-explosion",
    "explosions/implosion",
    "explosions/nuke",
    "explosions/cartoon-pow",
    "ice/frost-nova",
    "ice/ice-shatter",
    "ice/ice-spikes",
    "lightning/lightning-strike",
    "lightning/thunderclap",
    "lightning/zap-hit",
    "shadow/black-hole",
    "shadow/dark-explosion",
    "shadow/grasping-hands",
    "shadow/soul-drain",
    "holy/smite",
    "holy/sunburst",
    "holy/holy-pillar",
    "holy/feather-burst",
    "nature/earth-spike",
    "nature/acid-splash",
    "nature/quake",
    "nature/root-snare",
    "scifi/emp-blast",
    "impacts/crit-hit",
    "impacts/ground-slam",
    "impacts/heavy-landing",
    "impacts/blunt-hit",
    "impacts/hit-spark",
    "impacts/parry",
    "fire/flame-pillar",
    "fire/meteor",
    "water/geyser",
    "water/wave-crash",
    "arcane/mana-burst",
    "arcane/star-fall",
  ],
  status: [
    "status/burning",
    "status/frozen",
    "status/electrified",
    "status/poisoned",
    "status/cursed",
    "status/bleeding",
    "status/charmed",
    "status/confused",
    "status/haste",
    "status/petrified",
    "status/rage",
    "status/sleep",
    "status/slowed",
    "status/stunned",
  ],
  weather: [
    "weather/aurora",
    "weather/blizzard",
    "weather/cherry-blossoms",
    "weather/fireflies",
    "weather/rain",
    "weather/snow",
    "weather/storm",
    "weather/falling-leaves",
    "weather/fog",
    "weather/god-rays",
    "weather/shooting-stars",
  ],
  critter: [
    "critters/slime",
    "critters/flying-skull",
    "critters/wisp",
    "critters/eyeball",
    "critters/ghost",
    "critters/bat",
    "critters/frog",
    "critters/snake",
  ],
  transition: [
    "transitions/diamond-wipe",
    "transitions/crt-off",
    "transitions/burn-away",
    "transitions/glitch-wipe",
    "transitions/pixel-dissolve",
    "transitions/shatter-wipe",
    "transitions/slash-wipe",
    "transitions/iris",
    "transitions/star-iris",
  ],
};

export function getEffect(id) {
  return effects[id] ?? null;
}

export function listAllEffects() {
  return Object.entries(effects).map(([id, mod]) => {
    const [category, slug] = id.split("/");
    return {
      id,
      category,
      slug,
      name: mod.meta?.name ?? slug,
      desc: mod.meta?.desc ?? "",
      tags: mod.meta?.tags ?? [],
      duration: mod.meta?.duration ?? 1,
      loop: !!mod.meta?.loop,
      hasAct: !!mod.act,
      onBody: !!mod.act?.onBody,
      size: mod.meta?.size ?? [96, 96],
      origin: mod.meta?.origin ?? [48, 48],
      mod,
    };
  });
}

export function inferDeliveryKind(fxId) {
  if (!fxId) return "melee_local";
  if (fxId.startsWith("melee/")) return "melee_local";
  if (
    fxId.startsWith("projectiles/") ||
    fxId === "fire/fireball" ||
    fxId === "ice/ice-lance" ||
    fxId === "arcane/arcane-orb" ||
    fxId === "arcane/arcane-missiles" ||
    fxId === "lightning/ball-lightning" ||
    fxId === "water/water-orb" ||
    fxId === "shadow/void-orb"
  ) {
    return "projectile";
  }
  if (
    fxId.includes("beam") ||
    fxId.includes("breath") ||
    fxId.includes("flamethrower") ||
    fxId.includes("chain-lightning") ||
    fxId.includes("water-jet") ||
    fxId.includes("spark-arc")
  ) {
    return "beam";
  }
  return "melee_local";
}

export function inferElement(paletteKeyOrArr, fxId = "") {
  const s = `${typeof paletteKeyOrArr === "string" ? paletteKeyOrArr : ""} ${fxId}`.toLowerCase();
  if (s.includes("ice") || s.includes("frost") || s.includes("frozen") || s.includes("blizzard")) return "ice";
  if (s.includes("electric") || s.includes("volt") || s.includes("lightning") || s.includes("thunder") || s.includes("shock") || s.includes("cyber")) return "electric";
  if (s.includes("water") || s.includes("rain") || s.includes("wave") || s.includes("geyser") || s.includes("bubble")) return "water";
  if (s.includes("poison") || s.includes("acid") || s.includes("nature") || s.includes("leaf") || s.includes("toxic") || s.includes("vine")) return "poison";
  if (s.includes("fire") || s.includes("ember") || s.includes("lava") || s.includes("flame") || s.includes("meteor") || s.includes("burn")) return "fire";
  if (s.includes("holy") || s.includes("heal") || s.includes("gold") || s.includes("sun") || s.includes("smite")) return "holy";
  if (s.includes("shadow") || s.includes("void") || s.includes("dark") || s.includes("curse") || s.includes("blood") || s.includes("necro")) return "shadow";
  if (s.includes("arcane") || s.includes("neon") || s.includes("mana") || s.includes("star")) return "arcane";
  return "physical";
}

export function skinForElement(element) {
  switch (element) {
    case "fire": return "char";
    case "ice": return "ice";
    case "electric": return "shock";
    case "poison": return "poison";
    case "holy": return "holy";
    case "shadow": return "shadow";
    case "water": return "ice";
    default: return "red";
  }
}

export function statusForElement(element) {
  switch (element) {
    case "fire": return "status/burning";
    case "ice": return "status/frozen";
    case "electric": return "status/electrified";
    case "poison": return "status/poisoned";
    case "shadow": return "status/cursed";
    case "holy": return "status/haste";
    case "water": return "status/slowed";
    default: return "status/bleeding";
  }
}
