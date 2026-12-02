// 3-Slot Mythic Relic System (Weapon Sigil, Cloak, Talisman) with passive combat modifiers & unlocks.

export const RELIC_SLOTS = ["sigil", "cloak", "talisman"];

export const RELIC_SLOT_LABELS = {
  sigil: "Weapon Sigil",
  cloak: "Mythic Cloak",
  talisman: "Arcane Talisman",
};

export const STARTER_RELICS = {
  sigil: "ember_fang",
  cloak: "ironweave_mantle",
  talisman: "leyline_stone",
};

export const STARTER_UNLOCKED_RELICS = ["ember_fang", "ironweave_mantle", "leyline_stone"];

export const RELIC_CATALOG = {
  // ---- Weapon Sigils ----
  ember_fang: {
    id: "ember_fang",
    slot: "sigil",
    name: "Emberfang Sigil",
    rarity: "common",
    desc: "+8% Move Damage & +0.4 Knockback Push.",
    fx: { damageMult: 0.08, pushBonus: 0.4 },
  },
  quicksilver_rune: {
    id: "quicksilver_rune",
    slot: "sigil",
    name: "Quicksilver Etching",
    rarity: "rare",
    desc: "-10% Startup Frames on all moves.",
    fx: { startupReduction: 0.1 },
  },
  executioner_crest: {
    id: "executioner_crest",
    slot: "sigil",
    name: "Executioner's Seal",
    rarity: "epic",
    desc: "+25% Counter-Interrupt & Phase II Boss DMG.",
    fx: { interruptBonus: 0.25 },
  },
  prism_lens: {
    id: "prism_lens",
    slot: "sigil",
    name: "Prismatic Lens",
    rarity: "chromatic",
    desc: "+20% Elemental Combo Multiplier.",
    fx: { comboBonus: 0.2 },
  },

  // ---- Mythic Cloaks ----
  ironweave_mantle: {
    id: "ironweave_mantle",
    slot: "cloak",
    name: "Ironweave Mantle",
    rarity: "common",
    desc: "+24 Max HP.",
    fx: { bonusHp: 24 },
  },
  mirror_aegis: {
    id: "mirror_aegis",
    slot: "cloak",
    name: "Mirrorplate Cloak",
    rarity: "rare",
    desc: "Aegis Guard reflects 22 DMG on block & lasts +0.3s.",
    fx: { guardReflect: 22, guardDurBonus: 0.3 },
  },
  phoenix_shroud: {
    id: "phoenix_shroud",
    slot: "cloak",
    name: "Phoenix Feather Shroud",
    rarity: "epic",
    desc: "Heal +14 HP on Nat 20 Crit or Counter-Interrupt.",
    fx: { healOnCritOrInterrupt: 14 },
  },
  voidstep_drape: {
    id: "voidstep_drape",
    slot: "cloak",
    name: "Voidstep Drape",
    rarity: "chromatic",
    desc: "Begin every duel with Advantage on your first d20 roll.",
    fx: { startAdvantage: true },
  },

  // ---- Arcane Talismans ----
  leyline_stone: {
    id: "leyline_stone",
    slot: "talisman",
    name: "Leyline Heartstone",
    rarity: "common",
    desc: "+18 Max Mana & +2.5 MP/s Regen.",
    fx: { bonusMana: 18, manaRegenBonus: 2.5 },
  },
  fatespinner_die: {
    id: "fatespinner_die",
    slot: "talisman",
    name: "Weighted Astral d20",
    rarity: "rare",
    desc: "Expands Critical Hit threshold by +1.",
    fx: { critRangeBonus: 1 },
  },
  overdrive_core: {
    id: "overdrive_core",
    slot: "talisman",
    name: "Chroma Dynamo Core",
    rarity: "epic",
    desc: "Start duels at 35% Overdrive & charge +25% faster.",
    fx: { startOverdrive: 35, overdriveRateBonus: 0.25 },
  },
  beastmaster_whistle: {
    id: "beastmaster_whistle",
    slot: "talisman",
    name: "Soulbond Whistle",
    rarity: "chromatic",
    desc: "Familiars cost -5 MP & deal +35% tick damage.",
    fx: { familiarCostReduction: 5, familiarDmgMult: 0.35 },
  },
};

export const RELIC_LIST = Object.values(RELIC_CATALOG);

export function getRelicsBySlot(slot) {
  return RELIC_LIST.filter((r) => r.slot === slot);
}

export function normalizeUnlockedRelics(unlocked) {
  const set = new Set(STARTER_UNLOCKED_RELICS);
  if (Array.isArray(unlocked)) {
    for (const id of unlocked) {
      if (RELIC_CATALOG[id]) set.add(id);
    }
  }
  return Array.from(set);
}

export function normalizeHeroRelics(relics, unlockedRelics = null) {
  const src = relics ?? {};
  const allowed = unlockedRelics ? new Set(normalizeUnlockedRelics(unlockedRelics)) : null;
  const out = {};
  for (const slot of RELIC_SLOTS) {
    const id = src[slot];
    const valid = RELIC_CATALOG[id] && RELIC_CATALOG[id].slot === slot && (!allowed || allowed.has(id));
    out[slot] = valid ? id : STARTER_RELICS[slot];
  }
  return out;
}

export function computeRelicBonuses(relics) {
  const norm = normalizeHeroRelics(relics);
  const acc = {
    damageMult: 0,
    pushBonus: 0,
    startupReduction: 0,
    interruptBonus: 0,
    comboBonus: 0,
    bonusHp: 0,
    guardReflect: 0,
    guardDurBonus: 0,
    healOnCritOrInterrupt: 0,
    startAdvantage: false,
    bonusMana: 0,
    manaRegenBonus: 0,
    critRangeBonus: 0,
    startOverdrive: 0,
    overdriveRateBonus: 0,
    familiarCostReduction: 0,
    familiarDmgMult: 0,
  };

  for (const slot of RELIC_SLOTS) {
    const fx = RELIC_CATALOG[norm[slot]]?.fx;
    if (!fx) continue;
    for (const [k, v] of Object.entries(fx)) {
      if (typeof v === "boolean") acc[k] = acc[k] || v;
      else if (typeof v === "number") acc[k] = (acc[k] ?? 0) + v;
    }
  }
  return acc;
}
