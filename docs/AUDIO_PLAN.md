# ChromaForge Audio & Music Architecture (All Levels + Safe Open-Source Sources)

ChromaForge ships **zero external MP3/WAV bloat** out of the box—every sound and music loop is generated deterministically in WebAudio using **MIT-licensed synthesis** (`MusicEngine` + `ZzFX`-style `AudioBridge`), while remaining compatible with optional **CC0 / MIT open-source audio packs** if you ever want live orchestral or Foley `.ogg` stems.

---

## 1. Level-by-Level Music Map (`src/engine/music-engine.js`)

| Context / Level | Track ID | Track Title | BPM & Feel |
| :--- | :--- | :--- | :--- |
| **Title Screen** | `title` | *Embers of the Inked Realm* | 92 BPM · D Dorian campfire harp & pad |
| **Character Creator** | `character` | *Hall of Archetypes* | 98 BPM · A Aeolian heroic RPG theme |
| **Move Forge & 244 Codex** | `studio` | *Alchemist's Clockwork* | 108 BPM · C Lydian upbeat workshop groove |
| **Campfire / Shrine Events** | `campfire` | *Lantern Rest* | 84 BPM · G Pentatonic calm D&D encounter |
| **Floor 1: Ashen Courtyard** | `floor_1` | *Cinder Skirmish* | 128 BPM · E Minor courtyard battle |
| **Floor 2: Rime Bastion** | `floor_2` | *Crystalline Gale* | 122 BPM · F# Minor shimmering ice fortress |
| **Floor 3: Tempest Spire** | `floor_3` | *Volt Overdrive* | 140 BPM · G Phrygian high-speed electric battle |
| **Floor 4: Blighted Conservatory** | `floor_4` | *Venom & Thorns* | 132 BPM · C# Harmonic Minor eerie combat |
| **Floor 5: Crown of the Void (Boss)** | `floor_5` | *Archon's Eclipse* | 150 BPM · D Phrygian Dominant boss showdown |
| **Ghost Duel PvP** | `ghost` | *Mirror Blade Duel* | 144 BPM · A Minor rival duel theme |

---

## 2. Layered Fighting, D&D Dice & Card Foley (`src/engine/audio-bridge.js`)

In addition to element-specific spell cues (`fire`, `ice`, `electric`, `poison`, `shadow`, `holy`, `arcane`, `water`, `physical`), `FOLEY_PRESETS` triggers 14 layered sound effects:
- **Combat & Weapons:** `sword_slash`, `heavy_impact`, `bow_twang`, `shield_block`, `interrupt_crit`
- **D&D Dice:** `dice_roll`, `nat20_fanfare`, `nat1_fumble`
- **Spell Cards & UI:** `card_draw`, `card_play`, `booster_open`, `transition_whoosh`, `victory_fanfare`, `defeat_sting`

---

## 3. Trusted, Safe Open-Source Audio Sources (CC0 / MIT)

If you want to layer recorded Foley or pre-rendered chiptune stems into `public/audio/`, these trusted sources are safe for personal and commercial use with zero copyright risk:

| Pack / Library | Creator / Maintainer | License | Best Used For |
| :--- | :--- | :--- | :--- |
| **[Kenney RPG Audio](https://kenney.nl/assets/rpg-audio)** | Kenney Vleugels | **CC0 1.0 (Public Domain)** | Chest opens, coin clinks, UI clicks, dice/paper rustle, wooden shield hits |
| **[Kenney Impact Sounds](https://kenney.nl/assets/impact-sounds)** | Kenney Vleugels | **CC0 1.0 (Public Domain)** | Heavy hammer slams, blade clangs, bone crunches, footstep thuds |
| **[5 Chiptunes (Action)](https://opengameart.org/content/5-chiptunes-action)** | Juhani Junkala (OpenGameArt) | **CC0 1.0 (Public Domain)** | Looping 8-bit level battle & boss background tracks |
| **[ZzFX / ZzFXM](https://github.com/keithclark/ZzFXM)** | Frank Force & Keith Clark | **MIT License** | Zero-asset procedural SFX & multi-channel tracker loops |
| **[Hollow Crown Audio Pipeline](https://github.com/rehan-remade/hollow-crown)** | Rehan Sheikh | **MIT License** | Procedural RPG skill sound baking reference |
