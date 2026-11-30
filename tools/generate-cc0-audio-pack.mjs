#!/usr/bin/env node
// Generates an optional CC0 1.0 Public Domain Acoustic RPG & Impact Foley WAV pack in public/audio/cc0/
// Uses physical modeling, modal resonance, Karplus-Strong plucked strings, and filtered percussion.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const SR = 22050;
const OUT_DIR = join(process.cwd(), "public", "audio", "cc0");

function clamp(v) {
  return Math.max(-1, Math.min(1, v));
}

function encodeWav22k(samples) {
  const n = samples.length;
  const dataSize = n * 2;
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);
  const writeStr = (off, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SR, true);
  view.setUint32(28, SR * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  let off = 44;
  for (let i = 0; i < n; i++) {
    const s = clamp(samples[i]);
    view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    off += 2;
  }
  return new Uint8Array(buf);
}

function seededRand(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function modalClang(dur, partials, seed = 11) {
  const n = Math.floor(SR * dur);
  const out = new Float32Array(n);
  const rng = seededRand(seed);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let sum = 0;
    for (const [f, amp, decay] of partials) {
      sum += Math.sin(Math.PI * 2 * f * t) * amp * Math.exp(-decay * t);
    }
    const transient = t < 0.015 ? (rng() * 2 - 1) * (1 - t / 0.015) * 0.35 : 0;
    out[i] = clamp((sum + transient) * 0.72);
  }
  return out;
}

function noteChord(dur, notes, attack = 0.015, stepGap = 0.07) {
  const n = Math.floor(SR * dur);
  const out = new Float32Array(n);
  notes.forEach((freq, idx) => {
    const start = Math.floor(idx * stepGap * SR);
    for (let i = start; i < n; i++) {
      const t = (i - start) / SR;
      const env = Math.min(1, t / attack) * Math.exp(-3.4 * t);
      const body =
        0.58 * Math.sin(Math.PI * 2 * freq * t) +
        0.26 * Math.sin(Math.PI * 2 * freq * 2 * t) +
        0.12 * Math.sin(Math.PI * 2 * freq * 3 * t);
      out[i] = clamp(out[i] + body * env * 0.42);
    }
  });
  return out;
}

function karplusPluck(dur, freq, seed = 17) {
  const n = Math.floor(SR * dur);
  const period = Math.max(8, Math.round(SR / freq));
  const ring = new Float32Array(period);
  const rng = seededRand(seed);
  for (let i = 0; i < period; i++) ring[i] = rng() * 2 - 1;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const idx = i % period;
    const next = ring[(idx + 1) % period];
    const sample = 0.496 * (ring[idx] + next);
    ring[idx] = sample;
    const t = i / SR;
    out[i] = clamp(sample * Math.exp(-2.8 * t) * 0.8);
  }
  return out;
}

