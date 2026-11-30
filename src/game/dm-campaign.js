// Dungeon Master (DM) Campaign Engine: 3-to-5 Room Mini-Dungeon builder & compiler.

import { STARTER_RECIPES, normalizeRecipe } from "../engine/recipe.js";

const VALID_BACKDROPS = new Set(["ground", "sky", "dark", "light"]);
const VALID_HAZARDS = new Set(["none", "toxic_puddle", "fire_ring", "ice_spikes"]);
const VALID_STATS = new Set(["str", "dex", "int", "wis", "con", "cha"]);

export function createDefaultDmRoom(index = 0) {
  const presets = [
    {
      title: "Ashen Gatehouse",
      backdrop: "ground",
      weather: "weather/fireflies",
      startingHazard: "none",
      enemyName: "Oathbreaker Captain",
      enemyHp: 175,
      enemyTint: "#ff5a50",
      enemyWeapon: "sword",
      enemyMoveRecipe: structuredClone(STARTER_RECIPES[0]),
      phase2Enabled: false,
      campfire: {
        title: "Fractured Waystone",
        story: "Runes flicker inside the shattered gatestone. Study the inscription or tend your wounds by the brazier.",
        stat: "int",
        dc: 12,
      },
    },
    {
      title: "Mirroring Vault",
      backdrop: "dark",
      weather: "weather/storm",
      startingHazard: "toxic_puddle",
      enemyName: "Volt Harbinger",
      enemyHp: 225,
      enemyTint: "#ffd23c",
      enemyWeapon: "scythe",
      enemyMoveRecipe: structuredClone(STARTER_RECIPES[2]),
      phase2Enabled: false,
      campfire: {
        title: "Static Altar",
        story: "Crackling coils hum before a locked reliquary. Discharge the glyph safely to gain an edge ahead.",
        stat: "dex",
        dc: 13,
      },
    },
    {
      title: "Starforged Sanctum",
      backdrop: "sky",
      weather: "weather/aurora",
      startingHazard: "fire_ring",
      enemyName: "Archon Starforged",
      enemyHp: 310,
      enemyTint: "#f53cd1",
      enemyWeapon: "hammer",
      enemyMoveRecipe: structuredClone(STARTER_RECIPES[5]),
      phase2Enabled: true,
      campfire: {
        title: "Astral Oasis",
        story: "A fountain of liquid starlight restores those with steady resolve before the final ascent.",
        stat: "wis",
        dc: 12,
      },
    },
  ];
  return presets[index % presets.length];
}

export function createDefaultDmCampaign() {
  return {
    title: "Citadel of the Starforged",
    author: "Dungeon Master",
    rooms: [createDefaultDmRoom(0), createDefaultDmRoom(1), createDefaultDmRoom(2)],
  };
}

export function normalizeDmCampaign(raw = {}) {
  const fallback = createDefaultDmCampaign();
  const rawRooms = Array.isArray(raw.rooms) ? raw.rooms : fallback.rooms;
  const clampedCount = Math.min(5, Math.max(3, rawRooms.length || 3));
  const rooms = [];

  for (let i = 0; i < clampedCount; i++) {
    const src = rawRooms[i] ?? createDefaultDmRoom(i);
    const def = createDefaultDmRoom(i);
    const hp = Number(src.enemyHp);
    const dc = Number(src.campfire?.dc);
    const move = normalizeRecipe(src.enemyMoveRecipe ?? def.enemyMoveRecipe);
    const stat = VALID_STATS.has(src.campfire?.stat) ? src.campfire.stat : def.campfire.stat;

    rooms.push({
      title: String(src.title || def.title).slice(0, 40),
      backdrop: VALID_BACKDROPS.has(src.backdrop) ? src.backdrop : def.backdrop,
      weather: typeof src.weather === "string" && src.weather ? src.weather : def.weather,
      startingHazard: VALID_HAZARDS.has(src.startingHazard) ? src.startingHazard : def.startingHazard,
      enemyName: String(src.enemyName || def.enemyName).slice(0, 36),
      enemyHp: Number.isFinite(hp) ? Math.min(500, Math.max(80, Math.round(hp))) : def.enemyHp,
      enemyTint: typeof src.enemyTint === "string" && /^#[0-9a-f]{6}$/i.test(src.enemyTint) ? src.enemyTint : def.enemyTint,
      enemyWeapon: String(src.enemyWeapon || move.weapon || def.enemyWeapon),
      enemyMoveRecipe: move,
      phase2Enabled: Boolean(src.phase2Enabled),
      campfire: {
        title: String(src.campfire?.title || def.campfire.title).slice(0, 42),
        story: String(src.campfire?.story || def.campfire.story).slice(0, 220),
        stat,
        dc: Number.isFinite(dc) ? Math.min(20, Math.max(6, Math.round(dc))) : def.campfire.dc,
      },
    });
  }

  return {
    title: String(raw.title || fallback.title).slice(0, 42),
    author: String(raw.author || fallback.author).slice(0, 32),
    rooms,
  };
}

