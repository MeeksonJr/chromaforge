// Zero-Dependency MIT Procedural Multi-Level WebAudio Music Sequencer.
// Synthesizes 10 distinct looping tracks (Title, Hero Creator, Move Forge, Campfire, Ghost Duel, Floors 1-5)
// using WebAudio oscillators & filtered noise percussion with zero external audio files.

const NOTE_FREQ = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

// Scale-based 16-step pattern builder for crisp, musical, non-fatiguing chiptune loops
export const LEVEL_TRACKS = {
  title: {
    id: "title",
    title: "Embers of the Inked Realm",
    bpm: 92,
    leadWave: "triangle",
    bassWave: "sine",
    lead: [62, 0, 65, 69, 67, 0, 65, 64, 62, 0, 69, 72, 71, 69, 67, 0],
    arp:  [50, 57, 62, 57, 52, 59, 64, 59, 50, 57, 62, 57, 55, 62, 67, 62],
    bass: [38, 0, 0, 38, 40, 0, 0, 40, 38, 0, 0, 38, 43, 0, 41, 0],
    drums: [1, 0, 0, 0, 0, 0, 3, 0, 1, 0, 0, 0, 0, 0, 3, 0], // 1=kick, 2=snare, 3=hat
  },
  character: {
    id: "character",
    title: "Hall of Archetypes",
    bpm: 98,
    leadWave: "triangle",
    bassWave: "triangle",
    lead: [57, 0, 60, 64, 67, 0, 64, 60, 62, 0, 65, 69, 67, 64, 62, 0],
    arp:  [45, 52, 57, 52, 48, 55, 60, 55, 50, 57, 62, 57, 47, 55, 59, 55],
    bass: [33, 0, 33, 0, 36, 0, 36, 0, 38, 0, 38, 0, 35, 0, 40, 0],
    drums: [1, 0, 3, 0, 2, 0, 3, 0, 1, 0, 3, 0, 2, 0, 3, 3],
  },
  studio: {
    id: "studio",
    title: "Alchemist's Clockwork",
    bpm: 108,
    leadWave: "square",
    bassWave: "triangle",
    lead: [60, 64, 67, 71, 72, 0, 71, 67, 66, 67, 69, 64, 67, 0, 64, 0],
    arp:  [48, 55, 60, 64, 50, 57, 62, 66, 48, 55, 60, 64, 47, 55, 59, 62],
    bass: [36, 0, 48, 0, 38, 0, 50, 0, 36, 0, 48, 0, 35, 0, 43, 0],
    drums: [1, 3, 2, 3, 1, 3, 2, 3, 1, 3, 2, 3, 1, 1, 2, 3],
  },
  campfire: {
    id: "campfire",
    title: "Lantern Rest",
    bpm: 84,
    leadWave: "sine",
    bassWave: "sine",
    lead: [67, 0, 71, 74, 72, 0, 71, 67, 64, 0, 67, 69, 67, 0, 0, 0],
    arp:  [43, 50, 55, 59, 48, 55, 60, 64, 45, 52, 57, 60, 43, 50, 55, 50],
    bass: [31, 0, 0, 0, 36, 0, 0, 0, 33, 0, 0, 0, 31, 0, 38, 0],
    drums: [1, 0, 0, 0, 0, 0, 3, 0, 1, 0, 0, 0, 0, 0, 3, 0],
  },
  floor_1: {
    id: "floor_1",
    title: "Cinder Skirmish",
    bpm: 128,
    leadWave: "square",
    bassWave: "sawtooth",
    lead: [64, 64, 67, 71, 72, 71, 67, 64, 62, 62, 66, 69, 71, 69, 66, 62],
    arp:  [52, 59, 64, 59, 52, 59, 64, 59, 50, 57, 62, 57, 47, 54, 59, 54],
    bass: [40, 40, 52, 40, 40, 40, 52, 40, 38, 38, 50, 38, 35, 35, 47, 35],
    drums: [1, 3, 2, 3, 1, 3, 2, 3, 1, 3, 2, 3, 1, 2, 2, 3],
  },
  floor_2: {
    id: "floor_2",
    title: "Crystalline Gale",
    bpm: 122,
    leadWave: "triangle",
    bassWave: "sawtooth",
    lead: [66, 0, 69, 73, 78, 76, 73, 69, 68, 71, 73, 76, 74, 73, 71, 69],
    arp:  [54, 61, 66, 73, 54, 61, 66, 73, 52, 59, 64, 71, 50, 57, 62, 69],
    bass: [42, 0, 42, 54, 42, 0, 42, 54, 40, 0, 40, 52, 38, 0, 49, 0],
    drums: [1, 3, 3, 2, 1, 3, 2, 3, 1, 3, 3, 2, 1, 3, 2, 3],
  },
  floor_3: {
    id: "floor_3",
    title: "Volt Overdrive",
    bpm: 140,
    leadWave: "sawtooth",
    bassWave: "square",
    lead: [67, 68, 72, 74, 79, 74, 72, 68, 67, 70, 74, 75, 79, 75, 74, 70],
    arp:  [55, 62, 67, 62, 56, 63, 68, 63, 55, 62, 67, 62, 58, 65, 70, 65],
    bass: [43, 43, 55, 43, 44, 44, 56, 44, 43, 43, 55, 43, 46, 46, 58, 46],
    drums: [1, 3, 2, 3, 1, 1, 2, 3, 1, 3, 2, 3, 1, 2, 1, 2],
  },
  floor_4: {
    id: "floor_4",
    title: "Venom & Thorns",
    bpm: 132,
    leadWave: "square",
    bassWave: "triangle",
    lead: [61, 64, 68, 69, 72, 69, 68, 64, 61, 63, 68, 72, 73, 72, 68, 63],
    arp:  [49, 56, 61, 56, 50, 57, 62, 57, 49, 56, 61, 56, 48, 56, 60, 56],
    bass: [37, 0, 49, 37, 38, 0, 50, 38, 37, 0, 49, 37, 36, 44, 48, 44],
    drums: [1, 3, 2, 3, 1, 3, 2, 1, 1, 3, 2, 3, 1, 3, 2, 2],
  },
  floor_5: {
    id: "floor_5",
    title: "Archon's Eclipse",
    bpm: 150,
    leadWave: "sawtooth",
    bassWave: "sawtooth",
    lead: [62, 63, 66, 69, 74, 73, 70, 69, 67, 69, 70, 74, 76, 74, 70, 69],
    arp:  [50, 57, 62, 69, 51, 58, 63, 70, 55, 62, 67, 74, 53, 61, 69, 73],
    bass: [38, 38, 50, 38, 39, 39, 51, 39, 43, 43, 55, 43, 45, 45, 57, 45],
    drums: [1, 3, 2, 3, 1, 1, 2, 3, 1, 3, 2, 1, 2, 2, 1, 2],
  },
  ghost: {
    id: "ghost",
    title: "Mirror Blade Duel",
    bpm: 144,
    leadWave: "square",
    bassWave: "sawtooth",
    lead: [69, 72, 76, 74, 72, 71, 69, 67, 69, 72, 76, 79, 77, 76, 74, 72],
    arp:  [57, 64, 69, 64, 55, 62, 67, 62, 53, 60, 65, 60, 52, 59, 64, 59],
    bass: [45, 45, 57, 45, 43, 43, 55, 43, 41, 41, 53, 41, 40, 40, 52, 40],
    drums: [1, 3, 2, 3, 1, 3, 2, 3, 1, 3, 2, 1, 2, 3, 2, 2],
  },
};

