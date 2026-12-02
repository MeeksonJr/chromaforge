// The Shimmering Gauntlet: rot.js-powered roguelike run progression, encounters, weather shrines & rune drops.

import * as ROT from "rot-js";
import { ROLES, PAL_NAMES } from "../engine/catalog.js";
import { normalizeRecipe } from "../engine/recipe.js";
import { RELIC_LIST } from "./relics.js";

export const GAUNTLET_FLOORS = [
  {
    floor: 1,
    nodeType: "combat",
    title: "Ashen Courtyard",
    backdrop: "ground",
    weather: "weather/fireflies",
    enemy: {
      name: "Ember Sentinel",
      maxHp: 170,
      tint: "#d95b2b",
      weapon: "sword",
      twoHanded: false,
      cosmetics: { headgear: "plume", backgear: "cape", aura: "flame" },
      critters: [{ id: "critters/wisp", x: 276, y: 146, flip: true }],
      moves: [
        normalizeRecipe({
          id: "enemy/ember-slash",
          name: "Ember Cleave",
          stance: "overhead_cleave",
          weapon: "sword",
          twoHanded: false,
          palette: "ember",
          dashDist: 32,
          windup: { fxId: "fire/fire-ring", duration: 0.55 },
          delivery: { fxId: "melee/sword-slash", duration: 0.4, trajectory: "melee_local", offsetY: 0 },
          impact: { fxId: "impacts/hit-spark", duration: 0.65 },
          hit: { stop: 0.12, shake: 0.22, amp: 2, push: 2.2, straw: 16, skin: "char" },
        }),
        normalizeRecipe({
          id: "enemy/cinder-bolt",
          name: "Cinder Bolt",
          stance: "spell_hurl",
          weapon: "none",
          palette: "fire",
          windup: { fxId: "arcane/spell-charge", duration: 0.48 },
          delivery: { fxId: "fire/fireball", duration: 0.46, trajectory: "projectile", offsetY: -22 },
          impact: { fxId: "explosions/small-explosion", duration: 0.8 },
          hit: { stop: 0.12, shake: 0.25, amp: 3, push: 2.6, straw: 18, skin: "char" },
        }),
      ],
    },
  },
  {
    floor: 2,
    nodeType: "combat",
    title: "Rime Bastion",
    backdrop: "sky",
    weather: "weather/blizzard",
    enemy: {
      name: "Glacial Weaver",
      maxHp: 210,
      tint: "#58b4ec",
      weapon: "scythe",
      twoHanded: true,
      cosmetics: { headgear: "frost_crown", backgear: "tattered_cloak", aura: "frost" },
      critters: [{ id: "critters/ghost", x: 288, y: 148, flip: true }],
      moves: [
        normalizeRecipe({
          id: "enemy/frost-lance",
          name: "Rime Lance",
          stance: "sky_call",
          weapon: "spear",
          palette: "ice",
          windup: { fxId: "ice/ice-crystal", duration: 0.46 },
          delivery: { fxId: "ice/ice-lance", duration: 0.4, trajectory: "projectile", offsetY: -22 },
          impact: { fxId: "ice/frost-nova", duration: 0.85 },
          hit: { stop: 0.14, shake: 0.22, amp: 2, push: 2.0, straw: 16, skin: "ice" },
        }),
        normalizeRecipe({
          id: "enemy/ice-reap",
          name: "Frostbite Reap",
          stance: "scythe_reap",
          weapon: "scythe",
          twoHanded: true,
          palette: "ice",
          dashDist: 38,
          windup: { fxId: "arcane/rune-circle", duration: 0.56 },
          delivery: { fxId: "melee/scythe-reap", duration: 0.42, trajectory: "melee_local", offsetY: 0 },
          impact: { fxId: "ice/ice-shatter", duration: 0.8 },
          hit: { stop: 0.15, shake: 0.26, amp: 3, push: -2.2, straw: 20, skin: "ice" },
        }),
      ],
    },
  },
  {
    floor: 3,
    nodeType: "elite",
    title: "Tempest Spire",
    backdrop: "dark",
    weather: "weather/storm",
    enemy: {
      name: "Volt Assassin",
      maxHp: 245,
      tint: "#ffd23c",
      weapon: "dagger",
      twoHanded: false,
      cosmetics: { headgear: "goggles", backgear: "chrono_wheel", aura: "volt" },
      critters: [
        { id: "critters/flying-skull", x: 274, y: 138, flip: true },
        { id: "critters/eyeball", x: 302, y: 160, flip: true },
      ],
      moves: [
        normalizeRecipe({
          id: "enemy/volt-flurry",
          name: "Arc Flurry",
          stance: "rapid_flurry",
          weapon: "dagger",
          palette: "volt",
          dashDist: 36,
          windup: { fxId: "lightning/charge-up", duration: 0.34 },
          delivery: { fxId: "melee/dagger-flurry", duration: 0.36, trajectory: "melee_local", offsetY: 0 },
          impact: { fxId: "lightning/zap-hit", duration: 0.7 },
          hit: { stop: 0.1, shake: 0.2, amp: 3, push: 1.8, straw: 16, skin: "shock" },
        }),
        normalizeRecipe({
          id: "enemy/sky-thunder",
          name: "Thunderclap Call",
          stance: "sky_call",
          weapon: "none",
          palette: "electric",
          windup: { fxId: "lightning/charge-up", duration: 0.62 },
          delivery: { fxId: "lightning/chain-lightning", duration: 0.44, trajectory: "beam", offsetY: -22 },
          impact: { fxId: "lightning/lightning-strike", duration: 0.9 },
          hit: { stop: 0.16, shake: 0.3, amp: 4, push: 2.8, straw: 24, skin: "shock" },
        }),
      ],
      phase2: {
        name: "Volt Assassin — Overcharged",
        tint: "#4ce8d8",
        weapon: "sword",
        twoHanded: false,
        cosmetics: { headgear: "chrono_visor", backgear: "chrono_wheel", aura: "volt" },
        weather: "weather/storm",
        transitionFx: "transitions/glitch-wipe",
        summonFx: "spawn/summon-rise",
        hazardId: "fire_ring",
        battleCry: "OVERCLOCKED! LIGHTNING PROTOCOL ENGAGED!",
        bonusMoves: [
          normalizeRecipe({
            id: "enemy/overclock-blitz",
            name: "Overclock Blitz",
            stance: "rapid_flurry",
            weapon: "sword",
            palette: "volt",
            dashDist: 44,
            windup: { fxId: "lightning/charge-up", duration: 0.3 },
            delivery: { fxId: "lightning/chain-lightning", duration: 0.36, trajectory: "beam", offsetY: -22 },
            impact: { fxId: "lightning/lightning-strike", duration: 0.85 },
            hit: { stop: 0.16, shake: 0.3, amp: 4, push: 3.0, straw: 24, skin: "shock" },
          }),
        ],
      },
    },
  },
  {
    floor: 4,
    nodeType: "elite",
    title: "Blighted Conservatory",
    backdrop: "ground",
    weather: "weather/cherry-blossoms",
    enemy: {
      name: "Venom Warden",
      maxHp: 275,
      tint: "#6cb82a",
      weapon: "hammer",
      twoHanded: true,
      cosmetics: { headgear: "stag_antlers", backgear: "spore_mantle", aura: "none" },
      critters: [{ id: "critters/slime", x: 286, y: 198, flip: true }],
      startingHazard: { id: "toxic_puddle", x: 268, owner: "enemy" },
      moves: [
        normalizeRecipe({
          id: "enemy/acid-slam",
          name: "Mire Quake",
          stance: "ground_slam",
          weapon: "hammer",
          twoHanded: true,
          palette: "poison",
          dashDist: 32,
          windup: { fxId: "nature/healing-bloom", duration: 0.6 },
          delivery: { fxId: "melee/hammer-smash", duration: 0.45, trajectory: "melee_local", offsetY: 0 },
          impact: { fxId: "nature/acid-splash", duration: 0.9 },
          hit: { stop: 0.18, shake: 0.32, amp: 4, push: 3.4, straw: 26, skin: "poison" },
        }),
      ],
      phase2: {
        name: "Venom Warden — Blight Lord",
        tint: "#a8e04a",
        weapon: "hammer",
        twoHanded: true,
        cosmetics: { headgear: "alchemist_mask", backgear: "spore_mantle", aura: "void" },
        weather: "weather/rain",
        transitionFx: "transitions/glitch-wipe",
        summonFx: "spawn/summon-rise",
        hazardId: "toxic_puddle",
        battleCry: "THE MIRE AWAKENS! SPORES CONSUME THE ARENA!",
        bonusMoves: [
          normalizeRecipe({
            id: "enemy/blight-eruption",
            name: "Blight Eruption",
            stance: "ground_slam",
            weapon: "hammer",
            twoHanded: true,
            palette: "poison",
            dashDist: 38,
            windup: { fxId: "nature/healing-bloom", duration: 0.45 },
            delivery: { fxId: "melee/hammer-smash", duration: 0.42, trajectory: "melee_local", offsetY: 0 },
            impact: { fxId: "nature/acid-splash", duration: 0.95 },
            hit: { stop: 0.18, shake: 0.34, amp: 4, push: 3.6, straw: 28, skin: "poison" },
          }),
        ],
      },
    },
  },
  {
    floor: 5,
    nodeType: "boss",
    title: "Crown of the Void",
    backdrop: "sky",
    weather: "weather/aurora",
    enemy: {
      name: "The Hollow Archon",
      maxHp: 350,
      tint: "#9a48ec",
      weapon: "greatsword",
      twoHanded: true,
      cosmetics: { headgear: "warlock_horns", backgear: "tattered_cloak", aura: "void" },
      critters: [
        { id: "critters/flying-skull", x: 268, y: 132, flip: true },
        { id: "critters/wisp", x: 306, y: 148, flip: true },
      ],
      moves: [
        normalizeRecipe({
          id: "enemy/void-beam",
          name: "Abyssal Ray",
          stance: "spell_hurl",
          weapon: "none",
          palette: "shadow",
          windup: { fxId: "shadow/hex-sigil", duration: 0.52 },
          delivery: { fxId: "arcane/arcane-beam", duration: 0.5, trajectory: "beam", offsetY: -22 },
          impact: { fxId: "shadow/dark-explosion", duration: 1.0 },
          hit: { stop: 0.16, shake: 0.32, amp: 4, push: 3.2, straw: 28, skin: "shadow" },
        }),
        normalizeRecipe({
          id: "enemy/eclipse-cleave",
          name: "Eclipse Judgment",
          stance: "overhead_cleave",
          weapon: "greatsword",
          twoHanded: true,
          palette: "arcane",
          dashDist: 44,
          windup: { fxId: "arcane/magic-circle-cast", duration: 0.66 },
          delivery: { fxId: "melee/heavy-cleave", duration: 0.45, trajectory: "melee_local", offsetY: 0 },
          impact: { fxId: "shadow/black-hole", duration: 1.1 },
          hit: { stop: 0.2, shake: 0.36, amp: 5, push: 3.8, straw: 32, skin: "shadow" },
        }),
      ],
      phase2: {
        name: "Hollow Archon — Eclipse Awakened",
        tint: "#f53cd1",
        weapon: "scythe",
        twoHanded: true,
        cosmetics: { headgear: "dragon_crest", backgear: "wings", aura: "void" },
        weather: "weather/storm",
        transitionFx: "transitions/glitch-wipe",
        summonFx: "spawn/summon-rise",
        summonCritters: [{ id: "critters/eyeball", x: 252, y: 128, flip: true }],
        hazardId: "fire_ring",
        battleCry: "ECLIPSE AWAKENED! WITNESS THE VOID!",
        bonusMoves: [
          normalizeRecipe({
            id: "enemy/eclipse-nova",
            name: "Eclipse Nova",
            stance: "scythe_reap",
            weapon: "scythe",
            twoHanded: true,
            palette: "void",
            dashDist: 42,
            windup: { fxId: "shadow/hex-sigil", duration: 0.44 },
            delivery: { fxId: "melee/scythe-reap", duration: 0.44, trajectory: "melee_local", offsetY: 0 },
            impact: { fxId: "shadow/eclipse", duration: 1.05 },
            hit: { stop: 0.2, shake: 0.36, amp: 5, push: -2.8, straw: 32, skin: "shadow" },
          }),
        ],
      },
    },
  },
];

