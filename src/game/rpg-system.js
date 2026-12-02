// D&D RPG Core: 10 Playable Classes, 6 Attributes (STR/DEX/INT/WIS/CON/CHA),
// 3-Slot Relics, Class Overdrive Ultimates, d20 Dice Engine, and Campfire Skill-Check Encounters.

import { normalizeRecipe } from "../engine/recipe.js";
import { DEFAULT_CLASS_COSMETICS, normalizeCosmetics } from "../engine/cosmetics.js";
import { CLASS_DEFAULT_FAMILIAR } from "./party-hazards.js";
import {
  STARTER_RELICS,
  STARTER_UNLOCKED_RELICS,
  normalizeHeroRelics,
  normalizeUnlockedRelics,
  computeRelicBonuses,
} from "./relics.js";

export const STAT_KEYS = ["str", "dex", "int", "wis", "con", "cha"];

export const STAT_LABELS = {
  str: "STR (Melee & Push)",
  dex: "DEX (Startup & Crit)",
  int: "INT (Spell & Combo)",
  wis: "WIS (Mana & Ward)",
  con: "CON (Max HP & Poise)",
  cha: "CHA (Luck & Bargain)",
};

export const ARMOR_TINTS = [
  "#4ce8d8",
  "#58b4ec",
  "#ffd23c",
  "#b266ff",
  "#ffe27a",
  "#f53cd1",
  "#ff5a50",
  "#7ee88a",
  "#ff9b4a",
  "#7ce8ff",
];

