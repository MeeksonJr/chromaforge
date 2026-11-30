// Tactical Frame-Data Duel Engine:
// - Runs Hero & Enemy actions on a live timeline with Wind-Up (interruptible!), Active Release, Hit-Stop, and Recovery.
// - Evaluates elemental combo synergies (Wet + Electric = Arc Overload, Frozen + Heavy = Glacial Shatter, Burn + Poison = Blight Blast).

import * as ROT from "rot-js";
import { CombatantRig, FLOOR_Y } from "../engine/combatant.js";
import { compileRecipe, normalizeRecipe } from "../engine/recipe.js";
import { analyzeMoveBalance } from "../engine/balancer.js";
import { getEffect } from "../engine/catalog.js";
import {
  createHeroProfile,
  computeDerivedStats,
  applyHeroStatsToBalance,
  rollD20,
} from "./rpg-system.js";
import { MetamagicDeck, applyMetamagicToRecipe } from "./deck-system.js";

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
    onLog = null,
    onEnd = null,
  }) {
    this.stage = stage;
    this.audio = audioBridge;
    this.onLog = onLog;
    this.onEnd = onEnd;

    this.heroProfile = heroProfile ?? createHeroProfile("spellblade");
    this.derived = computeDerivedStats(this.heroProfile);
    this.metamagicDeck = metamagicDeck ?? new MetamagicDeck();
    this.advantageNext = !!advantageNext;
    this.lastRoll = null;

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
          tint: "#f53cd1",
          weapon: ghostDuel.moves[0]?.weapon ?? "scythe",
          twoHanded: ghostDuel.moves[0]?.twoHanded ?? true,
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
      maxHp: enemyCfg.maxHp,
      maxMana: 100,
    });

    this.stage.setBackdrop(floorData?.backdrop ?? "ground");
    this.stage.setWeather(floorData?.weather ?? "none");
    this.stage.setCritters(enemyCfg.critters ?? []);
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

  triggerHeroGuard() {
    if (!this.canHeroAct()) return false;
    this.heroGuardT = 1.1;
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
    this.heroAction = this._beginAction(this.hero, this.enemy, recipe, bal, metaResult);
    this.log(
      `You channel ${recipe.name}${activeMeta ? ` + ${activeMeta.name}` : ""} (${bal.startupFrames}f startup, ${bal.manaCost} MP).`
    );
    return { ok: true, action: this.heroAction };
  }

  _beginAction(attacker, defender, recipe, bal, metamagic = null) {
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
    let dmg = bal.baseDamage;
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
      const roll = rollD20({ modifier: mod, dc: 10, advantage: this.advantageNext });
      this.advantageNext = false;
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
        dmg = Math.round(dmg * 1.6);
        popupColor = "#ffe27a";
        const sunFx = getEffect("holy/sunburst");
        if (sunFx) this.stage.spawnEffect(sunFx, { x: defender.currentX(), y: FLOOR_Y - 12, seed: 23 });
        if (this.derived.chillOnCrit) chilledByPassive = true;
        this.audio?.playFoley("nat20_fanfare");
        this.log(`CRITICAL d20 (${roll.raw} + ${mod} = ${roll.total})! 1.6x damage!`);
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
      dmg = Math.round(dmg * 1.5);
      popupColor = "#ff8fe6";
      defender.clearPoseTrack();
      defender.state = "stunned";
      defender.stateTime = 1.0;
      if (defender === this.enemy) this.enemyAction = null;
      else this.heroAction = null;

      const critFx = getEffect("impacts/crit-hit");
      if (critFx) this.stage.spawnEffect(critFx, { x: defender.currentX(), y: FLOOR_Y - 22, seed: 3 });
      this.stage.addPopup("INTERRUPT!", defender.currentX(), FLOOR_Y - 58, "#ff8fe6");
      this.audio?.playFoley("interrupt_crit");
      this.log(`COUNTER-INTERRUPT! Cancelled ${defender.name}'s cast for 1.5x damage!`);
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
      this.stage.addPopup(combo.comboName, defender.currentX(), FLOOR_Y - 68, combo.color);
      this.log(`ELEMENTAL COMBO: ${combo.comboName} (${mult.toFixed(2)}x damage)!`);
    }

    // Guard mitigation
    if (defender === this.hero && this.heroGuardT > 0) {
      dmg = Math.max(4, Math.round(dmg * 0.35));
      const blkFx = getEffect("impacts/shield-block");
      if (blkFx) this.stage.spawnEffect(blkFx, { x: defender.currentX(), y: FLOOR_Y - 18, seed: 5 });
      this.audio?.playFoley("shield_block");
      this.stage.addPopup(`BLOCKED -${dmg}`, defender.currentX(), FLOOR_Y - 46, "#7cc8ff");
    } else {
      this.stage.addPopup(`-${dmg}`, defender.currentX(), FLOOR_Y - 44, popupColor);
    }

    defender.hp = Math.max(0, defender.hp - dmg);
    defender.applyHit({
      push: recipe.hit.push,
      flash: 0.08,
      skin: chilledByPassive ? "ice" : recipe.hit.skin,
      skinDur: 3.5,
      shiver: interrupted || isCrit ? 0.35 : 0.16,
      statusFxId: chilledByPassive ? "status/frozen" : recipe.hit.statusFxId,
    });

    // Void Warlock Soul Siphon & Vampiric Siphon metamagic lifesteal
    const totalLifesteal = this.derived.lifesteal + (metamagic?.lifestealBonus ?? 0);
    if (attacker === this.hero && totalLifesteal > 0 && dmg > 0) {
      const siphon = Math.max(2, Math.round(dmg * totalLifesteal));
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + siphon);
    }

    this.stage.triggerHitStop(
      interrupted || isCrit ? Math.min(0.26, recipe.hit.stop + 0.07) : recipe.hit.stop,
      recipe.hit.shake,
      recipe.hit.amp
    );
    if (attacker === this.hero) {
      this.comboCount++;
      this.audio?.playCue(recipe, "impact");
      if (recipe.hit.amp >= 3) this.audio?.playFoley("heavy_impact");
    } else {
      this.audio?.playFoley("heavy_impact");
    }

    // Check Victory / Defeat
    if (this.enemy.hp <= 0 && !this.outcome) {
      this.outcome = "victory";
      const deathFx = getEffect("spawn/shatter-death");
      if (deathFx) this.stage.spawnEffect(deathFx, { x: this.enemy.baseX, y: FLOOR_Y, seed: 7 });
      this.stage.addPopup("VICTORY!", 178, 84, "#ffe27a");
      this.audio?.playFoley("victory_fanfare");
      this.log(`${this.enemy.name} defeated!`);
      this.onEnd?.("victory");
    } else if (this.hero.hp <= 0 && !this.outcome) {
      this.outcome = "defeat";
      this.stage.addPopup("DEFEATED", 178, 84, "#ff5a50");
      this.audio?.playFoley("defeat_sting");
      this.log("You fell in the Gauntlet.");
      this.onEnd?.("defeat");
    }
  }

  step(dt) {
    const unFrozen = this.stage.step(dt, [this.hero, this.enemy]);
    if (!unFrozen) return; // Respect hit-stop freeze frames!

    if (this.heroGuardT > 0) this.heroGuardT = Math.max(0, this.heroGuardT - dt);

    // Passive mana regen
    if (!this.outcome) {
      this.hero.mana = Math.min(this.hero.maxMana, this.hero.mana + 9.5 * dt);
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
      this.aiNextThink -= dt;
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
