// Persistent Hero Profile & Game Settings store (localStorage with safe fallback for Node/private browsing).

export const STORAGE_KEY = "chromaforge_state_v2";

export const TRANSITION_STYLES = [
  { id: "transitions/diamond-wipe", label: "Diamond Wipe" },
  { id: "transitions/slash-wipe", label: "Slash Wipe" },
  { id: "transitions/burn-away", label: "Burn Away" },
  { id: "transitions/crt-off", label: "CRT Power Off" },
  { id: "transitions/glitch-wipe", label: "Glitch Wipe" },
  { id: "transitions/star-iris", label: "Star Iris" },
  { id: "transitions/pixel-dissolve", label: "Pixel Dissolve" },
  { id: "transitions/iris", label: "Iris Aperture" },
];

export const DEFAULT_SETTINGS = {
  volume: 0.7,
  muted: false,
  musicVolume: 0.42,
  musicMuted: false,
  audioMode: "synth",
  combatPacing: "realtime",
  reducedMotion: false,
  transitionStyle: "transitions/diamond-wipe",
  crtScanlines: false,
  defaultBackdrop: "ground",
};

export function createDefaultHeroProfile() {
  return {
    name: "Kaelen",
    classId: "spellblade",
    tint: "#4ce8d8",
    weapon: "sword",
    twoHanded: false,
    familiarId: "wisp",
    level: 1,
    bonusPoints: 6,
    stats: { str: 12, dex: 12, int: 13, wis: 10, con: 12, cha: 10 },
    gold: 30,
  };
}

export function loadAppState() {
  const fallback = {
    settings: { ...DEFAULT_SETTINGS },
    heroProfile: createDefaultHeroProfile(),
  };
  if (typeof localStorage === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
      heroProfile: {
        ...createDefaultHeroProfile(),
        ...(parsed.heroProfile ?? {}),
        stats: {
          ...createDefaultHeroProfile().stats,
          ...(parsed.heroProfile?.stats ?? {}),
        },
      },
    };
  } catch {
    return fallback;
  }
}

export function saveAppState(state) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function resetAppState() {
  const fresh = {
    settings: { ...DEFAULT_SETTINGS },
    heroProfile: createDefaultHeroProfile(),
  };
  saveAppState(fresh);
  return fresh;
}
