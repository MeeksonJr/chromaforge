// Zero-dependency ZzFX-compatible procedural audio synthesizer + pure-JS RIFF .wav exporter.
// Derives deterministic Charge, Release, and Impact SFX from MoveRecipe physics and palette metadata.
// ZzFX sound generation math inspired by Frank Force's MIT-licensed ZzFX (KilledByAPixel/ZzFX).

import { normalizeRecipe } from "./recipe.js";

export const SAMPLE_RATE = 44100;

/**
 * Generates a mono Float32Array PCM buffer using ZzFX 20-parameter synthesis.
 */
export function zzfxGenerate(
  volume = 1,
  randomness = 0.05,
  frequency = 220,
  attack = 0,
  sustain = 0,
  release = 0.1,
  shape = 0,
  shapeCurve = 1,
  slide = 0,
  deltaSlide = 0,
  pitchJump = 0,
  pitchJumpTime = 0,
  repeatTime = 0,
  noise = 0,
  modulation = 0,
  bitCrush = 0,
  delay = 0,
  sustainVolume = 1,
  decay = 0,
  tremolo = 0
) {
  const PI2 = Math.PI * 2;
  const sign = (v) => (v > 0 ? 1 : -1);
  let startSlide = (slide *= (500 * PI2) / SAMPLE_RATE / SAMPLE_RATE);
  let startFrequency = (frequency *= ((1 + randomness * 0) * PI2) / SAMPLE_RATE); // deterministic when randomness=0
  void randomness;
  let b = [];
  let t = 0;
  let tm = 0;
  let i = 0;
  let j = 1;
  let r = 0;
  let c = 0;
  let s = 0;
  let f;
  let length;

  const atk = attack * SAMPLE_RATE + 9;
  const dec = decay * SAMPLE_RATE;
  const sus = sustain * SAMPLE_RATE;
  const rel = release * SAMPLE_RATE;
  const dly = delay * SAMPLE_RATE;
  deltaSlide *= (500 * PI2) / SAMPLE_RATE ** 3;
  modulation *= PI2 / SAMPLE_RATE;
  pitchJump *= PI2 / SAMPLE_RATE;
  pitchJumpTime *= SAMPLE_RATE;
  repeatTime = (repeatTime * SAMPLE_RATE) | 0;

  length = (atk + dec + sus + rel + dly) | 0;
  b = new Float32Array(Math.max(1, length));

  // Deterministic pseudo-noise generator
  let noiseSeed = 1337;
  const nextRand = () => {
    noiseSeed = (noiseSeed * 1664525 + 1013904223) >>> 0;
    return noiseSeed / 4294967296;
  };

  for (; i < length; b[i++] = s) {
    if (!(++c % ((bitCrush * 100) | 0))) {
      s = shape
        ? shape > 1
          ? shape > 2
            ? shape > 3
              ? Math.sin((t % PI2) ** 3)
              : Math.max(Math.min(Math.tan(t), 1), -1)
            : 1 - (((((2 * t) / PI2) % 2) + 2) % 2)
          : 1 - 4 * Math.abs(Math.round(t / PI2) - t / PI2)
        : Math.sin(t);

      s =
        (repeatTime ? 1 - tremolo + tremolo * Math.sin((PI2 * i) / repeatTime) : 1) *
        sign(s) *
        Math.abs(s) ** shapeCurve *
        volume *
        0.3 *
        (i < atk
          ? i / atk
          : i < atk + dec
            ? 1 - ((i - atk) / dec) * (1 - sustainVolume)
            : i < atk + dec + sus
              ? sustainVolume
              : i < length - dly
                ? ((length - i - dly) / rel) * sustainVolume
                : 0);

      s = dly ? s / 2 + (dly > i ? 0 : ((i < length - dly ? 1 : (length - i) / dly) * b[(i - dly) | 0]) / 2) : s;
    }

    f = (frequency += slide += deltaSlide) * Math.cos(modulation * tm++);
    t += f - f * noise * (1 - (Math.sin(i) + 1) * 1e9 % 2);
    if (noise > 0) {
      t += f * noise * (nextRand() * 2 - 1) * 0.25;
    }

    if (j && ++j > pitchJumpTime) {
      frequency += pitchJump;
      startFrequency += pitchJump;
      j = 0;
    }

    if (repeatTime && !(++r % repeatTime)) {
      frequency = startFrequency;
      slide = startSlide;
      j = j || 1;
    }
  }
  return b;
}

