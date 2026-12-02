# ChromaForge 3.0 — Overhaul Roadmap (UI/UX, Story Mode, Characters & Signature Mechanics)

This document captures the 4-part ChromaForge 3.0 evolution designed after reviewing live production screenshots across desktop, laptop, and mobile viewports.

---

## Overhaul 1 — Core UI/UX, Zero-Scroll Arena, Pinned Forge & Live DM Preview *(Implemented)*
1. **Single-Row Topbar & Atmospheric Title Layout:** Compact single-row navigation on desktop (`>= 1120px`) and centered Title Screen presentation.
2. **Zero-Scroll Arena Command Deck (`1280×720`):**
   - Tightened Arena HUD with visual **Enemy Wind-Up Cast Bar**, **Tactical Mode Toggle (`Real-Time` vs `Tactical Turn`)**, and **Pause (`P`)**.
   - Relocated Familiars/Hazards Tactics Bar into the right Tactical Rail above the deduplicated Combat Log, and placed Move Cards + Aegis Guard directly below the stage canvas.
   - Enhanced Defeat & Victory Modals with a **Run Summary** (`Damage Dealt`, `Interrupts`, `Turns`, `Gold`) and quick actions (`Tune Moves in Forge`, `Upgrade Hero Sheet`).
3. **Pinned Move Forge Workbench (`<= 1220px` + `> 1220px`):**
   - Pinned `.stage-column` above panels on `<= 1220px` viewports and sticky at desktop so the spell canvas is always visible while editing.
   - Added **Quick Alchemy** presets (`Fast Interrupt`, `Heavy Finisher`, `Randomize Spell`).
4. **Live DM Room Diorama Preview (`DmRoomPreviewStage`) & Codex Formatting:**
   - Added `#dm-preview-canvas` with auto-demo & `"Preview Guardian Signature Spell"` button inside DM Campaign Studio plus multi-line story prompt editing.
   - Fixed floating-point durations (`6.8100000000000005s` → `6.81s`) in the 244 Effect Codex and balanced Hero Creator's 5-class card grid.

---

## Overhaul 2 — Distinct Character Silhouettes, 10 Playable Classes, Relics & Chroma Overdrive *(Implemented)*
- **Procedural Pixel Cosmetics on `CombatantRig` (`src/engine/cosmetics.js`):** Class-unique headgear (11 styles: knight plume, frost crown, artificer goggles, void horns, solar halo, chrono astrolabe, crimson beak, elder antlers, astral circlet, wyvern crest), physics-trailed capes/shrouds/wings/chrono-wheel/spore-mantle, and orbital elemental hand auras + 100% Overdrive shimmer.
- **10 Playable Classes (`src/game/rpg-system.js`):** Added *Chronomancer*, *Blood Alchemist*, *Blight Druid*, *Astral Monk*, and *Cinder Dragoon* for a balanced 2×5 desktop grid, each with a custom Class Ultimate recipe & CombatEncounter passive/rider.
- **3-Slot Mythic Relic Loadout & Chroma Overdrive Limit Break (`src/game/relics.js`, `src/game/combat-loop.js`):** Equip *Weapon Sigil*, *Mythic Cloak*, and *Arcane Talisman* relics (12 total, unlockable via Floor Rewards & Forge), charge the 0–100% Overdrive gauge, and unleash `castOverdrive()` (`[R]`).

---

## Overhaul 3 — Story Modes, Branching Realm Map & Pixel Dialogue *(Planned)*
- **Interactive Branching World Map:** Choose between Skirmishes, Elites, Campfire Stories, Relic Shops, Cursed Forges, and Act Bosses.
- **3 Playable Story Acts (*Chronicles of the Inked Realm*):** *Act I: The Fading Pigment*, *Act II: Shattered Leylines*, *Act III: The First Scribe's Vault*.
- **Animated Pixel Portrait Dialogue & Bestiary:** Typewriter dialogue cutscenes with D&D skill checks shifting *Solar / Abyssal / Prismatic* Ink Affinity, plus an unlockable animated Bestiary.

---

## Overhaul 4 — Spell Fusion Cauldron, Cutscene Authoring & Cloud Tavern *(Planned)*
- **Alchemical Spell Fusion Cauldron:** Combine any two forged `MoveRecipe`s into a Fused Mythic Spell.
- **DM Boss Intro Cutscenes & Highlight Export:** Chain dialogue + stance + weather + transition into pre-fight intros.
- **Cloud Community Grimoire Tavern:** Full Supabase Postgres + Vercel Serverless implementation per [COMMUNITY_TAVERN_PLAN.md](file:///c:/Users/cs_mdatt001/CODES/projects/unique/docs/COMMUNITY_TAVERN_PLAN.md).