export const HERO_CLASSES = {
  spellblade: {
    id: "spellblade",
    name: "Spellblade",
    tint: "#4ce8d8",
    weapon: "sword",
    twoHanded: false,
    cosmetics: DEFAULT_CLASS_COSMETICS.spellblade,
    stats: { str: 12, dex: 12, int: 13, wis: 10, con: 12, cha: 10 },
    passive: "Arcane Edge: +15% elemental combo damage.",
    ultimateName: "Prismatic Blade Storm",
    ultimateDesc: "Starfall arcane barrage restoring +25 MP & inflicts Electrified.",
  },
  frost_reaper: {
    id: "frost_reaper",
    name: "Frost Reaper",
    tint: "#58b4ec",
    weapon: "scythe",
    twoHanded: true,
    cosmetics: DEFAULT_CLASS_COSMETICS.frost_reaper,
    stats: { str: 11, dex: 14, int: 13, wis: 10, con: 11, cha: 10 },
    passive: "Rime Harvest: Crits chill enemies with Frozen.",
    ultimateName: "Absolute Zero Reap",
    ultimateDesc: "Sweeping frost cleave inflicting Frozen & a 1.4s deep freeze stun.",
  },
  volt_artificer: {
    id: "volt_artificer",
    name: "Volt Artificer",
    tint: "#ffd23c",
    weapon: "pistol",
    twoHanded: false,
    cosmetics: DEFAULT_CLASS_COSMETICS.volt_artificer,
    stats: { str: 9, dex: 15, int: 14, wis: 11, con: 10, cha: 10 },
    passive: "Overclock: -15% startup frames on all moves.",
    ultimateName: "Orbital Rail Cannon",
    ultimateDesc: "Overcharged lightning volley restoring +35 MP & shocking the foe.",
  },
  void_warlock: {
    id: "void_warlock",
    name: "Void Warlock",
    tint: "#b266ff",
    weapon: "none",
    twoHanded: false,
    cosmetics: DEFAULT_CLASS_COSMETICS.void_warlock,
    stats: { str: 8, dex: 11, int: 15, wis: 12, con: 10, cha: 14 },
    passive: "Soul Siphon: Heals 12% of damage dealt.",
    ultimateName: "Abyssal Singularity",
    ultimateDesc: "Collapses a Black Hole & siphons 35% of ultimate damage as HP.",
  },
  sun_paladin: {
    id: "sun_paladin",
    name: "Sun Paladin",
    tint: "#ffe27a",
    weapon: "hammer",
    twoHanded: true,
    cosmetics: DEFAULT_CLASS_COSMETICS.sun_paladin,
    stats: { str: 14, dex: 9, int: 10, wis: 14, con: 14, cha: 12 },
    passive: "Radiant Bulwark: Aegis Guard heals +18 HP.",
    ultimateName: "Dawnbreaker Judgment",
    ultimateDesc: "Sacred pillar smash healing +45 HP & granting 1.4s Aegis Guard.",
  },
  chronomancer: {
    id: "chronomancer",
    name: "Chronomancer",
    tint: "#7ce8ff",
    weapon: "spear",
    twoHanded: false,
    cosmetics: DEFAULT_CLASS_COSMETICS.chronomancer,
    stats: { str: 9, dex: 14, int: 15, wis: 13, con: 10, cha: 10 },
    passive: "Time Dilation: Interrupts stun +0.6s longer & refund +15 MP.",
    ultimateName: "Temporal Fracture",
    ultimateDesc: "Implodes space-time for 1.8s Stun & grants d20 Advantage.",
  },
  blood_alchemist: {
    id: "blood_alchemist",
    name: "Blood Alchemist",
    tint: "#ff5a50",
    weapon: "dagger",
    twoHanded: false,
    cosmetics: DEFAULT_CLASS_COSMETICS.blood_alchemist,
    stats: { str: 10, dex: 13, int: 14, wis: 10, con: 14, cha: 10 },
    passive: "Crimson Catalyst: +22% DMG below 65% HP & +6% lifesteal.",
    ultimateName: "Sanguine Crucible",
    ultimateDesc: "Alchemical rush healing +40 HP & inflicting Bleeding.",
  },
  blight_druid: {
    id: "blight_druid",
    name: "Blight Druid",
    tint: "#7ee88a",
    weapon: "claw",
    twoHanded: false,
    cosmetics: DEFAULT_CLASS_COSMETICS.blight_druid,
    stats: { str: 11, dex: 11, int: 12, wis: 15, con: 12, cha: 11 },
    passive: "Verdant Miasma: Floor Hazards deal +30% tick & slam damage.",
    ultimateName: "Worldtree Cataclysm",
    ultimateDesc: "Erupts a Toxic Puddle hazard under the foe & heals +25 HP.",
  },
  astral_monk: {
    id: "astral_monk",
    name: "Astral Monk",
    tint: "#f53cd1",
    weapon: "none",
    twoHanded: false,
    cosmetics: DEFAULT_CLASS_COSMETICS.astral_monk,
    stats: { str: 13, dex: 15, int: 10, wis: 13, con: 12, cha: 9 },
    passive: "Starlight Ki: +20% Critical damage & +5 MP on every hit.",
    ultimateName: "Hundred Star Palm",
    ultimateDesc: "Guaranteed Nat 20 Critical burst restoring +30 MP.",
  },
  cinder_dragoon: {
    id: "cinder_dragoon",
    name: "Cinder Dragoon",
    tint: "#ff9b4a",
    weapon: "spear",
    twoHanded: true,
    cosmetics: DEFAULT_CLASS_COSMETICS.cinder_dragoon,
    stats: { str: 15, dex: 12, int: 10, wis: 9, con: 13, cha: 10 },
    passive: "Wyvern Dive: Lunging moves (dash >= 20px) deal +18% DMG & +0.8 push.",
    ultimateName: "Dragonfire Dive",
    ultimateDesc: "Meteor spear crash leaving a Scorch Ring hazard with heavy slam.",
  },
};

export const HERO_CLASS_LIST = Object.values(HERO_CLASSES);

