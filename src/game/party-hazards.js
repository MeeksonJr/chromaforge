// Party Familiars (critters/*) & Persistent Floor Hazards with Knockback Hazard Slams.

import { createFx } from "../../vendor/pixelfx/src/core/fx.js";
import { FLOOR_Y } from "../engine/combatant.js";
import { getEffect } from "../engine/catalog.js";

export const FAMILIAR_CATALOG = {
  wisp: {
    id: "wisp",
    name: "Arcane Wisp",
    fxId: "critters/wisp",
    mpCost: 18,
    interval: 2.6,
    baseDamage: 12,
    manaRestore: 6,
    healHp: 0,
    statusFxId: null,
    spawnHazardId: null,
    impactFxId: "arcane/mana-burst",
    y: 148,
    color: "#7cc8ff",
    desc: "Bolts enemy & restores +6 MP every 2.6s.",
  },
  flying_skull: {
    id: "flying_skull",
    name: "Cinder Skull",
    fxId: "critters/flying-skull",
    mpCost: 20,
    interval: 2.4,
    baseDamage: 18,
    manaRestore: 0,
    healHp: 0,
    statusFxId: "status/burning",
    spawnHazardId: null,
    impactFxId: "fire/fire-ring",
    y: 142,
    color: "#ff9b4a",
    desc: "Scorches enemy & inflicts Burning every 2.4s.",
  },
  slime: {
    id: "slime",
    name: "Venom Slime",
    fxId: "critters/slime",
    mpCost: 20,
    interval: 2.8,
    baseDamage: 14,
    manaRestore: 0,
    healHp: 0,
    statusFxId: "status/poisoned",
    spawnHazardId: "toxic_puddle",
    impactFxId: "nature/acid-splash",
    y: FLOOR_Y,
    color: "#7ee88a",
    desc: "Poisons enemy & leaves a Toxic Puddle hazard.",
  },
  bat: {
    id: "bat",
    name: "Shadow Bat",
    fxId: "critters/bat",
    mpCost: 18,
    interval: 2.2,
    baseDamage: 15,
    manaRestore: 0,
    healHp: 8,
    statusFxId: null,
    spawnHazardId: null,
    impactFxId: "shadow/life-steal",
    y: 144,
    color: "#d580ff",
    desc: "Swoops enemy & siphons +8 HP to Hero every 2.2s.",
  },
};

export const FAMILIAR_LIST = Object.values(FAMILIAR_CATALOG);

export const HAZARD_CATALOG = {
  toxic_puddle: {
    id: "toxic_puddle",
    name: "Toxic Puddle",
    fxId: "nature/toxic-puddle",
    mpCost: 14,
    duration: 11.0,
    tickInterval: 2.0,
    tickDamage: 10,
    slamDamage: 22,
    halfW: 26,
    statusFxId: "status/poisoned",
    skin: "poison",
    color: "#7ee88a",
    fxOptions: { width: 30 },
    offsetX: 0,
    desc: "Poisons enemies & deals +22 HAZARD SLAM DMG on knockback.",
  },
  fire_ring: {
    id: "fire_ring",
    name: "Scorch Ring",
    fxId: "fire/fire-ring",
    mpCost: 14,
    duration: 10.0,
    tickInterval: 1.8,
    tickDamage: 12,
    slamDamage: 26,
    halfW: 26,
    statusFxId: "status/burning",
    skin: "char",
    color: "#ff9b4a",
    fxOptions: { reach: 36 },
    offsetX: 0,
    desc: "Burns enemies & deals +26 HAZARD SLAM DMG on knockback.",
  },
  ice_spikes: {
    id: "ice_spikes",
    name: "Glacial Spikes",
    fxId: "ice/ice-spikes",
    mpCost: 16,
    duration: 10.0,
    tickInterval: 2.1,
    tickDamage: 11,
    slamDamage: 24,
    halfW: 26,
    statusFxId: "status/frozen",
    skin: "ice",
    color: "#8ae8ff",
    fxOptions: { reach: 56, height: 42 },
    offsetX: -28,
    desc: "Chills enemies & deals +24 HAZARD SLAM + Frozen on knockback.",
  },
};

export const HAZARD_LIST = Object.values(HAZARD_CATALOG);
export const HAZARD_CYCLE = ["toxic_puddle", "fire_ring", "ice_spikes"];

export const CLASS_DEFAULT_FAMILIAR = {
  spellblade: "wisp",
  frost_reaper: "bat",
  volt_artificer: "slime",
  void_warlock: "flying_skull",
  sun_paladin: "wisp",
  chronomancer: "wisp",
  blood_alchemist: "bat",
  blight_druid: "slime",
  astral_monk: "wisp",
  cinder_dragoon: "flying_skull",
};