export function trackIdForContext(mode, floorNumber = 1, isGhost = false, inCampfire = false) {
  if (mode === "title") return "title";
  if (mode === "character") return "character";
  if (mode === "studio" || mode === "codex") return "studio";
  if (mode === "arena") {
    if (inCampfire) return "campfire";
    if (isGhost) return "ghost";
    const f = Math.max(1, Math.min(5, Number(floorNumber) || 1));
    return `floor_${f}`;
  }
  return "title";
}

export class MusicEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.volume = 0.42;
    this.muted = false;
    this.currentTrackId = "title";
    this.stepIndex = 0;
    this.nextNoteTime = 0;
    this.timerId = null;
    this.paused = false;
    this.timbre = "retro"; // "retro" | "acoustic"
  }

  setTimbre(timbre = "retro") {
    this.timbre = timbre === "acoustic" ? "acoustic" : "retro";
  }

  unlock(audioCtx) {
    if (!audioCtx || typeof window === "undefined") return;
    if (this.ctx !== audioCtx) {
      this.ctx = audioCtx;
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume * 0.25;
      this.master.connect(this.ctx.destination);

      // Shared white-noise buffer for crisp retro hi-hats and snares
      const len = Math.floor(this.ctx.sampleRate * 0.16);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (!this.timerId && !this.paused && !this.muted) {
      this._startLoop();
    }
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, Number(vol) || 0));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.25, this.ctx.currentTime, 0.03);
    }
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.25, this.ctx.currentTime, 0.03);
    }
    if (!this.muted && this.ctx && !this.timerId && !this.paused) {
      this._startLoop();
    }
  }

  setTrack(trackId) {
    const id = LEVEL_TRACKS[trackId] ? trackId : "title";
    if (this.currentTrackId === id) return;
    this.currentTrackId = id;
    this.stepIndex = 0;
    if (this.ctx) this.nextNoteTime = this.ctx.currentTime + 0.05;
  }

  getCurrentTrack() {
    return LEVEL_TRACKS[this.currentTrackId] ?? LEVEL_TRACKS.title;
  }

  pause() {
    this.paused = true;
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  resume() {
    this.paused = false;
    if (this.ctx && !this.timerId && !this.muted) {
      this.nextNoteTime = this.ctx.currentTime + 0.05;
      this._startLoop();
    }
  }

  stop() {
    this.pause();
  }

  _startLoop() {
    if (this.timerId || !this.ctx || typeof window === "undefined") return;
    this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.timerId = window.setInterval(() => this._schedule(), 40);
  }

  _schedule() {
    if (!this.ctx || this.ctx.state !== "running" || this.muted || this.paused) return;
    const track = this.getCurrentTrack();
    const stepDur = 60 / track.bpm / 2; // 8th-note steps

    while (this.nextNoteTime < this.ctx.currentTime + 0.14) {
      const i = this.stepIndex % 16;
      const t = this.nextNoteTime;

      const leadMidi = track.lead[i];
      if (leadMidi) this._playTone(NOTE_FREQ(leadMidi), t, stepDur * 0.85, track.leadWave, 0.22);

      const arpMidi = track.arp[i];
      if (arpMidi) this._playTone(NOTE_FREQ(arpMidi), t, stepDur * 0.65, "triangle", 0.11);

      const bassMidi = track.bass[i];
      if (bassMidi) this._playTone(NOTE_FREQ(bassMidi), t, stepDur * 0.9, track.bassWave, 0.28);

      const drum = track.drums[i];
      if (drum === 1) this._playKick(t);
      else if (drum === 2) this._playSnare(t);
      else if (drum === 3) this._playHat(t);

      this.nextNoteTime += stepDur;
      this.stepIndex = (this.stepIndex + 1) % 16;
    }
  }

  _playTone(freq, time, dur, type, gainVal) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const isAcoustic = this.timbre === "acoustic";
    osc.type = isAcoustic ? (type === "square" || type === "sawtooth" ? "triangle" : "sine") : type;
    osc.frequency.setValueAtTime(freq, time);
    const atk = isAcoustic ? 0.025 : 0.01;
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(gainVal, time + atk);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    if (isAcoustic) {
      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(1450, time);
      osc.connect(lp);
      lp.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(this.master);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  _playKick(time) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(140, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.1);
    g.gain.setValueAtTime(0.45, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
    osc.connect(g);
    g.connect(this.master);
    osc.start(time);
    osc.stop(time + 0.13);
  }

  _playSnare(time) {
    if (!this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(900, time);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(time);
    src.stop(time + 0.12);
  }

  _playHat(time) {
    if (!this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(5200, time);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(time);
    src.stop(time + 0.05);
  }
}
