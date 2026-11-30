// Smart 3D IK Pose & Stance Archetypes using pixelfx's 3D bone solver (rig.js).
// Every generated pose sequence aligns hand positions with effect release points and stays within bone reach (shortfall <= 3.5).

import { READY } from "../../vendor/pixelfx/src/core/poses.js";
import { shortfall, STAND } from "../../vendor/pixelfx/src/core/rig.js";

export const WEAPONS = [
  "none",
  "sword",
  "greatsword",
  "dagger",
  "spear",
  "hammer",
  "scythe",
  "claw",
  "bow",
  "pistol",
  "launcher",
];

// Keep hands within ~15px of shoulders (shoulders sit around y = -28, x = +-4).
function clampHand(x, y, baseX = 4, baseY = -28, maxReach = 14.5) {
  const dx = x - baseX;
  const dy = y - baseY;
  const d = Math.hypot(dx, dy);
  if (d <= maxReach || d < 1e-4) return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  const k = maxReach / d;
  return [Math.round((baseX + dx * k) * 10) / 10, Math.round((baseY + dy * k) * 10) / 10];
}

export const STANCES = {
  spell_hurl: {
    id: "spell_hurl",
    label: "Arcane Hurl",
    defaultWeapon: "none",
    twoHanded: false,
    weight: 1.0,
    buildPoses({ windupDur, releaseT, hitT, recoveryDur, dashDist = 0 }) {
      const w = Math.max(0.22, windupDur);
      const t0 = -w;
      const guard = { ...READY, x: 0 };
      const charge = { ...READY, x: -3, crouch: 4, lean: -3, fx: -7, fy: -27, bx: 12, by: -21, ffx: 6, fbx: -8 };
      const cock = { ...READY, x: -4, crouch: 5, lean: -4, fx: -9, fy: -29, bx: 9, by: -24, ffx: 6, fbx: -8 };
      const [hx, hy] = clampHand(16 + Math.min(4, dashDist * 0.1), -23, 5, -26, 14);
      const release = {
        ...READY,
        x: Math.min(18, dashDist * 0.25),
        crouch: 4,
        lean: 5,
        fx: hx,
        fy: hy,
        bx: -5,
        by: -22,
        ffx: 11,
        fbx: -9,
        toeB: true,
        ghost: dashDist > 16 ? 1 : 0,
      };
      const follow = { ...release, crouch: 3, lean: 3, fx: hx - 2, fy: hy + 1 };
      return [
        [t0, guard],
        [t0 * 0.55, charge],
        [Math.min(-0.04, releaseT - 0.04), cock],
        [releaseT, release, "snap"],
        [Math.max(releaseT + 0.16, hitT), follow],
        [Math.max(releaseT + 0.2, hitT) + recoveryDur, guard],
      ];
    },
  },

  overhead_cleave: {
    id: "overhead_cleave",
    label: "Overhead Cleave",
    defaultWeapon: "greatsword",
    twoHanded: true,
    weight: 1.35,
    buildPoses({ windupDur, releaseT, hitT, recoveryDur, weapon = "greatsword", two = true, dashDist = 28 }) {
      const w = Math.max(0.28, windupDur);
      const wpn = weapon === "none" ? undefined : weapon;
      const guard = { ...READY, weapon: wpn, two, fx: 10, fy: -19, sa: -0.8 };
      const raise = {
        ...guard,
        x: -3,
        crouch: 4,
        lean: -4,
        fx: -8,
        fy: -33,
        bx: 6,
        by: -28,
        sa: -2.4,
        armsFront: true,
      };
      const stepX = Math.min(dashDist, 42);
      const slash = {
        ...guard,
        x: stepX,
        crouch: 5,
        lean: 6,
        fx: 15,
        fy: -18,
        bx: 11,
        by: -19,
        sa: 0.45,
        ffx: 12,
        fbx: -10,
        toeB: true,
        ghost: 1,
      };
      const settle = { ...slash, crouch: 4, lean: 4, sa: 0.65, ghost: 0 };
      const recStart = Math.max(releaseT + 0.22, hitT + 0.08);
      return [
        [-w, guard],
        [-w * 0.35, raise],
        [releaseT, slash, "snap"],
        [recStart, settle],
        [recStart + recoveryDur, guard],
      ];
    },
  },

  scythe_reap: {
    id: "scythe_reap",
    label: "Reaper Sweep",
    defaultWeapon: "scythe",
    twoHanded: true,
    weight: 1.25,
    buildPoses({ windupDur, releaseT, hitT, recoveryDur, weapon = "scythe", two = true, dashDist = 36 }) {
      const w = Math.max(0.25, windupDur);
      const wpn = weapon === "none" ? undefined : weapon;
      const guard = { ...READY, weapon: wpn, two, fx: 8, fy: -18, sa: -1.1 };
      const drawBack = {
        ...guard,
        x: -4,
        crouch: 5,
        lean: -3,
        turn: 1.0,
        fx: -10,
        fy: -25,
        bx: 4,
        by: -22,
        sa: -2.7,
        armsFront: true,
      };
      const stepX = Math.min(dashDist, 46);
      const sweep = {
        ...guard,
        x: stepX,
        crouch: 5,
        lean: 5,
        yaw: 0.4,
        fx: 15,
        fy: -20,
        bx: 10,
        by: -21,
        sa: 0.3,
        ffx: 12,
        fbx: -10,
        ghost: 1,
      };
      const follow = { ...sweep, yaw: 0, lean: 2, sa: 0.75, ghost: 0 };
      const recStart = Math.max(releaseT + 0.2, hitT + 0.06);
      return [
        [-w, guard],
        [-w * 0.3, drawBack],
        [releaseT, sweep, "snap"],
        [recStart, follow],
        [recStart + recoveryDur, guard],
      ];
    },
  },

  bow_shot: {
    id: "bow_shot",
    label: "Arcane Bow Draw",
    defaultWeapon: "bow",
    twoHanded: false,
    weight: 0.9,
    buildPoses({ windupDur, releaseT, hitT, recoveryDur, weapon = "bow" }) {
      const w = Math.max(0.24, windupDur);
      const wpn = weapon === "none" ? "bow" : weapon;
      const ready = { ...READY, weapon: wpn, fx: 11, fy: -23, bx: 10, by: -23, sa: 0, pull: 0, nocked: false };
      const draw = {
        ...ready,
        x: -2,
        crouch: 3,
        lean: -2,
        fx: 14,
        fy: -25,
        bx: -3,
        by: -24,
        pull: 8,
        nocked: true,
        ffx: 8,
        fbx: -8,
      };
      const fire = {
        ...ready,
        x: -3,
        crouch: 3,
        lean: -1,
        fx: 15,
        fy: -25,
        bx: -6,
        by: -24,
        pull: 0,
        nocked: false,
        ffx: 8,
        fbx: -8,
      };
      const recStart = Math.max(releaseT + 0.25, hitT + 0.05);
      return [
        [-w, ready],
        [-w * 0.2, draw],
        [releaseT, fire, "snap"],
        [recStart, fire],
        [recStart + recoveryDur, ready],
      ];
    },
  },

  rapid_flurry: {
    id: "rapid_flurry",
    label: "Shadow Flurry",
    defaultWeapon: "dagger",
    twoHanded: false,
    weight: 0.75,
    buildPoses({ windupDur, releaseT, hitT, recoveryDur, weapon = "dagger", dashDist = 34 }) {
      const w = Math.max(0.16, windupDur);
      const wpn = weapon === "none" ? undefined : weapon;
      const guard = { ...READY, weapon: wpn, offWeapon: wpn, fx: 10, fy: -19, bx: 8, by: -20, sa: -0.4, sb: 0.3 };
      const coil = { ...guard, x: -3, crouch: 6, lean: 4, fx: -6, fy: -17, bx: -4, by: -18, sa: -2.4, sb: -2.2 };
      const stepX = Math.min(dashDist, 42);
      const strike1 = { ...guard, x: stepX * 0.6, crouch: 4, lean: 6, fx: 16, fy: -22, bx: -5, by: -20, sa: 0.15, sb: -2.5, ghost: 1 };
      const strike2 = { ...guard, x: stepX, crouch: 4, lean: 5, fx: -4, fy: -20, bx: 15, by: -22, sa: -2.4, sb: 0.2, ghost: 1 };
      const recStart = Math.max(releaseT + 0.22, hitT + 0.05);
      return [
        [-w, guard],
        [-w * 0.3, coil],
        [releaseT, strike1, "snap"],
        [releaseT + 0.09, strike2, "snap"],
        [recStart, { ...strike2, ghost: 0 }],
        [recStart + recoveryDur, guard],
      ];
    },
  },

  ground_slam: {
    id: "ground_slam",
    label: "Meteor Slam",
    defaultWeapon: "hammer",
    twoHanded: true,
    weight: 1.5,
    buildPoses({ windupDur, releaseT, hitT, recoveryDur, weapon = "hammer", two = true, dashDist = 30 }) {
      const w = Math.max(0.32, windupDur);
      const wpn = weapon === "none" ? undefined : weapon;
      const guard = { ...READY, weapon: wpn, two, fx: 9, fy: -18, sa: -0.9 };
      const leap = {
        ...guard,
        x: dashDist * 0.45,
        y: -14,
        crouch: 5,
        lean: -3,
        fx: -6,
        fy: -35,
        bx: 5,
        by: -30,
        sa: -2.6,
        ffx: 8,
        ffy: -6,
        fbx: -7,
        fby: -5,
        ghost: 1,
      };
      const slam = {
        ...guard,
        x: Math.min(dashDist, 40),
        y: 0,
        crouch: 8,
        lean: 7,
        fx: 14,
        fy: -12,
        bx: 10,
        by: -14,
        sa: 0.35,
        ffx: 12,
        fbx: -10,
        ghost: 0,
      };
      const recStart = Math.max(releaseT + 0.25, hitT + 0.1);
      return [
        [-w, guard],
        [-w * 0.4, leap],
        [releaseT, slam, "snap"],
        [recStart, { ...slam, crouch: 6, lean: 4 }],
        [recStart + recoveryDur, guard],
      ];
    },
  },

  sky_call: {
    id: "sky_call",
    label: "Celestial Invocation",
    defaultWeapon: "spear",
    twoHanded: false,
    weight: 1.1,
    buildPoses({ windupDur, releaseT, hitT, recoveryDur, weapon = "none" }) {
      const w = Math.max(0.26, windupDur);
      const wpn = weapon === "none" ? undefined : weapon;
      const guard = { ...READY, weapon: wpn, fx: 9, fy: -20, sa: -1.3 };
      const invoke = {
        ...guard,
        crouch: 2,
        lean: -3,
        turn: 1.15,
        fx: -5,
        fy: -37,
        bx: 9,
        by: -34,
        sa: -1.55,
        hy: -1.2,
      };
      const command = {
        ...guard,
        crouch: 4,
        lean: 4,
        fx: 15,
        fy: -23,
        bx: -4,
        by: -22,
        sa: 0.1,
      };
      const recStart = Math.max(releaseT + 0.25, hitT + 0.08);
      return [
        [-w, guard],
        [-w * 0.35, invoke],
        [releaseT, command, "snap"],
        [recStart, command],
        [recStart + recoveryDur, guard],
      ];
    },
  },

  void_channel: {
    id: "void_channel",
    label: "Void Gunner / Cannon",
    defaultWeapon: "pistol",
    twoHanded: false,
    weight: 1.0,
    buildPoses({ windupDur, releaseT, hitT, recoveryDur, weapon = "pistol" }) {
      const w = Math.max(0.2, windupDur);
      const wpn = weapon === "none" ? "pistol" : weapon;
      const guard = { ...READY, weapon: wpn, fx: 10, fy: -21, sa: -0.2 };
      const brace = { ...guard, x: -3, crouch: 5, lean: -2, fx: 11, fy: -23, bx: 7, by: -21, sa: 0 };
      const recoil = { ...guard, x: -6, crouch: 4, lean: -5, fx: 12, fy: -26, bx: -4, by: -20, sa: -0.38, ffx: 9, fbx: -8 };
      const recStart = Math.max(releaseT + 0.22, hitT + 0.06);
      return [
        [-w, guard],
        [-w * 0.3, brace],
        [releaseT, recoil, "snap"],
        [recStart, brace],
        [recStart + recoveryDur, guard],
      ];
    },
  },
};

export const STANCE_LIST = Object.values(STANCES);

export function validatePoseTrack(poses) {
  const issues = [];
  for (const [t, pose] of poses) {
    const full = { ...STAND, ...pose };
    const s = shortfall(full);
    if (s > 3.5) {
      issues.push({ t, shortfall: s, message: `Hand shortfall ${s.toFixed(2)}px exceeds 3.5px limit at t=${t}` });
    }
  }
  return issues;
}
