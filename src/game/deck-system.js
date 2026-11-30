// Holographic Spell-Card Deckbuilder & Real-Time Metamagic Modifiers.
// Modifies compiled MoveRecipes on the fly before casting in the Shimmering Gauntlet.

import { normalizeRecipe, resolvePaletteRamp } from "../engine/recipe.js";
import { generateOklchRamp, inspectRampOklch } from "../studio/palette-lab.js";

export const METAMAGIC_CARDS = {
  twin_echo: {
    id: "twin_echo",
    name: "Twin Echo",
    rarity: "rare",
    cost: 10,
    tag: "ECHO",
    desc: "Duplicates delivery & impact (+45% DMG + double hit sparks).",
  },
  quickened: {
    id: "quickened",
    name: "Quickened Cast",
    rarity: "rare",
    cost: 5,
    tag: "HASTE",
    desc: "Halves wind-up startup (-45% startup frames) for instant interrupts.",
  },
  prismatic_shift: {
    id: "prismatic_shift",
    name: "Prismatic Shift",
    rarity: "mythic",
    cost: 8,
    tag: "OKLCH",
    desc: "Rotates OKLCH hue +120° (+25% DMG + bonus elemental status).",
  },
  vampiric_siphon: {
    id: "vampiric_siphon",
    name: "Vampiric Siphon",
    rarity: "rare",
    cost: 8,
    tag: "BLOOD",
    desc: "Infuses PAL.blood + shadow/life-steal (heals 35% of DMG dealt).",
  },
  meteor_augment: {
    id: "meteor_augment",
    name: "Meteor Augment",
    rarity: "mythic",
    cost: 14,
    tag: "METEOR",
    desc: "Drops a bonus fire/meteor strike on impact (+35 flat DMG).",
  },
  fatespin_focus: {
    id: "fatespin_focus",
    name: "Fatespin Focus",
    rarity: "common",
    cost: 0,
    tag: "D20 ADV",
    desc: "Grants d20 Advantage on your next strike and restores +12 MP.",
  },
};

export const METAMAGIC_LIST = Object.values(METAMAGIC_CARDS);

export const STARTER_DECK_IDS = [
  "quickened",
  "twin_echo",
  "fatespin_focus",
  "vampiric_siphon",
  "prismatic_shift",
  "meteor_augment",
];

/**
 * Assigns a collectible foil rarity tier to any forged MoveRecipe for Holographic Spell Cards.
 */
export function cardRarityForRecipe(rawRecipe, balance) {
  const r = normalizeRecipe(rawRecipe);
  if (Array.isArray(r.palette)) return "chromatic";
  if ((balance?.baseDamage ?? 0) >= 85 || r.hit.stop >= 0.18) return "mythic";
  if (r.windup.enabled && r.delivery.enabled && r.impact.enabled) return "rare";
  return "common";
}

/**
 * Mutates a MoveRecipe using a primed Metamagic Card right before casting.
 */
export function applyMetamagicToRecipe(rawRecipe, metamagicId) {
  const recipe = structuredClone(normalizeRecipe(rawRecipe));
  const out = {
    recipe,
    metamagicId,
    bonusDamageMult: 1.0,
    flatBonusDamage: 0,
    bonusFxId: null,
    lifestealBonus: 0,
    grantAdvantage: false,
    manaRefund: 0,
    twinSpark: false,
  };

  if (metamagicId === "quickened") {
    recipe.windup.duration = Math.max(0.16, Number((recipe.windup.duration * 0.55).toFixed(2)));
  } else if (metamagicId === "twin_echo") {
    out.bonusDamageMult = 1.45;
    out.twinSpark = true;
    out.bonusFxId = "impacts/hit-spark";
  } else if (metamagicId === "prismatic_shift") {
    const currentRamp = resolvePaletteRamp(recipe.palette);
    const { hue } = inspectRampOklch(currentRamp);
    recipe.palette = generateOklchRamp({ baseHue: (hue + 120) % 360, chroma: 0.2, hueShift: 28, steps: 7 });
    out.bonusDamageMult = 1.25;
  } else if (metamagicId === "vampiric_siphon") {
    recipe.palette = "blood";
    recipe.hit.skin = "red";
    out.lifestealBonus = 0.35;
    out.bonusFxId = "shadow/life-steal";
  } else if (metamagicId === "meteor_augment") {
    out.flatBonusDamage = 35;
    out.bonusFxId = "fire/meteor";
  } else if (metamagicId === "fatespin_focus") {
    out.grantAdvantage = true;
    out.manaRefund = 12;
  }

  return out;
}

export function rollBoosterPack(rng = Math.random) {
  const pool = METAMAGIC_LIST;
  const picks = [];
  for (let i = 0; i < 3; i++) {
    const card = pool[Math.floor(rng() * pool.length)];
    picks.push({ ...card });
  }
  return picks;
}

export class MetamagicDeck {
  constructor(cardIds = STARTER_DECK_IDS, rng = Math.random) {
    this.rng = rng;
    this.drawPile = cardIds.map((id) => ({ ...(METAMAGIC_CARDS[id] ?? METAMAGIC_CARDS.quickened) }));
    this.hand = [];
    this.discardPile = [];
    this.activeCard = null;
    this.shuffle();
    this.drawHand(3);
  }

  shuffle() {
    for (let i = this.drawPile.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [this.drawPile[i], this.drawPile[j]] = [this.drawPile[j], this.drawPile[i]];
    }
  }

  _drawOne() {
    if (!this.drawPile.length && this.discardPile.length) {
      this.drawPile = this.discardPile.splice(0, this.discardPile.length);
      this.shuffle();
    }
    return this.drawPile.shift() ?? null;
  }

  drawHand(targetSize = 3) {
    while (this.hand.length < targetSize) {
      const card = this._drawOne();
      if (!card) break;
      this.hand.push(card);
    }
    return this.hand;
  }

  playCard(handIndex) {
    if (this.activeCard || handIndex < 0 || handIndex >= this.hand.length) return null;
    const [card] = this.hand.splice(handIndex, 1);
    this.activeCard = card;
    return card;
  }

  consumeActive() {
    const used = this.activeCard;
    if (used) {
      this.discardPile.push(used);
      this.activeCard = null;
      this.drawHand(3);
    }
    return used;
  }

  redrawHand() {
    if (this.hand.length) {
      this.discardPile.push(...this.hand.splice(0, this.hand.length));
    }
    return this.drawHand(3);
  }

  addCard(cardId) {
    const template = METAMAGIC_CARDS[cardId];
    if (!template) return null;
    const card = { ...template };
    this.discardPile.push(card);
    return card;
  }
}