export function buildClassUltimateRecipe(classId = "spellblade", heroProfile = null) {
  const cls = HERO_CLASSES[classId] ?? HERO_CLASSES.spellblade;
  const wpn = heroProfile?.weapon ?? cls.weapon;
  const two = !!(heroProfile?.twoHanded ?? cls.twoHanded);

  const specs = {
    spellblade: {
      stance: "overhead_cleave",
      weapon: wpn === "none" ? "sword" : wpn,
      twoHanded: two,
      palette: "arcane",
      dashDist: 36,
      windup: { fxId: "arcane/magic-circle-cast", duration: 0.28 },
      delivery: { fxId: "arcane/arcane-beam", duration: 0.36, trajectory: "beam", offsetY: -22 },
      impact: { fxId: "arcane/star-fall", duration: 0.85 },
      hit: { stop: 0.16, shake: 0.28, amp: 4, push: 2.8, skin: "shock" },
    },
    frost_reaper: {
      stance: "scythe_reap",
      weapon: "scythe",
      twoHanded: true,
      palette: "ice",
      dashDist: 42,
      windup: { fxId: "ice/ice-crystal", duration: 0.28 },
      delivery: { fxId: "melee/scythe-reap", duration: 0.38, trajectory: "melee_local", offsetY: 0 },
      impact: { fxId: "ice/frost-nova", duration: 0.9 },
      hit: { stop: 0.18, shake: 0.3, amp: 4, push: -2.0, skin: "ice" },
    },
    volt_artificer: {
      stance: "void_channel",
      weapon: "pistol",
      twoHanded: false,
      palette: "volt",
      dashDist: 0,
      windup: { fxId: "lightning/charge-up", duration: 0.24 },
      delivery: { fxId: "projectiles/laser-bolt", duration: 0.32, trajectory: "projectile", offsetY: -22 },
      impact: { fxId: "lightning/lightning-strike", duration: 0.9 },
      hit: { stop: 0.16, shake: 0.28, amp: 4, push: 2.8, skin: "shock" },
    },
    void_warlock: {
      stance: "spell_hurl",
      weapon: "none",
      twoHanded: false,
      palette: "shadow",
      dashDist: 10,
      windup: { fxId: "shadow/hex-sigil", duration: 0.3 },
      delivery: { fxId: "shadow/void-orb", duration: 0.38, trajectory: "projectile", offsetY: -22 },
      impact: { fxId: "shadow/black-hole", duration: 1.0 },
      hit: { stop: 0.18, shake: 0.32, amp: 4, push: -1.8, skin: "shadow" },
    },
    sun_paladin: {
      stance: "ground_slam",
      weapon: "hammer",
      twoHanded: true,
      palette: "holy",
      dashDist: 34,
      windup: { fxId: "holy/blessing", duration: 0.32 },
      delivery: { fxId: "melee/hammer-smash", duration: 0.4, trajectory: "melee_local", offsetY: 0 },
      impact: { fxId: "holy/holy-pillar", duration: 0.9 },
      hit: { stop: 0.2, shake: 0.32, amp: 5, push: 3.4, skin: "holy" },
    },
    chronomancer: {
      stance: "sky_call",
      weapon: wpn,
      twoHanded: two,
      palette: "cyber",
      dashDist: 14,
      windup: { fxId: "scifi/energy-core", duration: 0.26 },
      delivery: { fxId: "arcane/arcane-missiles", duration: 0.36, trajectory: "projectile", offsetY: -22 },
      impact: { fxId: "explosions/implosion", duration: 0.85 },
      hit: { stop: 0.18, shake: 0.28, amp: 4, push: 1.6, skin: "shock" },
    },
    blood_alchemist: {
      stance: "rapid_flurry",
      weapon: "dagger",
      twoHanded: false,
      palette: "blood",
      dashDist: 40,
      windup: { fxId: "shadow/hex-sigil", duration: 0.22 },
      delivery: { fxId: "melee/dagger-flurry", duration: 0.34, trajectory: "melee_local", offsetY: 0 },
      impact: { fxId: "shadow/soul-drain", duration: 0.85 },
      hit: { stop: 0.15, shake: 0.26, amp: 4, push: 2.2, skin: "red" },
    },
    blight_druid: {
      stance: "ground_slam",
      weapon: "claw",
      twoHanded: false,
      palette: "poison",
      dashDist: 28,
      windup: { fxId: "nature/healing-bloom", duration: 0.28 },
      delivery: { fxId: "nature/vine-whip", duration: 0.38, trajectory: "melee_local", offsetY: -12 },
      impact: { fxId: "nature/quake", duration: 0.9 },
      hit: { stop: 0.18, shake: 0.32, amp: 4, push: 3.2, skin: "poison" },
    },
    astral_monk: {
      stance: "rapid_flurry",
      weapon: "none",
      twoHanded: false,
      palette: "neon",
      dashDist: 42,
      windup: { fxId: "holy/halo", duration: 0.2 },
      delivery: { fxId: "melee/uppercut", duration: 0.34, trajectory: "melee_local", offsetY: 0 },
      impact: { fxId: "holy/sunburst", duration: 0.85 },
      hit: { stop: 0.18, shake: 0.3, amp: 4, push: 3.0, skin: "holy" },
    },
    cinder_dragoon: {
      stance: "ground_slam",
      weapon: "spear",
      twoHanded: true,
      palette: "lava",
      dashDist: 46,
      windup: { fxId: "fire/spirit-flame", duration: 0.3 },
      delivery: { fxId: "melee/spear-sweep", duration: 0.38, trajectory: "melee_local", offsetY: 0 },
      impact: { fxId: "fire/meteor", duration: 0.95 },
      hit: { stop: 0.2, shake: 0.35, amp: 5, push: 4.0, skin: "char" },
    },
  };

  const cfg = specs[cls.id] ?? specs.spellblade;
  return normalizeRecipe({
    id: `ultimate/${cls.id}`,
    name: cls.ultimateName,
    seed: 91,
    ...cfg,
  });
}

