// Karta postepu: maly plik z nickiem, statystykami i odkrytymi kafelkami.
// Wysylasz go znajomym przez dowolny komunikator - bez kont i serwerow.
// Znajomi wczytuja karte i widza Cie w rankingu oraz (opcjonalnie) na mapie.

import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

import { getDiscoveredAreaKm2 } from "./explorationProgress";
import { getProfile } from "./profile";
import { getJson, getNumber, setJson, STORAGE_KEYS } from "./storage";

export const FRIENDS_KEY = "mq_friends";

// Kolory znajomych na mapie - cieple, w klimacie MotoQuest (pomaranczowy = Ty).
export const FRIEND_COLORS = ["#ffd43b", "#5fdd7a", "#ff5c8a", "#f2f2f2", "#c38cff", "#ff8f3f"];

export type CardStats = {
  areaKm2: number;
  distanceKm: number;
  level: number;
  tiles: number;
  towns: number;
  trips: number;
  voivodeships: number;
  xp: number;
};

type ProgressCardFile = {
  app: "MotoQuest";
  type: "progress-card";
  v: 1;
  id: string;
  nick: string;
  exportedAt: string;
  stats: CardStats;
  tilesGz?: string;
  tiles?: string;
};

export type Friend = {
  id: string;
  nick: string;
  color: string;
  visible: boolean;
  exportedAt: string;
  importedAt: string;
  stats: CardStats;
  tiles: string[];
};

export function getMyStats(): CardStats {
  const tiles = getJson<string[]>(STORAGE_KEYS.tiles, []).length;
  const towns = getJson<string[]>(STORAGE_KEYS.towns, []).length;
  const achievements = getJson<Array<{ xp?: number }>>(STORAGE_KEYS.achievements, []);
  // Ten sam wzor co usePlayerStats.
  const xp = tiles * 25 + towns * 250 + achievements.reduce((sum, a) => sum + Number(a.xp || 0), 0);
  return {
    areaKm2: getDiscoveredAreaKm2(tiles),
    distanceKm: Math.round(getNumber(STORAGE_KEYS.distance) * 10) / 10,
    level: Math.floor(xp / 1000) + 1,
    tiles,
    towns,
    trips: getJson<unknown[]>(STORAGE_KEYS.trips, []).length,
    voivodeships: getJson<string[]>(STORAGE_KEYS.voivodeships, []).length,
    xp,
  };
}

/* --------------------------------------------------------- kompresja */

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

async function gzip(text: string) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return bytesToBase64(new Uint8Array(await new Response(stream).arrayBuffer()));
}

async function gunzip(base64: string) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}

/* ------------------------------------------------------------- tworzenie */

export async function buildMyCard() {
  const nick = getProfile().nickname || "MotoManiak";
  const tilesText = getJson<string[]>(STORAGE_KEYS.tiles, []).join(";");
  const card: ProgressCardFile = {
    app: "MotoQuest",
    type: "progress-card",
    v: 1,
    id: localStorage.getItem("mq_local_user_id") || "nieznany",
    nick,
    exportedAt: new Date().toISOString(),
    stats: getMyStats(),
  };
  if (typeof CompressionStream === "function") card.tilesGz = await gzip(tilesText);
  else card.tiles = tilesText;
  return { card, text: JSON.stringify(card) };
}

function safeFileName(nick: string) {
  return nick.replace(/[łŁ]/g, "l").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 30) || "gracz";
}

// Systemowe "Udostępnij" (WhatsApp, Messenger, e-mail...). W przegladarce: pobranie pliku.
export async function shareMyCard() {
  const { card, text } = await buildMyCard();
  const fileName = `MotoQuest-karta-${safeFileName(card.nick)}.json`;

  if (Capacitor.isNativePlatform()) {
    await Filesystem.writeFile({
      path: fileName,
      data: text,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    const { uri } = await Filesystem.getUri({ path: fileName, directory: Directory.Cache });
    await Share.share({
      title: "Moja karta MotoQuest",
      text: `${card.nick}: ${card.stats.areaKm2.toFixed(1)} km² odkryte, ${card.stats.towns} miejscowości. Wczytaj w MotoQuest: Ranking -> Dodaj kartę znajomego.`,
      files: [uri],
      dialogTitle: "Wyślij kartę postępu",
    });
    return;
  }

  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/* ------------------------------------------------------------ wczytywanie */

export function getFriends() {
  return getJson<Friend[]>(FRIENDS_KEY, []);
}

export function saveFriends(friends: Friend[]) {
  setJson(FRIENDS_KEY, friends);
  window.dispatchEvent(new Event("motoquest-progress-updated"));
}

export async function importFriendCard(text: string) {
  let parsed: ProgressCardFile;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("To nie jest karta MotoQuest.");
  }
  if (!parsed || parsed.app !== "MotoQuest" || parsed.type !== "progress-card" || !parsed.id) {
    throw new Error("To nie jest karta MotoQuest.");
  }
  if (parsed.id === localStorage.getItem("mq_local_user_id")) {
    throw new Error("To Twoja własna karta.");
  }

  const tilesText = parsed.tilesGz ? await gunzip(parsed.tilesGz) : parsed.tiles || "";
  const tiles = tilesText.split(";").filter((tile) => /^-?\d+_-?\d+$/.test(tile));
  const friends = getFriends();
  const existing = friends.find((friend) => friend.id === parsed.id);

  if (existing && existing.exportedAt > parsed.exportedAt) {
    throw new Error(`Masz już nowszą kartę gracza ${existing.nick}.`);
  }

  const usedColors = new Set(friends.map((friend) => friend.color));
  const friend: Friend = {
    id: parsed.id,
    nick: String(parsed.nick || "Znajomy").slice(0, 30),
    color: existing?.color ?? FRIEND_COLORS.find((c) => !usedColors.has(c)) ?? FRIEND_COLORS[friends.length % FRIEND_COLORS.length],
    visible: existing?.visible ?? true,
    exportedAt: parsed.exportedAt,
    importedAt: new Date().toISOString(),
    stats: parsed.stats,
    tiles,
  };

  saveFriends(existing ? friends.map((f) => (f.id === friend.id ? friend : f)) : [...friends, friend]);
  return { friend, updated: Boolean(existing) };
}
