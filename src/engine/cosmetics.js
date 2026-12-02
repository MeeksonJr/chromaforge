// Procedural Pixel Rig Cosmetics (Headgear, Flow-Physics Backgear & Orbital Auras)
// Drawn in exact 3D-IK joint local coordinates from rig.js skeleton() with crisp #0b0a1a ink outlines.

import { hex, mix, scale } from "../../vendor/pixelfx/src/core/color.js";

const INK = hex("#0b0a1a") >>> 0;
const WHITE = hex("#fff8e8") >>> 0;
const GOLD = hex("#ffd23c") >>> 0;
const GOLD_D = hex("#a8781a") >>> 0;
const ICE_L = hex("#d8f6ff") >>> 0;
const ICE = hex("#6be0ff") >>> 0;
const ICE_D = hex("#266c9e") >>> 0;
const BRASS = hex("#d49b38") >>> 0;
const BRASS_D = hex("#6b4416") >>> 0;
const LEATHER = hex("#4c3224") >>> 0;
const VIOLET_L = hex("#d99bff") >>> 0;
const VIOLET_D = hex("#4d1c75") >>> 0;
const MAGENTA = hex("#f53cd1") >>> 0;
const CYAN = hex("#4ce8d8") >>> 0;
const FLAME = hex("#ff9b4a") >>> 0;
const FLAME_L = hex("#ffe27a") >>> 0;
const EMBER = hex("#ff4a3d") >>> 0;
const BARK = hex("#6a452b") >>> 0;
const BARK_D = hex("#3b2314") >>> 0;
const MOSS = hex("#498e3a") >>> 0;
const SPORE = hex("#9ff765") >>> 0;
const BLOOD = hex("#d6293d") >>> 0;
const BONE = hex("#d9d0c1") >>> 0;

export const HEADGEAR_CATALOG = {
  none: { id: "none", name: "None (Open Helm)", desc: "Classic unmasked silhouette." },
  plume: { id: "plume", name: "Knight Plume", desc: "Crest plume flowing behind the helm." },
  frost_crown: { id: "frost_crown", name: "Frost Crown", desc: "Three jagged glacial spires." },
  goggles: { id: "goggles", name: "Artificer Goggles", desc: "Brass strap with glowing storm lenses." },
  warlock_horns: { id: "warlock_horns", name: "Void Horns", desc: "Curved abyssal horns above a shadowed hood." },
  sun_halo: { id: "sun_halo", name: "Solar Halo", desc: "Floating radiant golden halo." },
  chrono_visor: { id: "chrono_visor", name: "Chrono Astrolabe", desc: "Aether visor with an orbiting time pip." },
  alchemist_mask: { id: "alchemist_mask", name: "Crimson Beak", desc: "Apothecary plague mask with ruby lenses." },
  stag_antlers: { id: "stag_antlers", name: "Elder Antlers", desc: "Branching forest antlers with spore tips." },
  astral_circlet: { id: "astral_circlet", name: "Astral Circlet", desc: "Starlight brow gem and floating beads." },
  dragon_crest: { id: "dragon_crest", name: "Wyvern Crest", desc: "Swept draconic helm wings and ember gem." },
};

export const BACKGEAR_CATALOG = {
  none: { id: "none", name: "None", desc: "Unencumbered silhouette." },
  cape: { id: "cape", name: "Woven Cape", desc: "Flowing cloth cloak reacting to dashes and wind." },
  tattered_cloak: { id: "tattered_cloak", name: "Reaper Shroud", desc: "Three-tail jagged cloak with shadow wisps." },
  wings: { id: "wings", name: "Seraph / Wyvern Wings", desc: "Flapping twin energy wings tinted to your armor." },
  chrono_wheel: { id: "chrono_wheel", name: "Chrono Halo-Wheel", desc: "Rotating brass and cyan clockwork astrolabe." },
  spore_mantle: { id: "spore_mantle", name: "Blight Mantle", desc: "Mossy shoulder mantle shedding glowing spores." },
};