export function compileDmCampaignToFloors(rawCampaign) {
  const campaign = normalizeDmCampaign(rawCampaign);
  const twoHandedSet = new Set(["greatsword", "scythe", "hammer", "spear"]);

  const floors = campaign.rooms.map((room, idx) => {
    const primaryMove = normalizeRecipe(room.enemyMoveRecipe);
    const secondaryMove = normalizeRecipe({
      id: `dm/fallback-${idx}`,
      name: "Hex Ray",
      stance: "spell_hurl",
      weapon: "none",
      palette: "shadow",
      windup: { fxId: "shadow/hex-sigil", duration: 0.48 },
      delivery: { fxId: "arcane/arcane-beam", duration: 0.45, trajectory: "beam", offsetY: -22 },
      impact: { fxId: "shadow/dark-explosion", duration: 0.9 },
      hit: { stop: 0.14, shake: 0.25, amp: 3, push: 2.5, straw: 20, skin: "shadow" },
    });

    const enemy = {
      name: room.enemyName,
      maxHp: room.enemyHp,
      tint: room.enemyTint,
      weapon: room.enemyWeapon,
      twoHanded: twoHandedSet.has(room.enemyWeapon),
      critters: idx === campaign.rooms.length - 1 ? [{ id: "critters/flying-skull", x: 268, y: 136, flip: true }] : [],
      moves: [primaryMove, secondaryMove],
    };

    if (room.startingHazard && room.startingHazard !== "none") {
      enemy.startingHazard = { id: room.startingHazard, x: 268, owner: "enemy" };
    }

    if (room.phase2Enabled) {
      enemy.phase2 = {
        name: `${room.enemyName} — Awakened`,
        tint: "#f53cd1",
        weapon: "scythe",
        twoHanded: true,
        weather: "weather/storm",
        transitionFx: "transitions/glitch-wipe",
        summonFx: "spawn/summon-rise",
        summonCritters: [{ id: "critters/eyeball", x: 254, y: 130, flip: true }],
        hazardId: "fire_ring",
        battleCry: `${room.enemyName} unleashes Phase II!`,
        bonusMoves: [
          normalizeRecipe({
            id: `dm/phase2-${idx}`,
            name: "Eclipse Overdrive",
            stance: "scythe_reap",
            weapon: "scythe",
            twoHanded: true,
            palette: "void",
            dashDist: 42,
            windup: { fxId: "shadow/hex-sigil", duration: 0.44 },
            delivery: { fxId: "melee/scythe-reap", duration: 0.42, trajectory: "melee_local", offsetY: 0 },
            impact: { fxId: "shadow/eclipse", duration: 1.0 },
            hit: { stop: 0.18, shake: 0.34, amp: 4, push: -2.6, straw: 28, skin: "shadow" },
          }),
        ],
      };
    }

    return {
      floor: idx + 1,
      nodeType: idx === campaign.rooms.length - 1 ? "boss" : "combat",
      title: room.title,
      backdrop: room.backdrop,
      weather: room.weather,
      enemy,
    };
  });

  const customCampfires = campaign.rooms.map((room) => {
    const statUp = room.campfire.stat.toUpperCase();
    return {
      id: `dm_enc_${room.title.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
      title: room.campfire.title,
      story: room.campfire.story,
      choices: [
        {
          id: "primary",
          label: `Channel ${statUp} (${room.campfire.stat.toUpperCase()})`,
          stat: room.campfire.stat,
          dc: room.campfire.dc,
          successText: `Triumph! You gain +1 ${statUp} and Advantage on your next d20 attack!`,
          failText: "The trap backfires (-16 HP)!",
          reward: { bonusStat: room.campfire.stat, advantageNext: true },
          penalty: { damageHp: 16 },
        },
        {
          id: "rest",
          label: "Rest by the Campfire",
          stat: "wis",
          dc: 10,
          successText: "Calm meditation restores +32 HP.",
          failText: "Brief rest restores +15 HP.",
          reward: { healHp: 32 },
          penalty: { healHp: 15 },
        },
      ],
    };
  });

  return {
    campaignTitle: campaign.title,
    floors,
    customCampfires,
  };
}