const ELEMENT_SONICS = {
  fire:     { baseFreq: 180, shape: 2, mod: 14, noise: 0.65, crush: 0.2, pitchJump: -40 },
  ice:      { baseFreq: 640, shape: 0, mod: 28, noise: 0.15, crush: 0.0, pitchJump: 180 },
  electric: { baseFreq: 420, shape: 1, mod: 65, noise: 0.45, crush: 0.4, pitchJump: 120 },
  poison:   { baseFreq: 210, shape: 3, mod: 18, noise: 0.35, crush: 0.3, pitchJump: -60 },
  shadow:   { baseFreq: 130, shape: 3, mod: 22, noise: 0.50, crush: 0.5, pitchJump: -90 },
  holy:     { baseFreq: 520, shape: 0, mod: 8,  noise: 0.05, crush: 0.0, pitchJump: 220 },
  arcane:   { baseFreq: 390, shape: 0, mod: 36, noise: 0.18, crush: 0.1, pitchJump: 150 },
  water:    { baseFreq: 310, shape: 0, mod: 16, noise: 0.25, crush: 0.05, pitchJump: 95 },
  physical: { baseFreq: 160, shape: 2, mod: 8,  noise: 0.55, crush: 0.25, pitchJump: -70 },
};

// Layered Fighting Foley, D&D Dice, Deckbuilder & UI ZzFX Presets (zero external audio files)
export const FOLEY_PRESETS = {
  sword_slash:       [0.65, 0, 320, 0.01, 0.02, 0.12, 2, 1.4, -18, 0, 0, 0, 0, 0.7, 0, 0.15, 0, 0.8, 0.02, 0],
  heavy_impact:      [0.90, 0, 95,  0.005, 0.04, 0.22, 3, 1.9, -6, -0.5, 0, 0, 0, 0.9, 10, 0.4, 0.04, 0.6, 0.06, 0],
  bow_twang:         [0.55, 0, 460, 0.005, 0.02, 0.14, 1, 0.9, 6, 0, 110, 0.04, 0, 0.15, 18, 0, 0, 0.75, 0.03, 0],
  shield_block:      [0.75, 0, 540, 0.005, 0.02, 0.16, 1, 1.5, -2, 0, -140, 0.03, 0, 0.35, 30, 0.2, 0.04, 0.7, 0.04, 0],
  interrupt_crit:    [0.85, 0, 620, 0.005, 0.05, 0.22, 0, 1.2, 8, 0, 260, 0.04, 0, 0.2, 45, 0.1, 0.05, 0.9, 0.04, 0],
  dice_roll:         [0.45, 0, 480, 0.005, 0.02, 0.09, 1, 1.1, 0, 0, 120, 0.02, 0.05, 0.25, 0, 0.2, 0, 0.8, 0.02, 0],
  nat20_fanfare:     [0.80, 0, 523, 0.01, 0.08, 0.28, 0, 1.0, 2, 0, 261, 0.09, 0, 0.05, 10, 0, 0.05, 0.85, 0.05, 0],
  nat1_fumble:       [0.75, 0, 190, 0.01, 0.06, 0.28, 2, 1.6, -9, -0.2, -70, 0.08, 0, 0.45, 12, 0.35, 0, 0.65, 0.06, 0],
  card_draw:         [0.40, 0, 720, 0.005, 0.01, 0.06, 0, 0.8, 12, 0, 0, 0, 0, 0.4, 0, 0, 0, 0.7, 0.01, 0],
  card_play:         [0.60, 0, 410, 0.01, 0.04, 0.15, 0, 1.1, 5, 0, 190, 0.04, 0, 0.1, 24, 0, 0.03, 0.85, 0.03, 0],
  booster_open:      [0.75, 0, 380, 0.02, 0.10, 0.32, 0, 1.2, 7, 0.2, 240, 0.08, 0.1, 0.15, 20, 0, 0.06, 0.85, 0.06, 0.2],
  transition_whoosh: [0.35, 0, 260, 0.02, 0.04, 0.16, 0, 1.0, 9, 0, 0, 0, 0, 0.55, 8, 0, 0.02, 0.6, 0.03, 0],
  victory_fanfare:   [0.80, 0, 440, 0.01, 0.12, 0.35, 0, 1.1, 3, 0, 220, 0.11, 0, 0.05, 12, 0, 0.08, 0.9, 0.06, 0],
  defeat_sting:      [0.70, 0, 220, 0.02, 0.10, 0.38, 2, 1.5, -5, -0.1, -90, 0.12, 0, 0.3, 6, 0.2, 0.05, 0.6, 0.08, 0],
};

