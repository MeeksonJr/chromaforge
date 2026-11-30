# ChromaForge 2.0 — Expansion Roadmap: Tabletop D&D, Spell-Card Deckbuilder & Dungeon Master Mode

ChromaForge's zero-asset procedural architecture (`pixelfx` 244 effects + 3D IK skeletal actors + `rot-js` + `ZzFX` + `culori` + `fflate`) unlocks an extraordinary next evolution: blending **tactical D&D tabletop RPG depth**, **holographic pixel-art Spell-Card deckbuilding**, and **user-authored Dungeon Master campaigns**—still with **0 external image or audio files**.

---

## Pillar 1: D&D Tabletop Campaign & Procedural d20 Dice Engine ("Chronicles of the Inked Realm")

### 1.1 Live In-Buffer Pixel-Art d20 / d6 / d12 Dice Roller
- **Physics Dice on the `pixelfx` Stage:** Roll an animated isometric/pixel-art **d20** directly inside the `356×244` `color` + `light` buffer using `src/core/shapes.js` and `src/core/font.js`.
- **Natural 20 (Critical Triumph):** Triggers `ui/crit-number` + `holy/sunburst`, doubles move hit-stop, and applies a free bonus status effect.
- **Natural 1 (Arcane Fumble):** Triggers `explosions/smoke-bomb` + `ui/exclamation`, fizzling the cast or applying self-knockback (`push`).
- **Advantage / Disadvantage:** Roll two pixel dice side-by-side when flanking, obscured by `weather/fog`, or blessed by `holy/blessing`.

### 1.2 Character Sheet, 6 RPG Attributes & 5 Playable Classes
Turn the neutral `pixelfx` dummy into a customizable hero with **STR, DEX, INT, WIS, CON, CHA** attributes that directly mutate your forged moves:
- **STR:** Scales melee weapon damage (`sword`, `greatsword`, `hammer`, `scythe`) and `hits[].push` knockback distance.
- **DEX:** Trims negative-time startup frames (`windup.duration`) for faster Counter-Interrupts and boosts `bow`/`dagger` crit chance.
- **INT:** Expands `light` glow intensity, elemental combo multipliers (*Arc Overload*, *Glacial Shatter*, *Blight Blast*), and AoE impact scale.
- **WIS:** Boosts Mana regeneration, `Aegis Guard` mitigation, and d20 saving-throw resistance against `status/*` debuffs.
- **CON:** Raises Max HP and shortens hit-stun recovery.
- **CHA:** Empowers summoned `critters/*` companions and unlocks better tavern/shrine negotiation outcomes.

**5 Class Archetypes** (with distinct armor tints, starter weapons, and passive traits):
1. **Spellblade** (*Balanced STR/INT — Free dash-cancel after projectile release*)
2. **Frost Reaper** (*DEX/INT — Scythe kills freeze adjacent critters*)
3. **Volt Artificer** (*INT/DEX — Every 3rd cast chains `lightning/spark-arc`*)
4. **Void Warlock** (*INT/CHA — Applies `status/cursed` on hit & siphons HP*)
5. **Sun Paladin** (*STR/WIS — `Aegis Guard` radiates `holy/divine-shield` & heals*)

### 1.3 Branching Narrative Encounters & Skill Checks
Between Gauntlet combat nodes, `rot-js` generates **D&D Campfire, Shrine, Trap & Tavern Events**:
- *"A cracked Leyline Obelisk hums in the storm. Roll **Arcana (INT) DC 14** to siphon its prism, or smash it with **Athletics (STR) DC 12**."*
- Success triggers `pickups/chest-open`, `pickups/gem-spin`, or `ui/level-up`; failure triggers an ambush or `status/cursed` affliction that you carry into the next fight.

---

## Pillar 2: Procedural Spell-Card Deckbuilder ("Arcana Deck & Metamagic Synergies")

### 2.1 Animated Holographic Pixel Spell Cards
Every forged `MoveRecipe` becomes a **collectible, playable Spell Card**:
- Renders a live mini-canvas looping preview of its `pixelfx` effect, its 7-swatch OKLCH color strip, Mana cost, Frame-Data Startup (`14f`), and Weapon icon.
- **Procedural Foil & Rarity Tiers:** `Common` · `Rare` · `Mythic` · `Chromatic` (iridescent OKLCH border sheen computed via `culori`).