export class FamiliarCompanion {
  constructor({ id = "wisp", x = 112, chaScore = 10, duration = 18.0, seed = 71, dmgMult = 1 } = {}) {
    const cfg = FAMILIAR_CATALOG[id] ?? FAMILIAR_CATALOG.wisp;
    const chaMod = Math.floor((chaScore - 10) / 2);

    this.id = cfg.id;
    this.name = cfg.name;
    this.fxId = cfg.fxId;
    this.x = x;
    this.y = cfg.y;
    this.seed = seed;
    this.duration = duration;
    this.age = 0;
    this.interval = cfg.interval;
    this.cooldown = Math.min(0.9, cfg.interval * 0.4);
    this.chaMod = chaMod;

    this.damage = Math.max(6, Math.round((cfg.baseDamage + chaMod * 3) * dmgMult));
    this.healHp = cfg.healHp > 0 ? Math.max(4, cfg.healHp + Math.max(0, chaMod) * 2) : 0;
    this.manaRestore = cfg.manaRestore > 0 ? cfg.manaRestore + Math.max(0, chaMod) : 0;
    this.statusFxId = cfg.statusFxId;
    this.spawnHazardId = cfg.spawnHazardId;
    this.impactFxId = cfg.impactFxId;
    this.color = cfg.color;

    this.mod = getEffect(this.fxId);
    this.fx = this.mod ? createFx(this.mod, { x: this.x, y: this.y, flip: false, seed: this.seed }) : null;
  }

  step(dt) {
    this.age += dt;
    this.cooldown -= dt;

    if (this.fx) {
      this.fx.update(dt);
      if (this.fx.done() && this.age < this.duration && this.mod) {
        this.fx = createFx(this.mod, { x: this.x, y: this.y, flip: false, seed: this.seed });
      }
    }

    let triggered = false;
    if (this.cooldown <= 0 && this.age < this.duration) {
      this.cooldown = this.interval;
      triggered = true;
    }

    return {
      triggered,
      damage: this.damage,
      healHp: this.healHp,
      manaRestore: this.manaRestore,
      statusFxId: this.statusFxId,
      spawnHazardId: this.spawnHazardId,
      impactFxId: this.impactFxId,
      color: this.color,
      expired: this.age >= this.duration,
    };
  }
}

export class FloorHazard {
  constructor({ id = "toxic_puddle", x = 278, y = FLOOR_Y, owner = "hero", seed = 83 } = {}) {
    const cfg = HAZARD_CATALOG[id] ?? HAZARD_CATALOG.toxic_puddle;
    this.id = cfg.id;
    this.name = cfg.name;
    this.fxId = cfg.fxId;
    this.x = x;
    this.y = y;
    this.owner = owner;
    this.seed = seed;
    this.duration = cfg.duration;
    this.age = 0;
    this.tickInterval = cfg.tickInterval;
    this.tickCooldown = 1.2;
    this.slamCooldown = 0;
    this.tickDamage = cfg.tickDamage;
    this.slamDamage = cfg.slamDamage;
    this.halfW = cfg.halfW;
    this.statusFxId = cfg.statusFxId;
    this.skin = cfg.skin;
    this.color = cfg.color;
    this.fxOptions = cfg.fxOptions ?? {};
    this.offsetX = cfg.offsetX ?? 0;

    this.mod = getEffect(this.fxId);
    this.fx = this._spawnFx();
  }

  _spawnFx() {
    if (!this.mod) return null;
    return createFx(this.mod, {
      x: this.x + this.offsetX,
      y: this.y,
      seed: this.seed,
      ...this.fxOptions,
    });
  }

  overlaps(targetRig) {
    if (!targetRig) return false;
    return Math.abs(targetRig.currentX() - this.x) <= this.halfW;
  }

  checkKnockbackSlam(targetRig) {
    if (!targetRig || this.slamCooldown > 0) return false;
    const isDisplaced = Math.abs(targetRig.knockX) >= 3.5 || Math.abs(targetRig.knockVx) >= 24;
    if (isDisplaced && this.overlaps(targetRig)) {
      this.slamCooldown = 0.75;
      return true;
    }
    return false;
  }

  step(dt) {
    this.age += dt;
    if (this.slamCooldown > 0) this.slamCooldown = Math.max(0, this.slamCooldown - dt);
    this.tickCooldown -= dt;

    if (this.fx) {
      this.fx.update(dt);
      if (this.fx.done() && this.age < this.duration) {
        this.fx = this._spawnFx();
      }
    }

    let tickReady = false;
    if (this.tickCooldown <= 0 && this.age < this.duration) {
      this.tickCooldown = this.tickInterval;
      tickReady = true;
    }

    return {
      tickReady,
      expired: this.age >= this.duration,
    };
  }
}