export function createHeroProfile(classId = "spellblade", overrides = {}) {
  const cls = HERO_CLASSES[classId] ?? HERO_CLASSES.spellblade;
  const unlockedRelics = normalizeUnlockedRelics(overrides.unlockedRelics ?? STARTER_UNLOCKED_RELICS);
  return {
    name: overrides.name ?? "Kaelen",
    classId: cls.id,
    tint: overrides.tint ?? cls.tint,
    weapon: overrides.weapon ?? cls.weapon,
    twoHanded: overrides.twoHanded ?? cls.twoHanded,
    familiarId: overrides.familiarId ?? CLASS_DEFAULT_FAMILIAR[cls.id] ?? "wisp",
    cosmetics: normalizeCosmetics(overrides.cosmetics, cls.id),
    relics: normalizeHeroRelics(overrides.relics ?? STARTER_RELICS, unlockedRelics),
    unlockedRelics,
    level: overrides.level ?? 1,
    bonusPoints: overrides.bonusPoints ?? 6,
    stats: { ...cls.stats, ...(overrides.stats ?? {}) },
    gold: overrides.gold ?? 30,
  };
}

export const statMod = (score) => Math.floor((score - 10) / 2);

export function computeDerivedStats(profile) {
  const s = profile?.stats ?? HERO_CLASSES.spellblade.stats;
  const clsId = profile?.classId ?? "spellblade";
  const dexMod = statMod(s.dex);
  const rel = computeRelicBonuses(profile?.relics);

  return {
    maxHp: 180 + s.con * 6 + rel.bonusHp,
    maxMana: 70 + s.wis * 3 + rel.bonusMana,
    meleeBonus: statMod(s.str),
    spellBonus: statMod(s.int),
    startupScale: Math.max(
      0.62,
      1 - dexMod * 0.05 - (clsId === "volt_artificer" ? 0.15 : 0) - rel.startupReduction
    ),
    critMin: Math.max(17, (s.dex >= 15 ? 19 : 20) - rel.critRangeBonus),
    comboBonus: (clsId === "spellblade" ? 0.15 : 0) + rel.comboBonus,
    guardHeal: clsId === "sun_paladin" ? 18 : 0,
    lifesteal: (clsId === "void_warlock" ? 0.12 : 0) + (clsId === "blood_alchemist" ? 0.06 : 0),
    chillOnCrit: clsId === "frost_reaper",
    interruptStunBonus: clsId === "chronomancer" ? 0.6 : 0,
    interruptManaRefund: clsId === "chronomancer" ? 15 : 0,
    lowHpDamageBonus: clsId === "blood_alchemist" ? 0.22 : 0,
    hazardDamageMult: clsId === "blight_druid" ? 1.3 : 1.0,
    critDamageBonus: clsId === "astral_monk" ? 0.2 : 0,
    hitManaRestore: clsId === "astral_monk" ? 5 : 0,
    dashMoveBonus: clsId === "cinder_dragoon" ? 0.18 : 0,
    dashPushBonus: clsId === "cinder_dragoon" ? 0.8 : 0,
    damageMult: 1 + rel.damageMult,
    pushBonus: rel.pushBonus,
    interruptBonus: rel.interruptBonus,
    guardReflect: rel.guardReflect,
    guardDurBonus: rel.guardDurBonus,
    healOnCritOrInterrupt: rel.healOnCritOrInterrupt,
    startAdvantage: rel.startAdvantage,
    manaRegenBonus: rel.manaRegenBonus,
    startOverdrive: rel.startOverdrive,
    overdriveRate: 1 + rel.overdriveRateBonus,
    familiarCostReduction: rel.familiarCostReduction,
    familiarDmgMult: 1 + rel.familiarDmgMult,
  };
}