export const AURA_CATALOG = {
  none: { id: "none", name: "None", desc: "Clean weapon profile." },
  arcane: { id: "arcane", name: "Arcane Orbitals", desc: "Cyan & magenta runes orbiting the weapon hand." },
  flame: { id: "flame", name: "Ember Sparks", desc: "Rising cinder embers trailing the blade." },
  frost: { id: "frost", name: "Rime Crystals", desc: "Drifting ice shards chiming around the grip." },
  volt: { id: "volt", name: "Static Arcs", desc: "Crackling golden sparks snapping off the hand." },
  void: { id: "void", name: "Abyssal Wisps", desc: "Orbiting shadow motes." },
};

export const HEADGEAR_LIST = Object.values(HEADGEAR_CATALOG);
export const BACKGEAR_LIST = Object.values(BACKGEAR_CATALOG);
export const AURA_LIST = Object.values(AURA_CATALOG);

export const DEFAULT_CLASS_COSMETICS = {
  spellblade: { headgear: "plume", backgear: "cape", aura: "arcane" },
  frost_reaper: { headgear: "frost_crown", backgear: "tattered_cloak", aura: "frost" },
  volt_artificer: { headgear: "goggles", backgear: "chrono_wheel", aura: "volt" },
  void_warlock: { headgear: "warlock_horns", backgear: "tattered_cloak", aura: "void" },
  sun_paladin: { headgear: "sun_halo", backgear: "wings", aura: "none" },
  chronomancer: { headgear: "chrono_visor", backgear: "chrono_wheel", aura: "arcane" },
  blood_alchemist: { headgear: "alchemist_mask", backgear: "cape", aura: "void" },
  blight_druid: { headgear: "stag_antlers", backgear: "spore_mantle", aura: "none" },
  astral_monk: { headgear: "astral_circlet", backgear: "none", aura: "arcane" },
  cinder_dragoon: { headgear: "dragon_crest", backgear: "wings", aura: "flame" },
};

export function normalizeCosmetics(cosmetics, classId = "spellblade") {
  const def = DEFAULT_CLASS_COSMETICS[classId] ?? DEFAULT_CLASS_COSMETICS.spellblade;
  const src = cosmetics ?? {};
  return {
    headgear: HEADGEAR_CATALOG[src.headgear] ? src.headgear : def.headgear,
    backgear: BACKGEAR_CATALOG[src.backgear] ? src.backgear : def.backgear,
    aura: AURA_CATALOG[src.aura] ? src.aura : def.aura,
  };
}

// Local pixel accumulator with automatic #0b0a1a 4-neighbor ink outline
function createSpriteCollector(frame, bx, by, flip, skinEntry) {
  const W = frame.w;
  const H = frame.h;
  const solid = new Map();
  const glow = [];

  const toScreen = (lx, ly) => [
    flip ? bx - Math.round(lx) - 1 : bx + Math.round(lx),
    by + Math.round(ly),
  ];

  const put = (lx, ly, col) => {
    const [px, py] = toScreen(lx, ly);
    if (px < 0 || py < 0 || px >= W || py >= H) return;
    solid.set(py * W + px, col >>> 0);
  };

  const rect = (lx, ly, w, h, col) => {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        put(lx + dx, ly + dy, col);
      }
    }
  };

  const mote = (lx, ly, col, big = false) => {
    glow.push([lx, ly, col >>> 0]);
    if (big) {
      glow.push([lx + 1, ly, col >>> 0]);
      glow.push([lx, ly + 1, col >>> 0]);
    }
  };

  const applySkin = (c) => (skinEntry ? mix(c, skinEntry[0], skinEntry[1]) : c);

  const flush = () => {
    // 1. 4-neighbor #0b0a1a ink outline around solid pixels
    const outlineIdx = [];
    for (const key of solid.keys()) {
      const px = key % W;
      const py = (key / W) | 0;
      if (px > 0 && !solid.has(key - 1)) outlineIdx.push(key - 1);
      if (px + 1 < W && !solid.has(key + 1)) outlineIdx.push(key + 1);
      if (py > 0 && !solid.has(key - W)) outlineIdx.push(key - W);
      if (py + 1 < H && !solid.has(key + W)) outlineIdx.push(key + W);
    }
    const inkCol = applySkin(INK);
    for (const idx of outlineIdx) {
      frame.color[idx] = inkCol;
    }
    for (const [idx, c] of solid) {
      frame.color[idx] = applySkin(c);
    }
    // 2. Un-outlined sparkling aura motes
    for (const [lx, ly, col] of glow) {
      const [px, py] = toScreen(lx, ly);
      if (px >= 0 && py >= 0 && px < W && py < H) {
        frame.color[py * W + px] = applySkin(col);
      }
    }
  };

  return { put, rect, mote, flush };
}

