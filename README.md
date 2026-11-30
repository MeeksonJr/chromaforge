# ChromaForge

**The Zero-Asset Spellcraft Tactical Roguelike & Procedural 3D IK Move Studio** — powered by [`patch-gg/pixelfx`](https://github.com/patch-gg/pixelfx).

**Live Demo:** [chromaforge-rho.vercel.app](https://chromaforge-rho.vercel.app)

100% of visuals, 3D skeletal pixel-art animations, combat effects, and sound effects are generated procedurally in JavaScript with zero external image or audio files.

---

## Features & Modes

### 1. Alchemical Move Forge (Studio)
- **3-Stage Move Chaining:** Combine any of `pixelfx`'s **244 effects** into *Wind-Up*, *Delivery* (`projectile`, `lob_arc`, `beam`, `melee_local`, `instant_target`), and *Impact* cues.
- **3D IK Pose & Weapon Choreography:** 8 combat stance archetypes driving `pixelfx`'s 3D bone solver (`rig.js`), 11 procedural weapons, 12 fps frame-stepping, onion-skinning, and live 3D skeleton joint overlays.
- **OKLCH Palette Alchemy Lab:** Powered by `culori` to procedurally craft hue-shifted 7-step pixel ramps or apply any of `pixelfx`'s 25 built-in `PAL` presets.
- **Procedural ZzFX Audio:** Synthesizes timeline-aligned Charge, Release, and Impact soundscapes directly from effect element tags and hit-stop physics.
- **One-Click Game Dev Exporter:** Exports a `.zip` bundle in the browser containing an Aseprite-compatible transparent **PNG sprite sheet + JSON** (`meta.pixelfx.act`), a labeled `contact.png`, a standalone `pixelfx` ESM `.js` module, a synthesized `.wav` SFX file, and `recipe.json`.

### 2. Shimmering Gauntlet (Tactical Frame-Data Arena)
- **5-Floor Roguelike Progression:** Seeded encounters and weighted Rune/Palette reward drafts powered by `rot-js`.
- **Counter-Interrupt & Elemental Combo Combat:** Strike enemies during their wind-up window for a `1.5x` Counter-Interrupt, or chain elemental statuses (*Arc Overload*, *Glacial Shatter*, *Blight Blast*).
- **Shareable URL Builds & Ghost Duels:** Compress your 4-move Grimoire into a `#grimoire=...` URL hash via `fflate` and duel shared builds.

### 3. 244 Effect Codex
- Browse, search, recolor, and preview all 244 `pixelfx` effects (including 3D-acted moves) and send any effect straight into the Move Forge.

---

## Open-Source Credits

- **[`patch-gg/pixelfx`](https://github.com/patch-gg/pixelfx)** (MIT) — 244 procedural pixel-art VFX, dual-buffer (`color` + `light`) rasterizer, 3D IK character rig, `chain()` move engine, and QA tools (incorporating Hugo Duprez's Sprite Fusion VFX method and Hollow Crown act physics).
- **[`rehan-remade/hollow-crown`](https://github.com/rehan-remade/hollow-crown)** (MIT) — Reference architecture for 12 fps stepped poses, hit-stop freeze frames, and procedural RPG skills.
- **[`KilledByAPixel/ZzFX`](https://github.com/KilledByAPixel/ZzFX)** (MIT) — Procedural retro WebAudio synthesizer math.
- **[`ondras/rot.js`](https://github.com/ondras/rot.js)** (BSD-3-Clause) — Roguelike RNG, speed scheduling, and progression utilities.
- **[`Evercoder/culori`](https://github.com/Evercoder/culori)** (MIT) — Perceptual OKLCH color space ramp generation.
- **[`101arrowz/fflate`](https://github.com/101arrowz/fflate)** (MIT) — Browser-native PNG/ZIP compression and URL codec deflate/inflate.

---

## Local Development & Testing

```bash
npm install
npm run dev          # Start Vite dev server
npm run build        # Production build to dist/

# 3-Tier Verification Suite
npm run test:fx      # Tier 1: CLI physics, IK bone reach & bounds audit (tools/audit-recipes.mjs)
npm run test:unit    # Tier 2: Vitest determinism, palette, audio, ZIP & combat tests
npm run test:e2e     # Tier 3: Playwright headless browser E2E verification
npm test             # Run all 3 tiers
```