function buildFoleySamples() {
  const rng1 = seededRand(101);
  // 1. sword_slash: crisp air swoosh + steel blade harmonic tail
  const sword = modalClang(0.32, [[1840, 0.25, 16], [2790, 0.16, 20], [4120, 0.1, 24]], 5);
  let lp = 0;
  for (let i = 0; i < sword.length; i++) {
    const t = i / SR;
    const env = Math.sin(Math.PI * Math.min(1, t / 0.22));
    lp += ((rng1() * 2 - 1) - lp) * (t < 0.08 ? 0.35 : 0.12);
    sword[i] = clamp(sword[i] * 0.55 + lp * env * 0.75);
  }

  // 2. heavy_impact: acoustic taiko sub-thump + wooden body crack
  const heavy = new Float32Array(Math.floor(SR * 0.4));
  let phase = 0;
  let hp = 0;
  for (let i = 0; i < heavy.length; i++) {
    const t = i / SR;
    const freq = 38 + 85 * Math.exp(-22 * t);
    phase += (Math.PI * 2 * freq) / SR;
    const sub = Math.sin(phase) * Math.exp(-7.5 * t) * 0.8;
    const rawN = rng1() * 2 - 1;
    hp += (rawN - hp) * 0.25;
    const crack = hp * Math.exp(-34 * t) * 0.55;
    heavy[i] = clamp(sub + crack);
  }

  // 3. bow_twang: Karplus-Strong plucked bowstring
  const bow = karplusPluck(0.36, 196, 29);

  // 4. shield_block: bronze shield resonant clang
  const shield = modalClang(0.45, [[620, 0.45, 9], [985, 0.32, 11], [1540, 0.22, 14], [2410, 0.12, 19]], 41);

  // 5. interrupt_crit: crystalline chime chord
  const interrupt = noteChord(0.45, [784, 1046.5, 1318.5, 1568], 0.008, 0.025);

  // 6. dice_roll: staggered wooden dice clacks
  const dice = new Float32Array(Math.floor(SR * 0.38));
  [0.0, 0.075, 0.145, 0.23].forEach((offset, k) => {
    const start = Math.floor(offset * SR);
    for (let i = start; i < dice.length; i++) {
      const t = (i - start) / SR;
      const clack = Math.sin(Math.PI * 2 * (760 + k * 90) * t) * Math.exp(-65 * t) * 0.45;
      dice[i] = clamp(dice[i] + clack);
    }
  });

  // 7. nat20_fanfare: bright brass/bell major arpeggio
  const nat20 = noteChord(0.68, [523.25, 659.25, 783.99, 1046.5], 0.012, 0.065);

  // 8. nat1_fumble: low muted horn descending minor second
  const nat1 = noteChord(0.55, [220, 196, 146.83], 0.02, 0.11);

  // 9. card_draw: parchment whoosh & snap
  const cardDraw = new Float32Array(Math.floor(SR * 0.18));
  let prev = 0;
  for (let i = 0; i < cardDraw.length; i++) {
    const t = i / SR;
    const n = rng1() * 2 - 1;
    const high = n - prev;
    prev = n * 0.7;
    const env = Math.sin((t / 0.18) * Math.PI);
    const snap = Math.sin(Math.PI * 2 * 1120 * Math.max(0, t - 0.08)) * Math.exp(-45 * Math.max(0, t - 0.08)) * (t >= 0.08 ? 0.3 : 0);
    cardDraw[i] = clamp(high * env * 0.32 + snap);
  }

  // 10. card_play: tabletop card slap + chime
  const cardPlay = noteChord(0.32, [440, 659.25, 880], 0.008, 0.03);

  // 11. booster_open: sparkling harp glissando
  const booster = noteChord(0.75, [392, 493.88, 587.33, 783.99, 987.77, 1174.66], 0.01, 0.055);

  // 12. transition_whoosh: smooth air sweep
  const whoosh = new Float32Array(Math.floor(SR * 0.35));
  let wlp = 0;
  for (let i = 0; i < whoosh.length; i++) {
    const t = i / SR;
    const env = Math.sin((t / 0.35) * Math.PI);
    wlp += ((rng1() * 2 - 1) - wlp) * (0.04 + 0.18 * env);
    whoosh[i] = clamp(wlp * env * 0.9);
  }

  // 13. victory_fanfare: heroic 4-note horn cadence
  const victory = noteChord(0.85, [392, 493.88, 587.33, 783.99], 0.018, 0.095);

  // 14. defeat_sting: somber minor descent
  const defeat = noteChord(0.75, [293.66, 261.63, 220.0], 0.025, 0.15);

  return {
    sword_slash: sword,
    heavy_impact: heavy,
    bow_twang: bow,
    shield_block: shield,
    interrupt_crit: interrupt,
    dice_roll: dice,
    nat20_fanfare: nat20,
    nat1_fumble: nat1,
    card_draw: cardDraw,
    card_play: cardPlay,
    booster_open: booster,
    transition_whoosh: whoosh,
    victory_fanfare: victory,
    defeat_sting: defeat,
  };
}

mkdirSync(OUT_DIR, { recursive: true });
const sounds = buildFoleySamples();
const filesMeta = {};

for (const [name, samples] of Object.entries(sounds)) {
  const filename = `${name}.wav`;
  const wav = encodeWav22k(samples);
  writeFileSync(join(OUT_DIR, filename), wav);
  filesMeta[name] = { file: `/audio/cc0/${filename}`, bytes: wav.byteLength, durationSec: Number((samples.length / SR).toFixed(3)) };
}

const manifest = {
  packName: "ChromaForge Acoustic & Impact CC0 Pack",
  license: "CC0-1.0",
  sampleRate: SR,
  format: "audio/wav",
  sounds: filesMeta,
};

writeFileSync(join(OUT_DIR, "manifest.json"), JSON.stringify(manifest, null, 2));
writeFileSync(
  join(OUT_DIR, "LICENSE.txt"),
  `CC0 1.0 Universal (Public Domain Dedication)
These procedural acoustic RPG & impact .wav Foley files generated for ChromaForge are dedicated to the public domain (CC0 1.0).
You may also replace any file in public/audio/cc0/*.wav with compatible CC0 .wav files such as Kenney RPG Audio or Kenney Impact Sounds while preserving filenames.
`
);

console.log(`Generated ${Object.keys(sounds).length} CC0 .wav files in ${OUT_DIR}`);