function tonePair(tintCol, fallbackLight, fallbackDark) {
  if (!tintCol) return [fallbackLight, fallbackDark];
  return [mix(tintCol, WHITE, 0.28), mix(tintCol, INK, 0.42)];
}

/**
 * Draws Cape / Shroud / Wings / Chrono Wheel / Spore Mantle behind the 3D IK rig.
 */
export function drawCosmeticsBack(frame, joints, opts = {}) {
  const cos = opts.cosmetics;
  if (!cos || !cos.backgear || cos.backgear === "none" || !joints) return;

  const { bx, by, flip = false, tintCol = null, clock = 0, vx = 0, skinEntry = null } = opts;
  const c = createSpriteCollector(frame, bx, by, flip, skinEntry);
  const [lit, dark] = tonePair(tintCol, CYAN, hex("#234766"));
  const mid = mix(lit, dark, 0.45);

  const neck = joints.neck ?? [0, -28, 0];
  const chest = joints.chest ?? [0, -25, 0];
  const pelvis = joints.pelvis ?? [0, -19, 0];
  const velLag = Math.max(-5, Math.min(5, (flip ? vx : -vx) * 0.04));

  if (cos.backgear === "cape" || cos.backgear === "tattered_cloak") {
    const tattered = cos.backgear === "tattered_cloak";
    const capeBase = tattered ? mix(dark, VIOLET_D, 0.45) : dark;
    const capeLit = tattered ? mix(mid, VIOLET_L, 0.3) : mid;
    const shoulderX = neck[0] - 2;
    const topY = neck[1] + 1;
    const bottomY = Math.min(-3, pelvis[1] + 14);
    const span = Math.max(12, Math.round(bottomY - topY));

    for (let row = 0; row <= span; row++) {
      const u = row / span;
      const flutter = Math.sin(clock * 4.8 - u * 3.2) * (1.2 + u * 2.4) + velLag * u;
      const tailShift = Math.round(-2 - u * 8 + flutter);
      const width = tattered ? Math.max(3, Math.round(4 + u * 5)) : Math.round(4 + u * 6);
      if (tattered && row > span - 4) {
        // 3 jagged reaper tails at bottom
        if (row % 2 === 0) c.rect(shoulderX + tailShift, topY + row, 2, 1, capeBase);
        c.put(shoulderX + tailShift + Math.floor(width * 0.5), topY + row, capeLit);
        if (row < span - 1) c.put(shoulderX + tailShift + width - 1, topY + row, capeBase);
      } else {
        c.rect(shoulderX + tailShift, topY + row, width, 1, row < 4 || row % 5 === 0 ? capeLit : capeBase);
      }
    }
    if (tattered) {
      const mY = bottomY - 3 + Math.sin(clock * 6) * 2;
      c.mote(shoulderX - 11 + velLag, mY, VIOLET_L, false);
      c.mote(shoulderX - 8 + velLag, mY - 4, MAGENTA, false);
    }
  } else if (cos.backgear === "wings") {
    const flap = Math.sin(clock * 6.5) * 2.4;
    const baseWing = tintCol ? mix(tintCol, GOLD, 0.28) : GOLD;
    const wingDark = mix(baseWing, INK, 0.45);
    const wingBright = mix(baseWing, WHITE, 0.45);
    const cx = chest[0] - 4;
    const cy = chest[1] - 2;

    // Swept feather / wyvern wing rays fan back & up
    for (let f = 0; f < 4; f++) {
      const len = 11 - f * 2;
      const slope = -0.75 + f * 0.35 + flap * 0.08;
      for (let s = 0; s < len; s++) {
        const wx = cx - s - 1;
        const wy = cy + s * slope - f * 1.4;
        const col = s > len - 3 ? wingBright : f === 0 ? wingDark : baseWing;
        c.put(wx, wy, col);
        if (s > 2 && s < len - 1) c.put(wx, wy + 1, wingDark);
      }
    }
  } else if (cos.backgear === "chrono_wheel") {
    const cx = chest[0] - 1;
    const cy = chest[1] - 3;
    const radius = 10;
    const spin = clock * 1.8;
    for (let i = 0; i < 16; i++) {
      const a = spin + (i / 16) * Math.PI * 2;
      const rx = cx + Math.cos(a) * radius;
      const ry = cy + Math.sin(a) * radius;
      c.put(rx, ry, i % 4 === 0 ? CYAN : BRASS);
      if (i % 2 === 0) {
        c.put(cx + Math.cos(a) * 5, cy + Math.sin(a) * 5, BRASS_D);
      }
    }
  } else if (cos.backgear === "spore_mantle") {
    const shoulderX = neck[0] - 3;
    const topY = neck[1];
    c.rect(shoulderX - 5, topY + 1, 9, 4, MOSS);
    c.rect(shoulderX - 7, topY + 4, 8, 5, BARK);
    c.rect(shoulderX - 8, topY + 8, 6, 4, MOSS);
    for (let i = 0; i < 3; i++) {
      const sx = shoulderX - 9 + i * 3 + Math.sin(clock * 2.5 + i * 2) * 1.5;
      const sy = topY + 2 - ((clock * 6 + i * 4) % 9);
      c.mote(sx, sy, SPORE, i === 1);
    }
  }

  c.flush();
}