export function getDailySeed(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return {
    seed: Number(`${y}${m}${d}`),
    label: `${y}-${m}-${d}`,
  };
}

const DAILY_WEATHERS = [
  "weather/fireflies",
  "weather/blizzard",
  "weather/storm",
  "weather/rain",
  "weather/aurora",
  "weather/cherry-blossoms",
];
const DAILY_BACKDROPS = ["ground", "sky", "dark"];
const DAILY_PREFIXES = ["Astral", "Ashen", "Crystalline", "Voltaic", "Blighted", "Eclipse"];
const DAILY_HAZARDS = ["toxic_puddle", "fire_ring", "ice_spikes"];

export function buildDailyFloors(date = new Date()) {
  const { seed, label } = getDailySeed(date);
  ROT.RNG.setSeed(seed);

  const floors = GAUNTLET_FLOORS.map((fl, idx) => {
    const weather = DAILY_WEATHERS[Math.floor(ROT.RNG.getUniform() * DAILY_WEATHERS.length)];
    const backdrop = DAILY_BACKDROPS[Math.floor(ROT.RNG.getUniform() * DAILY_BACKDROPS.length)];
    const prefix = DAILY_PREFIXES[Math.floor(ROT.RNG.getUniform() * DAILY_PREFIXES.length)];
    const hpDelta = Math.round(ROT.RNG.getUniform() * 35) - 10;
    const baseHp = fl.enemy.maxHp + hpDelta;
    const clonedMoves = fl.enemy.moves.map((m) => normalizeRecipe(structuredClone(m)));

    const clonedEnemy = {
      ...structuredClone(fl.enemy),
      name: `${prefix} ${fl.enemy.name}`,
      maxHp: Math.max(120, baseHp),
      moves: clonedMoves,
    };
    if (idx === 1 || idx === 3) {
      const hId = DAILY_HAZARDS[Math.floor(ROT.RNG.getUniform() * DAILY_HAZARDS.length)];
      clonedEnemy.startingHazard = { id: hId, x: 268, owner: "enemy" };
    }
    if (fl.enemy.phase2) {
      clonedEnemy.phase2 = {
        ...structuredClone(fl.enemy.phase2),
        bonusMoves: fl.enemy.phase2.bonusMoves.map((m) => normalizeRecipe(structuredClone(m))),
      };
    }

    return {
      ...fl,
      title: `${fl.title} (Daily ${label})`,
      backdrop,
      weather,
      enemy: clonedEnemy,
    };
  });

  return { seed, label, floors };
}