/**
 * Derives 3 synchronized ZzFX sound parameter arrays (windup, release, impact) from a MoveRecipe.
 */
export function deriveRecipeSoundParams(rawRecipe) {
  const r = normalizeRecipe(rawRecipe);
  const s = ELEMENT_SONICS[r.element] ?? ELEMENT_SONICS.physical;
  const ampScale = Math.max(0.6, Math.min(1.4, 0.7 + r.hit.amp * 0.15));

  const windup = [
    0.45, 0, s.baseFreq * 0.75, 0.04, Math.min(0.25, r.windup.duration * 0.45), 0.14,
    s.shape, 1.1, 4.5, 0, s.pitchJump * 0.5, 0.08, 0, s.noise * 0.3, s.mod * 0.6, 0, 0.04, 0.7, 0.05, 0.2,
  ];
  const release = [
    0.65, 0, s.baseFreq * 1.25, 0.01, 0.06, 0.16,
    s.shape, 1.3, -3.5, 0, 0, 0, 0, s.noise * 0.5, s.mod * 0.8, s.crush * 0.5, 0.02, 0.8, 0.04, 0,
  ];
  const impact = [
    Math.min(1.0, 0.75 * ampScale), 0, Math.max(65, s.baseFreq * 0.55), 0.005, 0.05, 0.18 + r.hit.stop * 0.8,
    s.shape, 1.8, -5.0, -0.4, s.pitchJump * 0.3, 0.04, 0, Math.min(1, s.noise + 0.3), s.mod * 0.4, s.crush + 0.25, 0.06, 0.6, 0.08, 0,
  ];

  return { windup, release, impact };
}

/**
 * Mixes windup, release, and impact cues into a single timeline-aligned mono Float32Array.
 */
export function renderMoveAudioBuffer(rawRecipe, timing) {
  const r = normalizeRecipe(rawRecipe);
  const { windup, release, impact } = deriveRecipeSoundParams(r);
  const releaseAt = timing?.releaseT ?? 0.3;
  const hitAt = timing?.hitT ?? 0.65;
  const totalSec = Math.max(timing?.duration ?? 1.4, hitAt + 0.45);

  const wBuf = r.windup.enabled ? zzfxGenerate(...windup) : new Float32Array(0);
  const rBuf = r.delivery.enabled ? zzfxGenerate(...release) : new Float32Array(0);
  const iBuf = zzfxGenerate(...impact);

  const len = Math.max(
    Math.ceil(totalSec * SAMPLE_RATE),
    Math.ceil(releaseAt * SAMPLE_RATE) + rBuf.length,
    Math.ceil(hitAt * SAMPLE_RATE) + iBuf.length
  );
  const mix = new Float32Array(len);

  const overlay = (src, offsetSec) => {
    const start = Math.max(0, Math.round(offsetSec * SAMPLE_RATE));
    for (let i = 0; i < src.length && start + i < mix.length; i++) {
      mix[start + i] = Math.max(-1, Math.min(1, mix[start + i] + src[i]));
    }
  };

  overlay(wBuf, 0.02);
  overlay(rBuf, releaseAt);
  overlay(iBuf, hitAt);
  return mix;
}