### 2.2 Deck, Hand, Draw/Discard & Real-Time Metamagic Cards
Combine *Slay the Spire* deck cycling with *Noita* spell-wrapping:
- Build a **10–15 Card Grimoire Deck**, drawing **4 Cards** into your tactical hand each turn.
- **Metamagic Modifier Cards** attach to your next forged Move Card and **mutate its compiled `pixelfx` `chain()` module live**:
  - **Twin Echo:** Duplicates the `delivery` cue with a `0.14s` delay (`x` offset +2nd hit).
  - **Quickened Cast:** Cuts `windup.duration` in half (`-10f` startup) for instant Counter-Interrupts.
  - **Prismatic Shift:** Rotates the move's OKLCH hue by `+120°` and adds a random secondary `status/*` skin.
  - **Vampiric Siphon:** Swaps impact glow to `PAL.blood`, spawns `shadow/life-steal`, and heals 30% of damage dealt.
  - **Meteor Augment:** Adds a delayed `fire/meteor` strike `0.45s` after impact.

### 2.3 Animated Pixel Booster Packs
Spend Gold earned from `pickups/coin-spin` and `ui/quest-complete` in the Merchant Caravan to rip open procedural **Booster Packs** (`pickups/chest-open` + `ui/confetti`) containing rare Runes, Stances, Relics, and Metamagic Cards.

---

## Pillar 3: Party Tactics, Companion Critters & Multi-Phase Boss Raids

### 3.1 Multi-Character Formation Lanes & Ground Hazards
- Field a **Vanguard + Caster + Familiar (`critters/*`)** party on the `356×244` pixel stage using `CombatantRig`.
- **Positioning & Forced Movement:** Heavy `hits[].push` (knockback) or negative `push` (scythe/grapple pull) physically slides combatants into persistent **Ground Hazards** (`nature/toxic-puddle`, `fire/fire-ring`, `ice/ice-spikes`) drawn on the floor!

### 3.2 Multi-Phase Boss Encounters
- At 50% HP, Bosses trigger a dramatic `transitions/glitch-wipe` or `spawn/summon-rise`, shift their `CombatantRig` tint & arena `weather/*` (e.g., `fireflies` → `storm`), swap weapons, and unlock Phase-2 signature moves.

---

## Pillar 4: Dungeon Master (DM) Mode, Daily Seed & Tavern Gallery

### 4.1 Serverless DM Campaign Builder (`#campaign=...`)
- Author a custom **3-to-5 Room Mini-Dungeon** with custom flavor text, D&D skill-check DCs, arena weather, and custom Boss Move Recipes.
- Compress the entire playable adventure into a single `#campaign=...` URL hash via `fflate` so friends can play your dungeon immediately in their browser/PWA with zero server hosting required.

### 4.2 Daily Seeded Gauntlet & Optional Cloud Tavern
- **Daily Seed Challenge:** Deterministic `YYYYMMDD` `ROT.RNG` seed giving every player worldwide the exact same dungeon layout, skill checks, and card drafts.
- **Optional Cloud Backend (Future Phase):** Connect Vercel KV / Upstash Redis or Supabase to power a **Community Grimoire Tavern** for browsing, upvoting, and dueling top player-forged Move Cards and DM Campaigns.

---

## Recommended Implementation Sequence
1. **Milestone 2A (D&D Core):** Pixel d20 dice roller + 6-stat Hero Sheet + 5 Classes + Campfire/Shrine Skill-Check Events.
2. **Milestone 2B (Spell-Card Deckbuilder):** Card UI component + Draw/Hand/Discard engine + 6 Metamagic Modifier cards that rewrite `compileRecipe()` cues live.
3. **Milestone 2C (Party & Boss Raids):** Summonable `critters/*` familiars + floor hazard tiles + 2-phase Boss transitions.
4. **Milestone 2D (DM Mode & Daily Run):** Campaign Authoring Studio + `#campaign=` codec + Daily `YYYYMMDD` seeded Gauntlet.