export class GauntletRun {
  constructor(seed = 101, opts = {}) {
    this.seed = seed;
    ROT.RNG.setSeed(seed);
    this.floors = Array.isArray(opts.floors) && opts.floors.length ? opts.floors : GAUNTLET_FLOORS;
    this.campaignTitle = opts.campaignTitle ?? null;
    this.isDaily = !!opts.isDaily;
    this.dailyLabel = opts.dailyLabel ?? null;
    this.customCampfires = opts.customCampfires ?? null;
    this.floorIndex = 0;
    this.unlockedRunes = new Set([
      "arcane/spell-charge",
      "fire/fireball",
      "explosions/small-explosion",
      "ice/ice-crystal",
      "melee/scythe-reap",
      "ice/frost-nova",
      "lightning/charge-up",
      "melee/heavy-cleave",
      "lightning/lightning-strike",
      "shadow/hex-sigil",
      "melee/dagger-flurry",
      "nature/acid-splash",
      "arcane/magic-circle-cast",
      "projectiles/arrow",
      "arcane/mana-burst",
      "fire/fire-ring",
      "melee/hammer-smash",
      "explosions/big-explosion",
    ]);
    this.unlockedPalettes = new Set(["fire", "ice", "cyber", "poison", "arcane", "lava"]);
    this.completed = false;
  }

