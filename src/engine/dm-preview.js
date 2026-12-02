// Live DM Room Diorama Preview: renders backdrop, weather, floor hazard, Hero & Guardian inside DM Studio.

import { STAGE_W, STAGE_H, FLOOR_Y, CombatantRig } from "./combatant.js";
import { ArenaStage } from "./stage.js";
import { compileRecipe, normalizeRecipe } from "./recipe.js";
import { FloorHazard } from "../game/party-hazards.js";

const TWO_HANDED_WEAPONS = new Set(["greatsword", "scythe", "hammer", "spear"]);

export class DmRoomPreviewStage {
  constructor() {
    this.w = STAGE_W;
    this.h = STAGE_H;
    this.stage = new ArenaStage();
    this.hero = new CombatantRig({
      id: "dm-hero",
      name: "Kaelen",
      x: 78,
      flip: false,
      tint: "#4ce8d8",
      weapon: "sword",
    });
    this.enemy = new CombatantRig({
      id: "dm-guardian",
      name: "Guardian",
      x: 272,
      flip: true,
      tint: "#ff5a50",
      weapon: "sword",
    });
    this.hazards = [];
    this.signatureRecipe = null;
    this.compiled = null;
    this.attackT = null;
    this.fxSpawned = false;
    this.demoCooldown = 2.8;
  }

  syncRoom(room, heroProfile = null) {
    if (!room) return;
    if (heroProfile) {
      this.hero.name = heroProfile.name ?? "Kaelen";
      this.hero.setTint(heroProfile.tint ?? "#4ce8d8");
      this.hero.weapon = heroProfile.weapon ?? "sword";
      this.hero.twoHanded = !!heroProfile.twoHanded;
      this.hero.setCosmetics(heroProfile.cosmetics, heroProfile.classId ?? "spellblade");
    }

    this.stage.setBackdrop(room.backdrop ?? "ground");
    this.stage.setWeather(room.weather ?? "none");
    this.stage.setCritters(room.phase2Enabled ? [{ id: "critters/eyeball", x: 306, y: 138, flip: true }] : []);

    this.enemy.name = room.enemyName ?? "Guardian";
    this.enemy.setTint(room.enemyTint ?? "#ff5a50");
    this.enemy.weapon = room.enemyWeapon ?? "sword";
    this.enemy.twoHanded = TWO_HANDED_WEAPONS.has(this.enemy.weapon);
    this.enemy.setCosmetics(
      room.phase2Enabled
        ? { headgear: "warlock_horns", backgear: "wings", aura: "void" }
        : { headgear: "plume", backgear: "cape", aura: "flame" }
    );

    if (room.startingHazard && room.startingHazard !== "none") {
      this.hazards = [new FloorHazard({ id: room.startingHazard, x: 268, y: FLOOR_Y, owner: "enemy", seed: 47 })];
    } else {
      this.hazards = [];
    }
    this.stage.setHazards(this.hazards);

    this.signatureRecipe = normalizeRecipe(room.enemyMoveRecipe);
    this.compiled = compileRecipe(this.signatureRecipe, { targetX: 194 });
  }

  triggerGuardianPreview() {
    if (!this.compiled) return;
    const startT = this.compiled.act.poses[0][0];
    this.attackT = startT;
    this.fxSpawned = false;
    this.enemy.startPoseTrack(this.compiled.act.poses, startT, this.signatureRecipe.weapon, this.signatureRecipe.twoHanded);
    this.stage.addPopup(this.signatureRecipe.name.toUpperCase(), this.enemy.baseX, FLOOR_Y - 56, "#ffe27a");
  }

  step(dt) {
    for (const h of this.hazards) h.step(dt);
    this.stage.step(dt, [this.hero, this.enemy]);

    if (this.attackT !== null && this.compiled) {
      this.attackT += dt;
      this.enemy.moveT = this.attackT;
      if (!this.fxSpawned && this.attackT >= 0) {
        this.fxSpawned = true;
        this.stage.spawnEffect(this.compiled, {
          x: this.enemy.baseX,
          y: FLOOR_Y,
          flip: true,
          seed: this.signatureRecipe.seed ?? 7,
        });
      }
      if (this.attackT >= this.compiled.meta.duration) {
        this.enemy.clearPoseTrack();
        this.attackT = null;
        this.demoCooldown = 3.2;
      }
    } else {
      this.demoCooldown -= dt;
      if (this.demoCooldown <= 0) {
        this.triggerGuardianPreview();
      }
    }
  }

  render() {
    return this.stage.render([this.hero, this.enemy]);
  }
}
