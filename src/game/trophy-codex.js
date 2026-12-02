// Chronicles Hall of Fame & Trophy Codex (localStorage persistence + 8 PixelFX achievements).

export const CHRONICLES_STORAGE_KEY = "chromaforge_chronicles_v1";

export const TROPHY_CATALOG = [
  {
    id: "first_blood",
    name: "First Blood",
    desc: "Win your first tactical duel in the Shimmering Gauntlet.",
    icon: "⚔",
    fxId: "melee/sword-slash",
    check: (s) => s.totalVictories >= 1,
  },
  {
    id: "counter_master",
    name: "Counter-Master",
    desc: "Interrupt an enemy's wind-up telegraph with a faster strike.",
    icon: "⚡",
    fxId: "impacts/crit-hit",
    check: (s) => s.interrupts >= 1,
  },
  {
    id: "hazard_tactician",
    name: "Hazard Tactician",
    desc: "Knock an enemy into a deployed Floor Hazard for a HAZARD SLAM!",
    icon: "☠",
    fxId: "nature/toxic-puddle",
    check: (s) => s.hazardSlams >= 1,
  },
  {
    id: "natural_twenty",
    name: "Natural Twenty",
    desc: "Roll a critical Nat 20 on a live combat d20 attack.",
    icon: "🎲",
    fxId: "holy/sunburst",
    check: (s) => s.nat20Count >= 1,
  },
  {
    id: "familiar_bond",
    name: "Familiar Bond",
    desc: "Summon a CHA-scaled critters/* companion onto the battlefield.",
    icon: "🦇",
    fxId: "critters/wisp",
    check: (s) => s.familiarsSummoned >= 1,
  },
  {
    id: "void_vanquisher",
    name: "Void Vanquisher",
    desc: "Defeat an awakened Phase II Boss.",
    icon: "🌑",
    fxId: "shadow/eclipse",
    check: (s) => s.bossesDefeated >= 1,
  },
  {
    id: "daily_champion",
    name: "Daily Champion",
    desc: "Claim victory inside a deterministic YYYYMMDD Daily Seed Run.",
    icon: "📅",
    fxId: "pickups/gem-spin",
    check: (s) => Array.isArray(s.dailyClears) && s.dailyClears.length >= 1,
  },
  {
    id: "dungeon_architect",
    name: "Dungeon Architect",
    desc: "Playtest or share a custom adventure from the DM Campaign Studio.",
    icon: "📜",
    fxId: "spawn/spawn-portal",
    check: (s) => s.campaignsAuthored >= 1,
  },
  {
    id: "overdrive_unleashed",
    name: "Chroma Overdrive",
    desc: "Charge Overdrive to 100% and unleash a Class Ultimate finisher.",
    icon: "💥",
    fxId: "holy/sunburst",
    check: (s) => (s.overdrivesCast ?? 0) >= 1,
  },
  {
    id: "relic_collector",
    name: "Relic Curate",
    desc: "Unlock 5 or more Mythic Relics across Campaign or Forge drops.",
    icon: "🏺",
    fxId: "pickups/coin-spin",
    check: (s) => (s.relicsUnlocked ?? 3) >= 5,
  },
];

export function createDefaultChronicles() {
  return {
    totalVictories: 0,
    highestHit: 0,
    interrupts: 0,
    hazardSlams: 0,
    nat20Count: 0,
    familiarsSummoned: 0,
    bossesDefeated: 0,
    campaignsAuthored: 0,
    overdrivesCast: 0,
    relicsUnlocked: 3,
    dailyClears: [],
    unlockedTrophies: [],
  };
}

export function loadChronicles() {
  const def = createDefaultChronicles();
  if (typeof localStorage === "undefined") return def;
  try {
    const raw = localStorage.getItem(CHRONICLES_STORAGE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw);
    return {
      ...def,
      ...(parsed ?? {}),
      dailyClears: Array.isArray(parsed?.dailyClears) ? parsed.dailyClears : [],
      unlockedTrophies: Array.isArray(parsed?.unlockedTrophies) ? parsed.unlockedTrophies : [],
    };
  } catch {
    return def;
  }
}

export function saveChronicles(state) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(CHRONICLES_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota / private browsing errors
  }
}

export function recordChronicleEvent(state, eventName, payload = {}) {
  const next = state ?? createDefaultChronicles();
  if (!Array.isArray(next.dailyClears)) next.dailyClears = [];
  if (!Array.isArray(next.unlockedTrophies)) next.unlockedTrophies = [];

  if (eventName === "victory") {
    next.totalVictories++;
    if ((payload?.bossPhase ?? 1) >= 2) next.bossesDefeated++;
  } else if (eventName === "interrupt") {
    next.interrupts++;
  } else if (eventName === "hazard_slam") {
    next.hazardSlams++;
  } else if (eventName === "nat20") {
    next.nat20Count++;
  } else if (eventName === "familiar_summon") {
    next.familiarsSummoned++;
  } else if (eventName === "boss_defeat") {
    next.bossesDefeated++;
  } else if (eventName === "dm_campaign") {
    next.campaignsAuthored++;
  } else if (eventName === "overdrive") {
    next.overdrivesCast = (next.overdrivesCast ?? 0) + 1;
  } else if (eventName === "relic_unlock") {
    const cnt = Number(payload?.count ?? (next.relicsUnlocked ?? 3) + 1);
    if (cnt > (next.relicsUnlocked ?? 3)) next.relicsUnlocked = cnt;
  } else if (eventName === "daily_win") {
    const label = payload?.label || "daily";
    if (!next.dailyClears.includes(label)) next.dailyClears.push(label);
  } else if (eventName === "hit_damage") {
    const dmg = Number(payload?.dmg ?? 0);
    if (dmg > next.highestHit) next.highestHit = dmg;
  }

  const newlyUnlocked = [];
  for (const t of TROPHY_CATALOG) {
    if (!next.unlockedTrophies.includes(t.id) && t.check(next)) {
      next.unlockedTrophies.push(t.id);
      newlyUnlocked.push(t);
    }
  }

  return { state: next, newlyUnlocked };
}
