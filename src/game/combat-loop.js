// Tactical Frame-Data Duel Engine:
// - Runs Hero & Enemy actions on a live timeline with Wind-Up (interruptible!), Active Release, Hit-Stop, and Recovery.
// - Evaluates elemental combo synergies (Wet + Electric = Arc Overload, Frozen + Heavy = Glacial Shatter, Burn + Poison = Blight Blast).

import * as ROT from "rot-js";
import { CombatantRig, FLOOR_Y } from "../engine/combatant.js";
import { normalizeCosmetics } from "../engine/cosmetics.js";
import { compileRecipe, normalizeRecipe } from "../engine/recipe.js";
import { analyzeMoveBalance } from "../engine/balancer.js";
import { getEffect } from "../engine/catalog.js";
import {
  createHeroProfile,
  computeDerivedStats,
  applyHeroStatsToBalance,
  buildClassUltimateRecipe,
  rollD20,
} from "./rpg-system.js";
import { MetamagicDeck, applyMetamagicToRecipe } from "./deck-system.js";
import {
  FAMILIAR_CATALOG,
  HAZARD_CATALOG,
  HAZARD_CYCLE,
  CLASS_DEFAULT_FAMILIAR,
  FamiliarCompanion,
  FloorHazard,
} from "./party-hazards.js";

const HEAVY_STANCES = new Set(["ground_slam", "overhead_cleave", "scythe_reap"]);
const HEAVY_WEAPONS = new Set(["hammer", "greatsword", "scythe"]);

export function evaluateElementalCombo(targetCurrentStatus, incomingRecipe) {
  const r = normalizeRecipe(incomingRecipe);
  const el = r.element;
  const isHeavy = HEAVY_STANCES.has(r.stance) || HEAVY_WEAPONS.has(r.weapon);

  if ((targetCurrentStatus === "status/slowed" || targetCurrentStatus === "water") && el === "electric") {
    return {
      comboName: "ARC OVERLOAD!",
      multiplier: 1.55,
      bonusFxId: "lightning/chain-lightning",
      color: "#7cc8ff",
      stunSec: 1.1,
    };
  }
  if ((targetCurrentStatus === "status/frozen" || targetCurrentStatus === "ice") && isHeavy) {
    return {
      comboName: "GLACIAL SHATTER!",
      multiplier: 1.75,
      bonusFxId: "impacts/heavy-landing",
      color: "#d8f4ff",
      stunSec: 0.9,
    };
  }
  if ((targetCurrentStatus === "status/burning" && el === "poison") || (targetCurrentStatus === "status/poisoned" && el === "fire")) {
    return {
      comboName: "BLIGHT BLAST!",
      multiplier: 1.6,
      bonusFxId: "explosions/big-explosion",
      color: "#a8e04a",
      stunSec: 0.6,
    };
  }
  return null;
}

export class CombatEncounter {
  constructor({
    stage,
    heroMoves,
    floorData,
    heroProfile = null,
    metamagicDeck = null,
    advantageNext = false,
    initialHeroHp = null,
    audioBridge = null,
    ghostDuel = null,
    combatPacing = "realtime",
    onLog = null,
    onEnd = null,
    onEvent = null,
  }) {
    this.stage = stage;
    this.audio = audioBridge;
    this.onLog = onLog;
    this.onEnd = onEnd;
    this.onEvent = onEvent;
    this.combatPacing = combatPacing === "tactical" ? "tactical" : "realtime";
    this.paused = false;
    this.damageDealt = 0;
    this.turnsTaken = 0;
    this.interruptsLanded = 0;

    this.heroProfile = heroProfile ?? createHeroProfile("spellblade");
    this.derived = computeDerivedStats(this.heroProfile);
    this.metamagicDeck = metamagicDeck ?? new MetamagicDeck();
    this.advantageNext = !!advantageNext || !!this.derived.startAdvantage;
    this.lastRoll = null;
    this.overdrive = Math.max(0, Math.min(100, this.derived.startOverdrive ?? 0));
    this.overdriveUsed = 0;

    this.heroMoves = heroMoves.map((m) => normalizeRecipe(m));
    const firstWeapon = this.heroProfile.weapon ?? this.heroMoves[0]?.weapon ?? "sword";
    this.hero = new CombatantRig({
      id: "hero",
      name: this.heroProfile.name ?? "Kaelen",
      x: 74,
      flip: false,
      tint: this.heroProfile.tint ?? "#4ce8d8",
      weapon: firstWeapon,
      twoHanded: this.heroProfile.twoHanded ?? false,
      cosmetics: normalizeCosmetics(this.heroProfile.cosmetics, this.heroProfile.classId),
      overdriveReady: this.overdrive >= 100,
      maxHp: this.derived.maxHp,
      maxMana: this.derived.maxMana,
    });
    if (Number.isFinite(initialHeroHp)) {
      this.hero.hp = Math.max(1, Math.min(this.hero.maxHp, initialHeroHp));
    }

    const enemyCfg = ghostDuel
      ? {
          name: ghostDuel.heroName || "Ghost Duelist",
          maxHp: 260,
          tint: ghostDuel.heroMeta?.tint ?? "#f53cd1",
          weapon: ghostDuel.moves[0]?.weapon ?? "scythe",
          twoHanded: ghostDuel.moves[0]?.twoHanded ?? true,
          cosmetics: ghostDuel.heroMeta?.cosmetics ?? { headgear: "warlock_horns", backgear: "tattered_cloak", aura: "void" },
          critters: [],
          moves: ghostDuel.moves,
        }
      : floorData.enemy;

    this.enemyMoves = enemyCfg.moves.map((m) => normalizeRecipe(m));
    this.enemy = new CombatantRig({
      id: "enemy",
      name: enemyCfg.name,
      x: 274,
      flip: true,
      tint: enemyCfg.tint,
      weapon: enemyCfg.weapon,
      twoHanded: enemyCfg.twoHanded,
      cosmetics: enemyCfg.cosmetics ?? null,
      maxHp: enemyCfg.maxHp,
      maxMana: 100,
    });

    this.floorData = floorData;
    this.enemyConfig = enemyCfg;
    this.bossPhase = 1;
    this.bossPhase2Triggered = false;
    this.allies = [];
    this.hazards = [];
    this.nextHazardIndex = 0;

    this.stage.setBackdrop(floorData?.backdrop ?? "ground");
    this.stage.setWeather(floorData?.weather ?? "none");
    this.stage.setCritters(enemyCfg.critters ?? []);
    this.stage.setAllies(this.allies);
    if (!ghostDuel && enemyCfg?.startingHazard) {
      const sh = enemyCfg.startingHazard;
      this.hazards.push(new FloorHazard({ id: sh.id, x: sh.x ?? 268, y: FLOOR_Y, owner: sh.owner ?? "enemy" }));
    }
    this.stage.setHazards(this.hazards);
    this.stage.playTransition("transitions/diamond-wipe");

    // rot.js Speed Scheduler for AI intent cadence
    this.scheduler = new ROT.Scheduler.Speed();
    this.aiNextThink = 1.6;
    this.heroGuardT = 0;

    this.heroAction = null;
    this.enemyAction = null;
    this.outcome = null; // "victory" | "defeat"
    this.comboCount = 0;
  }

