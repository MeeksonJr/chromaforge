// D&D RPG Core: 5 Playable Classes, 6 Attributes (STR/DEX/INT/WIS/CON/CHA),
// d20 Dice Engine (Advantage/Disadvantage/Nat20/Nat1), and Campfire Skill-Check Encounters.

import { normalizeRecipe } from "../engine/recipe.js";
import { CLASS_DEFAULT_FAMILIAR } from "./party-hazards.js";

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
];

export const HERO_CLASSES = {
  spellblade: {
    id: "spellblade",
    name: "Spellblade",
    tint: "#4ce8d8",
    weapon: "sword",
    twoHanded: false,
    stats: { str: 12, dex: 12, int: 13, wis: 10, con: 12, cha: 10 },
    passive: "Arcane Edge: +15% elemental combo damage.",
  },
  frost_reaper: {
    id: "frost_reaper",
    name: "Frost Reaper",
    tint: "#58b4ec",
    weapon: "scythe",
    twoHanded: true,
    stats: { str: 11, dex: 14, int: 13, wis: 10, con: 11, cha: 10 },
    passive: "Rime Harvest: Crits chill enemies with Frozen.",
  },
  volt_artificer: {
    id: "volt_artificer",
    name: "Volt Artificer",
    tint: "#ffd23c",
    weapon: "pistol",
    twoHanded: false,
    stats: { str: 9, dex: 15, int: 14, wis: 11, con: 10, cha: 10 },
    passive: "Overclock: -15% startup frames on all moves.",
  },
  void_warlock: {
    id: "void_warlock",
    name: "Void Warlock",
    tint: "#b266ff",
    weapon: "none",
    twoHanded: false,
    stats: { str: 8, dex: 11, int: 15, wis: 12, con: 10, cha: 14 },
    passive: "Soul Siphon: Heals 12% of damage dealt.",
  },
  sun_paladin: {
    id: "sun_paladin",
    name: "Sun Paladin",
    tint: "#ffe27a",
    weapon: "hammer",
    twoHanded: true,
    stats: { str: 14, dex: 9, int: 10, wis: 14, con: 14, cha: 12 },
    passive: "Radiant Bulwark: Aegis Guard heals +18 HP.",
  },
};

export const HERO_CLASS_LIST = Object.values(HERO_CLASSES);

export function createHeroProfile(classId = "spellblade", overrides = {}) {
  const cls = HERO_CLASSES[classId] ?? HERO_CLASSES.spellblade;
  return {
    name: overrides.name ?? "Kaelen",
    classId: cls.id,
    tint: overrides.tint ?? cls.tint,
    weapon: overrides.weapon ?? cls.weapon,
    twoHanded: overrides.twoHanded ?? cls.twoHanded,
    familiarId: overrides.familiarId ?? CLASS_DEFAULT_FAMILIAR[cls.id] ?? "wisp",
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
  return {
    maxHp: 180 + s.con * 6,
    maxMana: 70 + s.wis * 3,
    meleeBonus: statMod(s.str),
    spellBonus: statMod(s.int),
    startupScale: Math.max(0.68, 1 - dexMod * 0.05 - (clsId === "volt_artificer" ? 0.15 : 0)),
    critMin: s.dex >= 15 ? 19 : 20,
    comboBonus: clsId === "spellblade" ? 0.15 : 0,
    guardHeal: clsId === "sun_paladin" ? 18 : 0,
    lifesteal: clsId === "void_warlock" ? 0.12 : 0,
    chillOnCrit: clsId === "frost_reaper",
  };
}

export function applyHeroStatsToBalance(baseBalance, heroProfile, recipe) {
  const r = normalizeRecipe(recipe);
  const d = computeDerivedStats(heroProfile);
  const isMelee = r.delivery.trajectory === "melee_local" || (r.weapon && r.weapon !== "none" && r.weapon !== "bow");
  const statDmgBonus = (isMelee ? d.meleeBonus : d.spellBonus) * 4;
  const startupSec = Number((baseBalance.startupSec * d.startupScale).toFixed(2));
  const startupFrames = Math.max(6, Math.round(startupSec * 60));
  const baseDamage = Math.max(12, Math.round(baseBalance.baseDamage + statDmgBonus));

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