export function applyHeroStatsToBalance(baseBalance, heroProfile, recipe) {
  const r = normalizeRecipe(recipe);
  const d = computeDerivedStats(heroProfile);
  const isMelee = r.delivery.trajectory === "melee_local" || (r.weapon && r.weapon !== "none" && r.weapon !== "bow");
  const statDmgBonus = (isMelee ? d.meleeBonus : d.spellBonus) * 4;
  const lungeMult = r.dashDist >= 20 ? 1 + d.dashMoveBonus : 1;
  const startupSec = Number((baseBalance.startupSec * d.startupScale).toFixed(2));
  const startupFrames = Math.max(6, Math.round(startupSec * 60));
  const baseDamage = Math.max(12, Math.round((baseBalance.baseDamage + statDmgBonus) * d.damageMult * lungeMult));

  return {
    ...baseBalance,
    baseDamage,
    startupSec,
    startupFrames,
    interruptSpeed: startupFrames <= 15 ? "FAST (Anti-Cast)" : startupFrames <= 25 ? "MEDIUM" : "HEAVY (Telegraphed)",
  };
}

export function rollD20({ modifier = 0, dc = 10, advantage = false, disadvantage = false, rng = Math.random } = {}) {
  const r1 = Math.floor(rng() * 20) + 1;
  const r2 = advantage || disadvantage ? Math.floor(rng() * 20) + 1 : r1;
  const raw = advantage && !disadvantage ? Math.max(r1, r2) : disadvantage && !advantage ? Math.min(r1, r2) : r1;
  const total = raw + modifier;
  const isNat20 = raw === 20;
  const isNat1 = raw === 1;
  const success = isNat20 || (!isNat1 && total >= dc);
  return { raw, rolls: advantage || disadvantage ? [r1, r2] : [r1], modifier, total, dc, isNat20, isNat1, success };
}