  log(msg) {
    this.onLog?.(msg);
  }

  canHeroAct() {
    return !this.outcome && !this.heroAction && this.hero.state === "idle";
  }

  setPaused(val) {
    if (this.outcome) return false;
    this.paused = !!val;
    return this.paused;
  }

  togglePaused() {
    if (this.outcome) return false;
    this.paused = !this.paused;
    return this.paused;
  }

  setCombatPacing(mode) {
    this.combatPacing = mode === "tactical" ? "tactical" : "realtime";
  }

  getEnemyTelegraphProgress() {
    if (this.enemy.state !== "windup" || !this.enemyAction) return 0;
    const startT = Math.min(-0.08, this.enemyAction.compiled?.act?.poses?.[0]?.[0] ?? -0.45);
    return Math.max(0, Math.min(1, 1 - this.enemyAction.t / startT));
  }

  addOverdrive(amount) {
    if (this.outcome || amount <= 0) return this.overdrive;
    const prevReady = this.overdrive >= 100;
    this.overdrive = Math.min(100, this.overdrive + amount * (this.derived.overdriveRate ?? 1));
    this.hero.overdriveReady = this.overdrive >= 100;
    if (!prevReady && this.hero.overdriveReady) {
      this.stage.addPopup("OVERDRIVE READY!", this.hero.currentX(), FLOOR_Y - 56, "#ffd23c");
      this.log("Chroma Overdrive charged to 100%! Unleash your Class Ultimate [R]!");
    }
    return this.overdrive;
  }