/**
 * Draws Class Headgear on head/crown & Elemental Weapon/Body Auras (plus Overdrive Shimmer).
 */
export function drawCosmeticsFront(frame, joints, opts = {}) {
  const cos = opts.cosmetics;
  const overdriveReady = !!opts.overdriveReady;
  if (!joints) return;

  const hasHead = cos?.headgear && cos.headgear !== "none";
  const hasAura = cos?.aura && cos.aura !== "none";
  if (!hasHead && !hasAura && !overdriveReady) return;

  const { bx, by, flip = false, tintCol = null, clock = 0, skinEntry = null } = opts;
  const c = createSpriteCollector(frame, bx, by, flip, skinEntry);
  const [lit, dark] = tonePair(tintCol, GOLD, GOLD_D);

  const head = joints.head ?? [0, -34, 0];
  const crown = joints.crown ?? [0, -38, 0];
  const hx = head[0];
  const cy = crown[1];

  if (hasHead) {
    switch (cos.headgear) {
      case "plume": {
        const wave = Math.sin(clock * 5.2) * 1.2;
        c.rect(hx - 1, cy - 2, 3, 2, GOLD);
        for (let i = 0; i < 7; i++) {
          const px = hx - i - 1;
          const py = cy - 3 + Math.floor(i * 0.45 + wave * (i / 6));
          c.rect(px, py, 2, 2, i < 3 ? lit : dark);
        }
        break;
      }
      case "frost_crown": {
        c.rect(hx - 4, cy, 9, 2, ICE_D);
        // 3 crystal spires
        c.rect(hx - 3, cy - 3, 2, 3, ICE);
        c.put(hx - 3, cy - 4, ICE_L);
        c.rect(hx, cy - 4, 2, 4, ICE_L);
        c.put(hx + 1, cy - 5, WHITE);
        c.rect(hx + 3, cy - 3, 2, 3, ICE);
        break;
      }
      case "goggles": {
        // Brass strap across forehead + twin cyan glowing lenses
        c.rect(hx - 4, head[1] - 2, 9, 2, LEATHER);
        c.rect(hx + 1, head[1] - 3, 3, 3, BRASS);
        c.put(hx + 2, head[1] - 2, CYAN);
        c.put(hx + 4, head[1] - 2, FLAME_L);
        break;
      }
      case "warlock_horns": {
        c.rect(hx - 4, cy + 1, 9, 3, VIOLET_D);
        // Left & right sweeping horns
        for (let k = 0; k < 5; k++) {
          c.put(hx - 3 - k, cy - k, k > 2 ? VIOLET_L : BONE);
          c.put(hx + 3 + k, cy - k, k > 2 ? VIOLET_L : BONE);
        }
        break;
      }
      case "sun_halo": {
        const bob = Math.sin(clock * 3.4) * 1.1;
        const hy = cy - 4 + bob;
        c.rect(hx - 4, hy, 9, 1, GOLD);
        c.put(hx - 5, hy + 1, GOLD_D);
        c.put(hx + 5, hy + 1, GOLD_D);
        c.put(hx, hy - 2, WHITE);
        c.put(hx, hy - 1, FLAME_L);
        break;
      }
      case "chrono_visor": {
        c.rect(hx - 3, head[1] - 2, 8, 2, BRASS);
        c.rect(hx + 1, head[1] - 2, 4, 1, CYAN);
        const orbX = hx + Math.cos(clock * 3.8) * 6;
        const orbY = cy - 2 + Math.sin(clock * 3.8) * 2;
        c.mote(orbX, orbY, CYAN, true);
        break;
      }
      case "alchemist_mask": {
        c.rect(hx - 3, head[1] - 2, 7, 3, LEATHER);
        c.put(hx + 2, head[1] - 1, BLOOD);
        // Pointed plague beak extending right
        c.rect(hx + 4, head[1] - 1, 3, 2, BONE);
        c.put(hx + 7, head[1], GOLD_D);
        break;
      }
      case "stag_antlers": {
        for (let s = 0; s < 5; s++) {
          c.put(hx - 2 - s, cy - s, s % 2 ? BARK : BARK_D);
          c.put(hx + 2 + s, cy - s, s % 2 ? BARK : BARK_D);
          if (s === 2) {
            c.put(hx - 3, cy - 4, MOSS);
            c.put(hx + 3, cy - 4, MOSS);
          }
        }
        c.mote(hx - 6, cy - 5, SPORE, false);
        c.mote(hx + 6, cy - 5, SPORE, false);
        break;
      }
      case "astral_circlet": {
        c.rect(hx - 4, cy + 1, 8, 1, MAGENTA);
        c.put(hx + 2, cy, GOLD);
        c.mote(hx + 2, cy - 1, WHITE, false);
        for (let b = 0; b < 3; b++) {
          const ang = clock * 3 + b * 2.1;
          c.mote(hx + Math.cos(ang) * 7, cy - 2 + Math.sin(ang) * 2, b === 0 ? MAGENTA : CYAN, false);
        }
        break;
      }
      case "dragon_crest": {
        c.rect(hx - 4, cy + 1, 9, 2, FLAME);
        c.put(hx + 2, cy + 1, FLAME_L);
        for (let d = 0; d < 5; d++) {
          c.put(hx - 2 - d, cy - d, d < 2 ? EMBER : GOLD);
          c.put(hx + 2 - Math.floor(d * 0.5), cy - d - 1, EMBER);
        }
        break;
      }
    }
  }

  // Weapon-hand Elemental Aura motes
  if (hasAura) {
    const hand = joints.handN ?? [10, -20, 0];
    const auraColors = {
      arcane: [CYAN, MAGENTA],
      flame: [FLAME_L, EMBER],
      frost: [WHITE, ICE],
      volt: [FLAME_L, GOLD],
      void: [VIOLET_L, MAGENTA],
    };
    const [cA, cB] = auraColors[cos.aura] ?? auraColors.arcane;
    for (let k = 0; k < 4; k++) {
      const a = clock * 4.5 + (k * Math.PI) / 2;
      const rise = cos.aura === "flame" ? -((clock * 10 + k * 3) % 8) : Math.sin(a) * 4.5;
      const mx = hand[0] + Math.cos(a) * 5.5;
      const my = hand[1] + rise;
      c.mote(mx, my, k % 2 === 0 ? cA : cB, k === 0);
    }
  }

  // Golden/Chromatic orbiting shimmer when Chroma Overdrive is at 100%!
  if (overdriveReady) {
    const chest = joints.chest ?? [0, -24, 0];
    for (let i = 0; i < 6; i++) {
      const a = clock * 5.5 + (i * Math.PI) / 3;
      const ox = chest[0] + Math.cos(a) * 12;
      const oy = chest[1] - 4 + Math.sin(a * 1.4) * 10 - (Math.sin(clock * 8 + i) > 0 ? 1 : 0);
      c.mote(ox, oy, i % 2 === 0 ? GOLD : MAGENTA, i % 3 === 0);
    }
  }

  c.flush();
}
