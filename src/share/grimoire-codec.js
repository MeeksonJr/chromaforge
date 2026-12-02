// Lossless URL-safe Grimoire & Move Recipe serializer using fflate deflateSync / inflateSync.

import { deflateSync, inflateSync, strToU8, strFromU8 } from "fflate";
import { normalizeRecipe } from "../engine/recipe.js";
import { normalizeDmCampaign } from "../game/dm-campaign.js";

function toBase64Url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const b64 = typeof btoa === "function" ? btoa(bin) : Buffer.from(bytes).toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str) {
  let b64 = str.replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4) b64 += "=";
  if (typeof atob === "function") {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(b64, "base64"));
}

export function encodeGrimoire(payload) {
  const json = JSON.stringify(payload);
  const compressed = deflateSync(strToU8(json), { level: 9 });
  return toBase64Url(compressed);
}

export function decodeGrimoire(token) {
  const bytes = fromBase64Url(token.trim());
  const json = strFromU8(inflateSync(bytes));
  return JSON.parse(json);
}

export function encodeMoveToken(recipe) {
  return encodeGrimoire({ v: 1, kind: "move", recipe: normalizeRecipe(recipe) });
}

export function decodeMoveToken(token) {
  const data = decodeGrimoire(token);
  if (data?.kind === "move" && data.recipe) return normalizeRecipe(data.recipe);
  throw new Error("Invalid ChromaForge move token");
}

export function encodeBuildToken(grimoireMoves, heroName = "ChromaMancer", heroMeta = null) {
  const payload = {
    v: 1,
    kind: "grimoire",
    heroName,
    moves: grimoireMoves.map((m) => normalizeRecipe(m)),
  };
  if (heroMeta) {
    payload.heroMeta = {
      classId: heroMeta.classId,
      tint: heroMeta.tint,
      cosmetics: heroMeta.cosmetics,
      relics: heroMeta.relics,
    };
  }
  return encodeGrimoire(payload);
}

export function decodeBuildToken(token) {
  const data = decodeGrimoire(token);
  if (data?.kind === "grimoire" && Array.isArray(data.moves)) {
    return {
      heroName: data.heroName ?? "Ghost Duelist",
      moves: data.moves.map((m) => normalizeRecipe(m)),
      heroMeta: data.heroMeta ?? null,
    };
  }
  throw new Error("Invalid ChromaForge grimoire token");
}

export function encodeCampaignToken(campaign) {
  return encodeGrimoire({
    v: 1,
    kind: "campaign",
    campaign: normalizeDmCampaign(campaign),
  });
}

export function decodeCampaignToken(token) {
  const data = decodeGrimoire(token);
  if (data?.kind === "campaign" && data.campaign) {
    return normalizeDmCampaign(data.campaign);
  }
  throw new Error("Invalid ChromaForge campaign token");
}