  triggerHeroGuard() {
    if (!this.canHeroAct()) return false;
    this.turnsTaken++;
    this.paused = false;
    this.heroGuardT = 1.1 + (this.derived.guardDurBonus ?? 0);
    this.hero.mana = Math.min(this.hero.maxMana, this.hero.mana + 28);
    if (this.derived.guardHeal > 0) {
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + this.derived.guardHeal);
      const healFx = getEffect("holy/heal");
      if (healFx) this.stage.spawnEffect(healFx, { x: this.hero.currentX(), y: FLOOR_Y, seed: 8 });
      this.stage.addPopup(`GUARD +${this.derived.guardHeal}HP`, this.hero.currentX(), FLOOR_Y - 46, "#ffe27a");
      this.log(`Radiant Bulwark! Guarded (+28 Mana, +${this.derived.guardHeal} HP).`);
    } else {
      this.stage.addPopup("GUARD +28MP", this.hero.currentX(), FLOOR_Y - 46, "#7cc8ff");
      this.log("Raised Aegis Guard (+28 Mana, -65% incoming damage for 1.1s).");
    }
    return true;
  }

  playMetamagicCard(handIndex) {
    if (!this.canHeroAct()) return { ok: false, reason: "busy" };
    if (this.metamagicDeck.activeCard) return { ok: false, reason: "already_primed" };
    const peek = this.metamagicDeck.hand[handIndex];
    if (!peek) return { ok: false, reason: "missing" };
    if (this.hero.mana < peek.cost) {
      this.stage.addPopup("LOW MANA", this.hero.currentX(), FLOOR_Y - 46, "#ff5a50");
      return { ok: false, reason: "mana" };
    }

    const card = this.metamagicDeck.playCard(handIndex);
    this.hero.mana = Math.min(this.hero.maxMana, this.hero.mana - card.cost);
    if (card.id === "fatespin_focus") {
      this.hero.mana = Math.min(this.hero.maxMana, this.hero.mana + 12);
      this.advantageNext = true;
    }

    this.audio?.playFoley("card_play");
    const aura = getEffect("arcane/mana-burst");
    if (aura) this.stage.spawnEffect(aura, { x: this.hero.currentX(), y: FLOOR_Y, seed: 17 });
    this.stage.addPopup(card.name.toUpperCase(), this.hero.currentX(), FLOOR_Y - 52, "#f53cd1");
    this.log(`Primed Metamagic [${card.name}]: ${card.desc}`);
    return { ok: true, card };
  }

  getPreferredFamiliarId() {
    return this.heroProfile.familiarId ?? CLASS_DEFAULT_FAMILIAR[this.heroProfile.classId] ?? "wisp";
  }

  getNextHazardConfig() {
    const id = HAZARD_CYCLE[this.nextHazardIndex % HAZARD_CYCLE.length];
    return HAZARD_CATALOG[id] ?? HAZARD_CATALOG.toxic_puddle;
  }

  getPreferredFamiliarCost(familiarId = null) {
    const fid = familiarId ?? this.getPreferredFamiliarId();
    const cfg = FAMILIAR_CATALOG[fid] ?? FAMILIAR_CATALOG.wisp;
    return Math.max(6, cfg.mpCost - (this.derived.familiarCostReduction ?? 0));
  }

  summonFamiliar(familiarId = null) {
    if (!this.canHeroAct()) return { ok: false, reason: "busy" };
    const fid = familiarId ?? this.getPreferredFamiliarId();
    const cfg = FAMILIAR_CATALOG[fid] ?? FAMILIAR_CATALOG.wisp;
    const cost = this.getPreferredFamiliarCost(fid);
    if (this.hero.mana < cost) {
      this.stage.addPopup("LOW MANA", this.hero.currentX(), FLOOR_Y - 46, "#ff5a50");
      return { ok: false, reason: "mana" };
    }
    this.hero.mana -= cost;
    if (this.allies.length >= 2) this.allies.shift();
    const fam = new FamiliarCompanion({
      id: cfg.id,
      x: 108 + this.allies.length * 18,
      chaScore: this.heroProfile.stats?.cha ?? 10,
      seed: 71 + this.allies.length * 7,
      dmgMult: this.derived.familiarDmgMult ?? 1,
    });
    this.allies.push(fam);
    this.stage.setAllies(this.allies);

    const sumFx = getEffect("spawn/summon-rise");
    if (sumFx) this.stage.spawnEffect(sumFx, { x: fam.x, y: FLOOR_Y, seed: 13 });
    this.audio?.playFoley("card_play");
    this.stage.addPopup(`SUMMON ${cfg.name.toUpperCase()}!`, fam.x, FLOOR_Y - 48, cfg.color);
    this.log(`Summoned ${cfg.name} (${fam.damage} DMG/tick, ${cost} MP)!`);
    this.onEvent?.("familiar_summon", { id: fam.id });
    return { ok: true, familiar: fam };
  }

  deployHazard(hazardId = null) {
    if (!this.canHeroAct()) return { ok: false, reason: "busy" };
    const hid = hazardId ?? HAZARD_CYCLE[this.nextHazardIndex++ % HAZARD_CYCLE.length];
    const cfg = HAZARD_CATALOG[hid] ?? HAZARD_CATALOG.toxic_puddle;
    if (this.hero.mana < cfg.mpCost) {
      this.stage.addPopup("LOW MANA", this.hero.currentX(), FLOOR_Y - 46, "#ff5a50");
      return { ok: false, reason: "mana" };
    }
    this.hero.mana -= cfg.mpCost;
    this._spawnFloorHazard(cfg.id, 278, "hero");
    this.audio?.playFoley("card_play");
    this.stage.addPopup(`${cfg.name.toUpperCase()}!`, 278, FLOOR_Y - 46, cfg.color);
    this.log(`Deployed ${cfg.name} in the enemy lane — knock them into it for a HAZARD SLAM!`);
    return { ok: true, hazard: this.hazards[this.hazards.length - 1] };
  }

  _spawnFloorHazard(hazardId, x = 278, owner = "hero") {
    const ownedCount = this.hazards.filter((h) => h.owner === owner).length;
    if (ownedCount >= 2) {
      const idx = this.hazards.findIndex((h) => h.owner === owner);
      if (idx >= 0) this.hazards.splice(idx, 1);
    }
    const haz = new FloorHazard({ id: hazardId, x, y: FLOOR_Y, owner, seed: 83 + this.hazards.length * 9 });
    this.hazards.push(haz);
    this.stage.setHazards(this.hazards);
    return haz;
  }

  castHeroMove(slotIndex) {
    const baseRecipe = this.heroMoves[slotIndex];
    if (!baseRecipe || !this.canHeroAct()) return { ok: false, reason: "busy" };

    const activeMeta = this.metamagicDeck.consumeActive();
    const metaResult = activeMeta ? applyMetamagicToRecipe(baseRecipe, activeMeta.id) : null;
    const recipe = metaResult ? metaResult.recipe : baseRecipe;

    const bal = applyHeroStatsToBalance(analyzeMoveBalance(recipe), this.heroProfile, recipe);
    if (this.hero.mana < bal.manaCost) {
      this.stage.addPopup("LOW MANA", this.hero.currentX(), FLOOR_Y - 46, "#ff5a50");
      return { ok: false, reason: "mana" };
    }
    this.hero.mana -= bal.manaCost;
    this.turnsTaken++;
    this.paused = false;
    this.heroAction = this._beginAction(this.hero, this.enemy, recipe, bal, metaResult);
    this.log(
      `You channel ${recipe.name}${activeMeta ? ` + ${activeMeta.name}` : ""} (${bal.startupFrames}f startup, ${bal.manaCost} MP).`
    );
    return { ok: true, action: this.heroAction };
  }

  castOverdrive() {
    if (!this.canHeroAct()) return { ok: false, reason: "busy" };
    if (this.overdrive < 100) return { ok: false, reason: "not_ready" };

    this.overdrive = 0;
    this.hero.overdriveReady = false;
    this.overdriveUsed++;
    this.turnsTaken++;
    this.paused = false;

    const classId = this.heroProfile.classId ?? "spellblade";
    const ultRecipe = buildClassUltimateRecipe(classId, this.heroProfile);
    const ultBal = applyHeroStatsToBalance(analyzeMoveBalance(ultRecipe), this.heroProfile, ultRecipe);
    ultBal.baseDamage = Math.round(ultBal.baseDamage * 1.85);
    ultBal.manaCost = 0;

    const burstFx = getEffect("arcane/mana-burst");
    if (burstFx) this.stage.spawnEffect(burstFx, { x: this.hero.currentX(), y: FLOOR_Y, seed: 47 });
    this.audio?.playFoley("nat20_fanfare");
    this.stage.addPopup(`CHROMA OVERDRIVE!`, this.hero.currentX(), FLOOR_Y - 58, "#ffd23c");

    this.heroAction = this._beginAction(this.hero, this.enemy, ultRecipe, ultBal, null, {
      isOverdrive: true,
      classId,
    });
    this.onEvent?.("overdrive", { classId, name: ultRecipe.name });
    this.log(`CHROMA OVERDRIVE! Unleashed [${ultRecipe.name}]!`);
    return { ok: true, recipe: ultRecipe, action: this.heroAction };
  }

  _beginAction(attacker, defender, recipe, bal, metamagic = null, extra = {}) {
    const distance = Math.abs(defender.baseX - attacker.baseX);
    const compiled = compileRecipe(recipe, { targetX: distance });
    const startT = compiled.act.poses[0][0]; // negative windup time
    attacker.state = "windup";
    attacker.startPoseTrack(compiled.act.poses, startT, recipe.weapon, recipe.twoHanded);

    return {
      attacker,
      defender,
      recipe,
      bal,
      compiled,
      metamagic,
      isOverdrive: !!extra.isOverdrive,
      classId: extra.classId ?? null,
      t: startT,
      fxStarted: false,
      releaseAudioDone: false,
      hitResolved: false,
      fxInst: null,
    };
  }

  _updateAction(action, dt) {
    if (!action) return null;
    const { attacker, defender, recipe, bal, compiled } = action;
    const prevT = action.t;
    action.t += dt;
    attacker.moveT = action.t;

    // Crossed t = 0: start the pixelfx chain!
    if (!action.fxStarted && action.t >= 0) {
      action.fxStarted = true;
      attacker.state = "active";
      action.fxInst = this.stage.spawnEffect(compiled, {
        x: attacker.baseX,
        y: FLOOR_Y,
        flip: attacker.flip,
        seed: recipe.seed,
      });
      if (attacker === this.hero) this.audio?.playCue(recipe, "windup");
    }

    if (!action.releaseAudioDone && action.t >= compiled.timing.releaseT) {
      action.releaseAudioDone = true;
      if (attacker === this.hero) {
        this.audio?.playCue(recipe, "release");
        if (recipe.weapon === "bow") this.audio?.playFoley("bow_twang");
        else if (recipe.delivery.trajectory === "melee_local") this.audio?.playFoley("sword_slash");
      }
    }

    // Crossed hitT: resolve damage, hit-stop, elemental combo, and wind-up interrupt!
    if (!action.hitResolved && action.t >= compiled.timing.hitT) {
      action.hitResolved = true;
      attacker.state = "recovery";
      this._resolveHit(action);
    }

    const endT = compiled.meta.duration;
    if (action.t >= endT) {
      attacker.clearPoseTrack();
      attacker.state = "idle";
      return null;
    }
    return action;
  }

  _resolveHit(action) {
    const { attacker, defender, recipe, bal, metamagic } = action;
    const isOverdrive = !!action.isOverdrive;
    let dmg = bal.baseDamage;
    if (attacker === this.hero && this.hero.hp <= this.hero.maxHp * 0.65 && (this.derived.lowHpDamageBonus ?? 0) > 0) {
      dmg = Math.round(dmg * (1 + this.derived.lowHpDamageBonus));
    }
    if (attacker === this.hero && defender === this.enemy && this.bossPhase >= 2 && (this.derived.interruptBonus ?? 0) > 0) {
      dmg = Math.round(dmg * (1 + this.derived.interruptBonus));
    }
    if (metamagic) {
      dmg = Math.round(dmg * metamagic.bonusDamageMult + metamagic.flatBonusDamage);
      if (metamagic.bonusFxId) {
        const metaFx = getEffect(metamagic.bonusFxId);
        if (metaFx) {
          this.stage.spawnEffect(metaFx, { x: defender.currentX(), y: FLOOR_Y, flip: attacker.flip, seed: 41 });
        }
      }
    }
    let interrupted = false;
    let popupColor = "#ffe27a";
    let isCrit = false;
    let chilledByPassive = false;

    // Live D&D d20 Roll when the Hero strikes!
    if (attacker === this.hero) {
      const isMelee = recipe.delivery.trajectory === "melee_local" || (recipe.weapon && recipe.weapon !== "none" && recipe.weapon !== "bow");
      const mod = isMelee ? this.derived.meleeBonus : this.derived.spellBonus;
      const roll = rollD20({ modifier: mod, dc: 10, advantage: this.advantageNext || isOverdrive });
      if (isOverdrive && action.classId === "astral_monk") {
        roll.raw = 20;
        roll.total = 20 + mod;
        roll.isNat20 = true;
        roll.isNat1 = false;
      } else if (isOverdrive && roll.raw < 12) {
        roll.raw = 12;
        roll.total = 12 + mod;
        roll.isNat1 = false;
      }
      if (!isOverdrive) this.advantageNext = false;
      this.lastRoll = roll;

      const isNat20 = roll.isNat20 || roll.raw >= this.derived.critMin;
      isCrit = isNat20;
      const label = roll.isNat20 ? "NAT 20!" : roll.isNat1 ? "FUMBLE!" : isNat20 ? "CRIT!" : `D20+${mod}`;
      this.stage.dice?.trigger({
        finalValue: roll.raw,
        isNat20,
        isNat1: roll.isNat1,
        label,
        x: 178,
        y: 52,
      });

      if (isNat20) {
        dmg = Math.round(dmg * (1.6 + (this.derived.critDamageBonus ?? 0)));
        popupColor = "#ffe27a";
        const sunFx = getEffect("holy/sunburst");
        if (sunFx) this.stage.spawnEffect(sunFx, { x: defender.currentX(), y: FLOOR_Y - 12, seed: 23 });
        if (this.derived.chillOnCrit) chilledByPassive = true;
        if ((this.derived.healOnCritOrInterrupt ?? 0) > 0) {
          this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + this.derived.healOnCritOrInterrupt);
          this.stage.addPopup(`+${this.derived.healOnCritOrInterrupt}HP`, this.hero.currentX(), FLOOR_Y - 46, "#7ee88a");
        }
        if (!isOverdrive) this.addOverdrive(12);
        this.audio?.playFoley("nat20_fanfare");
        this.onEvent?.("nat20", { raw: roll.raw });
        this.log(`CRITICAL d20 (${roll.raw} + ${mod} = ${roll.total})!`);
      } else if (roll.isNat1) {
        dmg = Math.max(8, Math.round(dmg * 0.55));
        popupColor = "#ff5a50";
        const smokeFx = getEffect("explosions/smoke-bomb");
        if (smokeFx) this.stage.spawnEffect(smokeFx, { x: attacker.currentX(), y: FLOOR_Y, seed: 31 });
        this.audio?.playFoley("nat1_fumble");
        this.log(`ARCANE FUMBLE (Nat 1)! Glancing hit (${dmg} DMG).`);
      } else {
        this.log(`d20 Roll: ${roll.raw} ${mod >= 0 ? "+" : ""}${mod} = ${roll.total}`);
      }
    }

    // Check Wind-Up Interrupt!
    if (defender.state === "windup") {
      interrupted = true;
      const intMult = 1.5 + (attacker === this.hero ? (this.derived.interruptBonus ?? 0) : 0);
      dmg = Math.round(dmg * intMult);
      popupColor = "#ff8fe6";
      defender.clearPoseTrack();
      defender.state = "stunned";
      defender.stateTime = 1.0 + (attacker === this.hero ? (this.derived.interruptStunBonus ?? 0) : 0);
      if (defender === this.enemy) this.enemyAction = null;
      else this.heroAction = null;

      const critFx = getEffect("impacts/crit-hit");
      if (critFx) this.stage.spawnEffect(critFx, { x: defender.currentX(), y: FLOOR_Y - 22, seed: 3 });
      this.stage.addPopup("INTERRUPT!", defender.currentX(), FLOOR_Y - 58, "#ff8fe6");
      this.audio?.playFoley("interrupt_crit");
      if (attacker === this.hero) {
        this.interruptsLanded++;
        if ((this.derived.interruptManaRefund ?? 0) > 0) {
          this.hero.mana = Math.min(this.hero.maxMana, this.hero.mana + this.derived.interruptManaRefund);
          this.stage.addPopup(`+${this.derived.interruptManaRefund}MP`, this.hero.currentX(), FLOOR_Y - 46, "#7ce8ff");
        }
        if ((this.derived.healOnCritOrInterrupt ?? 0) > 0 && !isCrit) {
          this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + this.derived.healOnCritOrInterrupt);
          this.stage.addPopup(`+${this.derived.healOnCritOrInterrupt}HP`, this.hero.currentX(), FLOOR_Y - 46, "#7ee88a");
        }
        if (!isOverdrive) this.addOverdrive(18);
        this.onEvent?.("interrupt", { target: defender.name });
      }
      this.log(`COUNTER-INTERRUPT! Cancelled ${defender.name}'s cast for ${intMult.toFixed(2)}x damage!`);
    }

    // Check Elemental Combo Synergy!
    const combo = evaluateElementalCombo(defender.statusId, recipe);
    if (combo) {
      const mult = combo.multiplier + (attacker === this.hero ? this.derived.comboBonus : 0);
      dmg = Math.round(dmg * mult);
      popupColor = combo.color;
      const bonusMod = getEffect(combo.bonusFxId);
      if (bonusMod) {
        this.stage.spawnEffect(bonusMod, { x: defender.currentX(), y: FLOOR_Y, flip: attacker.flip, seed: 19 });
      }
      if (attacker === this.hero && !isOverdrive) this.addOverdrive(14);
      this.stage.addPopup(combo.comboName, defender.currentX(), FLOOR_Y - 68, combo.color);
      this.log(`ELEMENTAL COMBO: ${combo.comboName} (${mult.toFixed(2)}x damage)!`);
    }

    // Guard mitigation & Mirrorplate Cloak reflection
    let reflectedDmg = 0;
    if (defender === this.hero && this.heroGuardT > 0) {
      dmg = Math.max(4, Math.round(dmg * 0.35));
      const blkFx = getEffect("impacts/shield-block");
      if (blkFx) this.stage.spawnEffect(blkFx, { x: defender.currentX(), y: FLOOR_Y - 18, seed: 5 });
      this.audio?.playFoley("shield_block");
      this.stage.addPopup(`BLOCKED -${dmg}`, defender.currentX(), FLOOR_Y - 46, "#7cc8ff");
      this.addOverdrive(20);
      if ((this.derived.guardReflect ?? 0) > 0 && attacker === this.enemy) {
        reflectedDmg = this.derived.guardReflect;
        this.enemy.hp = Math.max(0, this.enemy.hp - reflectedDmg);
        this.damageDealt += reflectedDmg;
        this.stage.addPopup(`REFLECT -${reflectedDmg}`, this.enemy.currentX(), FLOOR_Y - 52, "#7ce8ff");
        this.log(`Mirrorplate Cloak reflected ${reflectedDmg} DMG back at ${this.enemy.name}!`);
      }
    } else {
      this.stage.addPopup(`-${dmg}`, defender.currentX(), FLOOR_Y - 44, popupColor);
      if (defender === this.hero && dmg > 0) {
        this.addOverdrive(12);
      }
    }

    const pushAmount =
      recipe.hit.push +
      (attacker === this.hero
        ? (this.derived.pushBonus ?? 0) + (recipe.dashDist >= 20 ? (this.derived.dashPushBonus ?? 0) : 0)
        : 0);

    defender.hp = Math.max(0, defender.hp - dmg);
    defender.applyHit({
      push: pushAmount,
      flash: 0.08,
      skin: chilledByPassive ? "ice" : recipe.hit.skin,
      skinDur: 3.5,
      shiver: interrupted || isCrit || isOverdrive ? 0.35 : 0.16,
      statusFxId: chilledByPassive ? "status/frozen" : recipe.hit.statusFxId,
    });

    // Void Warlock Soul Siphon, Blood Alchemist & Vampiric Siphon metamagic lifesteal
    const totalLifesteal = this.derived.lifesteal + (metamagic?.lifestealBonus ?? 0);
    if (attacker === this.hero && totalLifesteal > 0 && dmg > 0) {
      const siphon = Math.max(2, Math.round(dmg * totalLifesteal));
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + siphon);
    }

    // Class Overdrive Ultimate signature riders & Astral Monk hit MP restore
    if (attacker === this.hero) {
      if ((this.derived.hitManaRestore ?? 0) > 0) {
        this.hero.mana = Math.min(this.hero.maxMana, this.hero.mana + this.derived.hitManaRestore);
      }
      if (!isOverdrive) {
        this.addOverdrive(20);
      } else {
        this._applyOverdriveClassRider(action.classId, dmg);
      }
    }

    this.stage.triggerHitStop(
      interrupted || isCrit ? Math.min(0.26, recipe.hit.stop + 0.07) : recipe.hit.stop,
      recipe.hit.shake,
      recipe.hit.amp
    );
    if (attacker === this.hero) {
      this.comboCount++;
      this.damageDealt += dmg;
      this.onEvent?.("hit_damage", { dmg });
      this.audio?.playCue(recipe, "impact");
      if (recipe.hit.amp >= 3) this.audio?.playFoley("heavy_impact");
    } else {
      this.audio?.playFoley("heavy_impact");
    }

    // 2-Phase Boss Transformation check at <= 50% HP
    if (defender === this.enemy || reflectedDmg > 0) {
      this._maybeTriggerPhase2();
    }

    this._checkOutcome();
  }

  _applyOverdriveClassRider(classId, dmg) {
    if (classId === "spellblade" || classId === "volt_artificer") {
      const mp = classId === "volt_artificer" ? 35 : 25;
      this.hero.mana = Math.min(this.hero.maxMana, this.hero.mana + mp);
      this.enemy.setStatus("status/electrified", 3.5);
      this.stage.addPopup(`+${mp}MP`, this.hero.currentX(), FLOOR_Y - 48, "#7cc8ff");
    } else if (classId === "frost_reaper") {
      this.enemy.setStatus("status/frozen", 4.0);
      this.enemy.clearPoseTrack();
      this.enemy.state = "stunned";
      this.enemy.stateTime = Math.max(this.enemy.stateTime, 1.4);
      this.enemyAction = null;
    } else if (classId === "void_warlock") {
      const drain = Math.max(10, Math.round(dmg * 0.35));
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + drain);
      this.stage.addPopup(`+${drain}HP`, this.hero.currentX(), FLOOR_Y - 48, "#d580ff");
    } else if (classId === "sun_paladin") {
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + 45);
      this.heroGuardT = Math.max(this.heroGuardT, 1.4);
      this.stage.addPopup("+45HP + GUARD", this.hero.currentX(), FLOOR_Y - 48, "#ffe27a");
    } else if (classId === "chronomancer") {
      this.enemy.clearPoseTrack();
      this.enemy.state = "stunned";
      this.enemy.stateTime = Math.max(this.enemy.stateTime, 1.8);
      this.enemyAction = null;
      this.advantageNext = true;
      this.stage.addPopup("TIME STOP + ADV!", this.enemy.currentX(), FLOOR_Y - 56, "#7ce8ff");
    } else if (classId === "blood_alchemist") {
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + 40);
      this.enemy.setStatus("status/bleeding", 4.0);
      this.stage.addPopup("+40HP", this.hero.currentX(), FLOOR_Y - 48, "#ff5a50");
    } else if (classId === "blight_druid") {
      this._spawnFloorHazard("toxic_puddle", this.enemy.baseX, "hero");
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + 25);
      this.stage.addPopup("+25HP + MIRE", this.hero.currentX(), FLOOR_Y - 48, "#7ee88a");
    } else if (classId === "astral_monk") {
      this.hero.mana = Math.min(this.hero.maxMana, this.hero.mana + 30);
      this.stage.addPopup("+30MP", this.hero.currentX(), FLOOR_Y - 48, "#f53cd1");
    } else if (classId === "cinder_dragoon") {
      this._spawnFloorHazard("fire_ring", this.enemy.baseX, "hero");
    }
  }

  _maybeTriggerPhase2() {
    const p2 = this.enemyConfig?.phase2;
    if (!p2 || this.bossPhase2Triggered || this.enemy.hp <= 0 || this.enemy.hp > this.enemy.maxHp * 0.5) {
      return false;
    }
    this.bossPhase2Triggered = true;
    this.bossPhase = 2;

    if (p2.name) this.enemy.name = p2.name;
    if (p2.tint) this.enemy.setTint(p2.tint);
    if (p2.cosmetics) this.enemy.setCosmetics(p2.cosmetics);
    if (p2.weapon) this.enemy.weapon = p2.weapon;
    if (p2.twoHanded !== undefined) this.enemy.twoHanded = !!p2.twoHanded;

    this.enemy.clearPoseTrack();
    this.enemy.state = "idle";
    this.enemyAction = null;

    if (Array.isArray(p2.bonusMoves) && p2.bonusMoves.length) {
      this.enemyMoves.push(...p2.bonusMoves.map((m) => normalizeRecipe(m)));
    }
    if (p2.weather) {
      this.stage.setWeather(p2.weather);
    }
    if (p2.transitionFx) {
      this.stage.playTransition(p2.transitionFx);
    }
    const summonMod = getEffect(p2.summonFx ?? "spawn/summon-rise");
    if (summonMod) {
      this.stage.spawnEffect(summonMod, { x: this.enemy.baseX, y: FLOOR_Y, flip: true, seed: 37 });
    }
    if (Array.isArray(p2.summonCritters)) {
      p2.summonCritters.forEach((c, idx) => this.stage.addCritter(c, idx));
    }
    if (p2.hazardId) {
      this._spawnFloorHazard(p2.hazardId, 264, "enemy");
    }

    this.audio?.playFoley("interrupt_crit");
    this.stage.triggerHitStop(0.18, 0.35, 5);
    this.stage.addPopup("PHASE II AWAKENED!", 178, 72, "#f53cd1");
    this.log(p2.battleCry ?? `${this.enemy.name} enters Phase II!`);
    return true;
  }

  _checkOutcome() {
    if (this.enemy.hp <= 0 && !this.outcome) {
      this.outcome = "victory";
      const deathFx = getEffect("spawn/shatter-death");
      if (deathFx) this.stage.spawnEffect(deathFx, { x: this.enemy.baseX, y: FLOOR_Y, seed: 7 });
      this.stage.addPopup("VICTORY!", 178, 84, "#ffe27a");
      this.audio?.playFoley("victory_fanfare");
      this.log(`${this.enemy.name} defeated!`);
      this.onEvent?.("victory", { bossPhase: this.bossPhase });
      this.onEnd?.("victory");
      return true;
    }
    if (this.hero.hp <= 0 && !this.outcome) {
      this.outcome = "defeat";
      this.stage.addPopup("DEFEATED", 178, 84, "#ff5a50");
      this.audio?.playFoley("defeat_sting");
      this.log("You fell in the Gauntlet.");
      this.onEnd?.("defeat");
      return true;
    }
    return false;
  }

  step(rawDt) {
    if (this.paused && !this.outcome) return;

    // In Tactical Turn mode, slow enemy wind-ups (0.28x bullet-time) while Hero is idle & choosing,
    // and hold enemy idle AI until the Hero acts or enemy winds up.
    const slowBulletTime =
      !this.outcome &&
      this.combatPacing === "tactical" &&
      this.canHeroAct() &&
      this.enemy.state === "windup";
    const dt = slowBulletTime ? rawDt * 0.28 : rawDt;

    const unFrozen = this.stage.step(dt, [this.hero, this.enemy]);
    if (!unFrozen) return; // Respect hit-stop freeze frames!

    if (this.heroGuardT > 0) this.heroGuardT = Math.max(0, this.heroGuardT - dt);

    // Passive mana regen
    if (!this.outcome) {
      this.hero.mana = Math.min(this.hero.maxMana, this.hero.mana + (9.5 + (this.derived.manaRegenBonus ?? 0)) * dt);
    }

    // Step allied critters/* Familiars
    if (!this.outcome && this.allies.length) {
      let alliesChanged = false;
      for (let i = this.allies.length - 1; i >= 0; i--) {
        const ally = this.allies[i];
        const res = ally.step(dt);
        if (res.triggered && !this.outcome && this.enemy.hp > 0) {
          this.enemy.hp = Math.max(0, this.enemy.hp - res.damage);
          this.damageDealt += res.damage;
          this.enemy.flashT = Math.max(this.enemy.flashT, 0.06);
          if (res.statusFxId) this.enemy.setStatus(res.statusFxId, 3.0);
          const impMod = res.impactFxId ? getEffect(res.impactFxId) : null;
          if (impMod) {
            this.stage.spawnEffect(impMod, { x: this.enemy.currentX(), y: FLOOR_Y - 12, flip: false, seed: 61 });
          }
          this.stage.addPopup(`-${res.damage}`, this.enemy.currentX(), FLOOR_Y - 40, res.color);
          if (res.healHp > 0) {
            this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + res.healHp);
            this.stage.addPopup(`+${res.healHp}HP`, this.hero.currentX(), FLOOR_Y - 44, "#7ee88a");
          }
          if (res.manaRestore > 0) {
            this.hero.mana = Math.min(this.hero.maxMana, this.hero.mana + res.manaRestore);
            this.stage.addPopup(`+${res.manaRestore}MP`, this.hero.currentX(), FLOOR_Y - 44, "#7cc8ff");
          }
          if (res.spawnHazardId && this.hazards.filter((h) => h.owner === "hero").length < 2) {
            this._spawnFloorHazard(res.spawnHazardId, 276, "hero");
          }
          this.log(`${ally.name} strikes for ${res.damage} DMG!`);
          this._maybeTriggerPhase2();
          if (this._checkOutcome()) break;
        }
        if (res.expired) {
          this.allies.splice(i, 1);
          alliesChanged = true;
        }
      }
      if (alliesChanged) this.stage.setAllies(this.allies);
    }

    // Step persistent Floor Hazards & check Knockback Hazard Slams
    if (!this.outcome && this.hazards.length) {
      let hazardsChanged = false;
      for (let i = this.hazards.length - 1; i >= 0; i--) {
        const haz = this.hazards[i];
        const res = haz.step(dt);

        if (haz.owner === "hero" && !this.outcome && this.enemy.hp > 0) {
          const hMult = this.derived.hazardDamageMult ?? 1;
          if (haz.checkKnockbackSlam(this.enemy)) {
            const slamDmg = Math.round(haz.slamDamage * hMult);
            this.enemy.hp = Math.max(0, this.enemy.hp - slamDmg);
            this.damageDealt += slamDmg;
            this.addOverdrive(14);
            this.enemy.applyHit({
              push: 0.6,
              flash: 0.08,
              skin: haz.skin,
              skinDur: 3.5,
              shiver: 0.25,
              statusFxId: haz.statusFxId,
            });
            const sparkMod = getEffect("impacts/hit-spark");
            if (sparkMod) this.stage.spawnEffect(sparkMod, { x: this.enemy.currentX(), y: FLOOR_Y - 12, seed: 53 });
            this.audio?.playFoley("heavy_impact");
            this.stage.triggerHitStop(0.11, 0.2, 3);
            this.stage.addPopup(`HAZARD SLAM! -${slamDmg}`, this.enemy.currentX(), FLOOR_Y - 62, haz.color);
            this.log(`HAZARD SLAM! Knocked ${this.enemy.name} into ${haz.name} for +${slamDmg} DMG!`);
            this.onEvent?.("hazard_slam", { dmg: slamDmg });
            this._maybeTriggerPhase2();
            if (this._checkOutcome()) break;
          } else if (res.tickReady && haz.overlaps(this.enemy)) {
            const tickDmg = Math.round(haz.tickDamage * hMult);
            this.enemy.hp = Math.max(0, this.enemy.hp - tickDmg);
            this.damageDealt += tickDmg;
            if (haz.statusFxId) this.enemy.setStatus(haz.statusFxId, 3.0);
            this.stage.addPopup(`-${tickDmg}`, this.enemy.currentX(), FLOOR_Y - 36, haz.color);
            this._maybeTriggerPhase2();
            if (this._checkOutcome()) break;
          }
        } else if (haz.owner === "enemy" && !this.outcome && this.hero.hp > 0) {
          if (haz.checkKnockbackSlam(this.hero)) {
            const rawSlam = Math.round(haz.slamDamage * 0.6);
            const finalSlam = this.heroGuardT > 0 ? Math.max(4, Math.round(rawSlam * 0.35)) : rawSlam;
            this.hero.hp = Math.max(0, this.hero.hp - finalSlam);
            if (haz.statusFxId) this.hero.setStatus(haz.statusFxId, 2.6);
            this.stage.addPopup(`HAZARD! -${finalSlam}`, this.hero.currentX(), FLOOR_Y - 54, "#ff9b4a");
            this.log(`${haz.name} singes ${this.hero.name} (-${finalSlam} HP)!`);
            if (this._checkOutcome()) break;
          }
        }

        if (res.expired) {
          this.hazards.splice(i, 1);
          hazardsChanged = true;
        }
      }
      if (hazardsChanged) this.stage.setHazards(this.hazards);
    }

    // Stun recovery
    for (const f of [this.hero, this.enemy]) {
      if (f.state === "stunned") {
        f.stateTime -= dt;
        if (f.stateTime <= 0) f.state = "idle";
      }
    }

    this.heroAction = this._updateAction(this.heroAction, dt);
    this.enemyAction = this._updateAction(this.enemyAction, dt);

    // Enemy AI decision loop
    if (!this.outcome && !this.enemyAction && this.enemy.state === "idle") {
      if (this.combatPacing === "tactical" && this.canHeroAct()) {
        // Hold idle decision between turns at 0.35s so the enemy only winds up once Hero commits
        this.aiNextThink = Math.min(this.aiNextThink, 0.35);
      } else {
        this.aiNextThink -= dt;
      }
      if (this.aiNextThink <= 0) {
        const pick = this.enemyMoves[Math.floor(ROT.RNG.getUniform() * this.enemyMoves.length)];
        const bal = analyzeMoveBalance(pick);
        this.enemyAction = this._beginAction(this.enemy, this.hero, pick, bal);
        this.aiNextThink = 2.0 + ROT.RNG.getUniform() * 1.4;
        this.log(`${this.enemy.name} begins winding up ${pick.name}!`);
      }
    }
  }

  render() {
    return this.stage.render([this.hero, this.enemy]);
  }
}