/**
 * Encodes a mono Float32Array (-1..1) into a standard 16-bit PCM RIFF .wav Uint8Array.
 */
export function encodeWAV(samples, sampleRate = SAMPLE_RATE) {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);

  const writeStr = (off, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Uint8Array(buf);
}

/**
 * Live WebAudio player (safe no-op in headless Node or muted state).
 */
export class AudioBridge {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 0.7;
    this.mode = "synth"; // "synth" | "cc0_pack"
    this.cc0Buffers = new Map();
    this.cc0Loading = new Map();
  }

  setMode(mode = "synth") {
    this.mode = mode === "cc0_pack" ? "cc0_pack" : "synth";
    if (this.mode === "cc0_pack" && this.ctx && typeof fetch === "function") {
      this.preloadPack();
    }
  }

  preloadPack(names = Object.keys(FOLEY_PRESETS)) {
    for (const name of names) {
      this.preloadCc0Sound(name);
    }
  }

  preloadCc0Sound(presetName) {
    if (!this.ctx || typeof fetch !== "function" || this.cc0Buffers.has(presetName) || this.cc0Loading.has(presetName)) {
      return this.cc0Loading.get(presetName) ?? null;
    }
    const p = fetch(`/audio/cc0/${presetName}.wav`)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((ab) => (ab && this.ctx ? this.ctx.decodeAudioData(ab.slice(0)) : null))
      .then((decoded) => {
        if (decoded) this.cc0Buffers.set(presetName, decoded);
        return decoded;
      })
      .catch(() => null)
      .finally(() => this.cc0Loading.delete(presetName));
    this.cc0Loading.set(presetName, p);
    return p;
  }

  _playBuffer(buffer) {
    const ctx = this.ensureContext();
    if (!ctx || !buffer || this.muted) return false;
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = this.volume;
    src.buffer = buffer;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start();
    return true;
  }

  ensureContext() {
    if (this.muted || typeof window === "undefined") return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!this.ctx) this.ctx = new AC();
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  getContext() {
    return this.ctx;
  }

  /**
   * Unlocks WebAudio on iOS Safari / mobile browsers inside a user tap/pointer gesture.
   */
  unlock() {
    if (typeof window === "undefined") return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) this.ctx = new AC();
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    try {
      const buf = this.ctx.createBuffer(1, 1, SAMPLE_RATE);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // Ignore if AudioContext cannot start yet
    }
  }

  playParams(params) {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const samples = zzfxGenerate(...params);
    const buffer = ctx.createBuffer(1, samples.length, SAMPLE_RATE);
    buffer.getChannelData(0).set(samples);
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = this.volume;
    src.buffer = buffer;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  playCue(recipe, cueName) {
    const p = deriveRecipeSoundParams(recipe);
    if (p[cueName]) this.playParams(p[cueName]);
  }

  playFoley(presetName) {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    if (this.mode === "cc0_pack") {
      const cached = this.cc0Buffers.get(presetName);
      if (cached && this._playBuffer(cached)) return;
      // Trigger async preload for subsequent hits and immediately play synth fallback so tap never feels silent
      this.preloadCc0Sound(presetName);
    }
    const params = FOLEY_PRESETS[presetName];
    if (params) this.playParams(params);
  }

  playWholeMove(recipe, timing) {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    const samples = renderMoveAudioBuffer(recipe, timing);
    const buffer = ctx.createBuffer(1, samples.length, SAMPLE_RATE);
    buffer.getChannelData(0).set(samples);
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = this.volume;
    src.buffer = buffer;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }
}