export const DND_ENCOUNTERS = [
  {
    id: "leyline_obelisk",
    title: "Storm-Cracked Leyline Obelisk",
    story: "An ancient arcane obelisk crackles above the ruins. Channeling it could supercharge your spellcraft—or overload your ward.",
    weather: "weather/storm",
    choices: [
      {
        id: "siphon",
        label: "Siphon the Leyline Core",
        stat: "int",
        dc: 12,
        successText: "You align the runes cleanly, gaining +1 INT and Advantage on your next strike!",
        failText: "Arcane feedback scorches your robes (-22 HP)!",
        reward: { bonusStat: "int", advantageNext: true },
        penalty: { damageHp: 22 },
      },
      {
        id: "shatter",
        label: "Shatter the Outer Seal",
        stat: "str",
        dc: 11,
        successText: "You crack open the crystal casing, recovering +45 HP and +25 Gold!",
        failText: "The stone resists your blow, jarring your arms (-16 HP).",
        reward: { healHp: 45, gold: 25 },
        penalty: { damageHp: 16 },
      },
      {
        id: "rest",
        label: "Meditate in Its Warmth (Safe)",
        stat: "wis",
        dc: 5,
        successText: "A calm focus settles over you (+35 HP).",
        failText: "You catch a brief chill, recovering +20 HP anyway.",
        reward: { healHp: 35 },
        penalty: { healHp: 20 },
      },
    ],
  },
  {
    id: "gilded_mimic",
    title: "The Whispering Relic Chest",
    story: "A bronze chest trembles near a flickering brazier—faint teeth glint beneath the latch.",
    weather: "weather/fireflies",
    choices: [
      {
        id: "disarm",
        label: "Pin the Latch with Precision",
        stat: "dex",
        dc: 12,
        successText: "Snapped shut! You claim +40 Gold and +1 DEX!",
        failText: "The mimic grazes your gauntlet (-24 HP) before retreating.",
        reward: { bonusStat: "dex", gold: 40 },
        penalty: { damageHp: 24 },
      },
      {
        id: "bluff",
        label: "Pacify with Chromatic Spores",
        stat: "cha",
        dc: 11,
        successText: "The creature purrs and spits out a glowing gem (+50 HP & Advantage)!",
        failText: "Unimpressed, it spits acid onto your boots (-18 HP).",
        reward: { healHp: 50, advantageNext: true },
        penalty: { damageHp: 18 },
      },
      {
        id: "brace",
        label: "Force the Lid Open",
        stat: "con",
        dc: 11,
        successText: "You overpower its jaws and recover +30 Gold & +25 HP!",
        failText: "Ouch! You pull back bruised (-20 HP).",
        reward: { gold: 30, healHp: 25 },
        penalty: { damageHp: 20 },
      },
    ],
  },
  {
    id: "frost_shrine",
    title: "Shrine of the Frozen Star",
    story: "Rime crystals orbit a silent pedestal. Offerings of resolve grant biting speed.",
    weather: "weather/snow",
    choices: [
      {
        id: "attune",
        label: "Attune Your Aura to the Frost",
        stat: "wis",
        dc: 12,
        successText: "Crystal clarity fills your mind (+1 WIS, +40 HP)!",
        failText: "Frostbite numbs your fingers (-20 HP).",
        reward: { bonusStat: "wis", healHp: 40 },
        penalty: { damageHp: 20 },
      },
      {
        id: "dash",
        label: "Snatch the Star Shard Mid-Orbit",
        stat: "dex",
        dc: 13,
        successText: "Lightning reflexes! Gain Advantage + +1 DEX!",
        failText: "A shard clips your shoulder (-22 HP).",
        reward: { bonusStat: "dex", advantageNext: true },
        penalty: { damageHp: 22 },
      },
      {
        id: "campfire",
        label: "Warm Up by the Outer Lantern (Safe)",
        stat: "con",
        dc: 5,
        successText: "Steady warmth restores +40 HP.",
        failText: "A faint thaw restores +25 HP.",
        reward: { healHp: 40 },
        penalty: { healHp: 25 },
      },
    ],
  },
  {
    id: "alchemist_caravan",
    title: "Wandering Chromamancer's Cart",
    story: "A hooded tinker offers vials of OKLCH pigment and tempered steel for a fair wager.",
    weather: "weather/cherry-blossoms",
    choices: [
      {
        id: "haggle",
        label: "Haggle for a Chromatic Tonic",
        stat: "cha",
        dc: 11,
        successText: "You charm the tinker into a gift: +55 HP & +1 CHA!",
        failText: "He laughs and charges a tax (-15 Gold, +25 HP).",
        reward: { bonusStat: "cha", healHp: 55 },
        penalty: { healHp: 25, gold: -15 },
      },
      {
        id: "brew",
        label: "Distill a Volatile Catalyst",
        stat: "int",
        dc: 12,
        successText: "Pure luminescence! Gain +1 STR & Advantage on your next duel!",
        failText: "The flask pops in smoke (-18 HP).",
        reward: { bonusStat: "str", advantageNext: true },
        penalty: { damageHp: 18 },
      },
      {
        id: "drink",
        label: "Share a Hearty Ration (Safe)",
        stat: "con",
        dc: 4,
        successText: "You share hot broth and heal +45 HP.",
        failText: "You rest briefly and heal +30 HP.",
        reward: { healHp: 45 },
        penalty: { healHp: 30 },
      },
    ],
  },
];

export function pickEncounterForFloor(floorNumber, rng = Math.random) {
  const idx = (Math.floor(rng() * DND_ENCOUNTERS.length) + floorNumber) % DND_ENCOUNTERS.length;
  return DND_ENCOUNTERS[idx];
}

export function resolveEncounterChoice(choice, heroProfile, rng = Math.random) {
  const mod = statMod(heroProfile?.stats?.[choice.stat] ?? 10);
  const roll = rollD20({ modifier: mod, dc: choice.dc, rng });
  const effect = roll.success ? choice.reward : choice.penalty;
  const summary = roll.success ? choice.successText : choice.failText;
  return { roll, succeeded: roll.success, summary, effect };
}