  get currentFloor() {
    return this.floors[Math.min(this.floorIndex, this.floors.length - 1)];
  }

  get totalFloors() {
    return this.floors.length;
  }

  /**
   * Generates 4 weighted rune, relic & palette reward choices using ROT.RNG.
   */
  rollRewards(unlockedRelics = []) {
    const lockedCharges = ROLES.charge.filter((id) => !this.unlockedRunes.has(id));
    const lockedDeliveries = ROLES.delivery.filter((id) => !this.unlockedRunes.has(id));
    const lockedImpacts = ROLES.impact.filter((id) => !this.unlockedRunes.has(id));
    const lockedPals = PAL_NAMES.filter((p) => !this.unlockedPalettes.has(p));
    const ownedRelicSet = new Set(unlockedRelics ?? []);
    const lockedRelics = RELIC_LIST.filter((r) => !ownedRelicSet.has(r.id));

    const pickOne = (arr, fallback) => {
      if (!arr.length) return fallback[Math.floor(ROT.RNG.getUniform() * fallback.length)];
      return arr[Math.floor(ROT.RNG.getUniform() * arr.length)];
    };

    const fourthChoice = lockedRelics.length
      ? (() => {
          const rel = pickOne(lockedRelics, RELIC_LIST);
          return { kind: "relic", id: rel.id, slot: rel.slot, label: `Mythic Relic · ${rel.name}`, desc: rel.desc };
        })()
      : { kind: "palette", id: pickOne(lockedPals, PAL_NAMES), label: "Alchemical Palette" };

    return [
      { kind: "rune", role: "charge", id: pickOne(lockedCharges, ROLES.charge), label: "Charge Rune" },
      { kind: "rune", role: "delivery", id: pickOne(lockedDeliveries, ROLES.delivery), label: "Delivery Rune" },
      { kind: "rune", role: "impact", id: pickOne(lockedImpacts, ROLES.impact), label: "Impact Rune" },
      fourthChoice,
    ];
  }

  claimReward(reward) {
    if (!reward) return;
    if (reward.kind === "rune") this.unlockedRunes.add(reward.id);
    if (reward.kind === "palette") this.unlockedPalettes.add(reward.id);
  }

  advanceFloor() {
    if (this.floorIndex < this.floors.length - 1) {
      this.floorIndex++;
      return true;
    }
    this.completed = true;
    return false;
  }
}
