// MotoQuest offline: lokalny zamiennik klienta Supabase.
// Udostepnia ten sam podzbior API (auth, from, rpc, storage, functions),
// ale wszystkie dane trzyma w telefonie (localStorage + pliki aplikacji).
// Brak kont, brak serwerow.

import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";

import { getBigStoreEntries } from "./bigStore";
import { LOCAL_MISSION_CITIES } from "./localSeedCities";

type Row = Record<string, unknown>;
type Result<T = unknown> = { data: T; error: { message: string } | null };

const USER_ID_KEY = "mq_local_user_id";
const DB_PREFIX = "mq_local_db:";
const MEDIA_BASE_KEY = "mq_local_media_base";
const MEDIA_WEB_KEY = "mq_local_media_web";

/* ---------------------------------------------------------------- user */

function getLocalUserId() {
  let id = localStorage.getItem(USER_ID_KEY);

  if (!id) {
    id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `local-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    localStorage.setItem(USER_ID_KEY, id);
  }

  return id;
}

function getLocalUser() {
  let nickname = "MotoManiak";

  try {
    const profile = JSON.parse(localStorage.getItem("mq_profile") || "{}");
    if (typeof profile.nickname === "string" && profile.nickname.trim()) {
      nickname = profile.nickname.trim();
    }
  } catch {
    // ignore
  }

  return {
    id: getLocalUserId(),
    is_anonymous: false,
    email: null,
    user_metadata: { username: nickname },
  };
}

const offlineError = {
  message: "MotoQuest dziala offline - konta nie sa potrzebne.",
};

/* ------------------------------------------------------- seed (missions) */

const SPECIAL_BADGES: Row[] = [
  ["nocny-wilk", "Nocny Wilk", "MotoShot przy charakterystycznym miejscu po zmroku.", "moon", 2000],
  ["lowca-wschodow", "Lowca Wschodow Slonca", "Zdjecie motocykla podczas wschodu slonca.", "sunrise", 2000],
  ["lowca-burz", "Lowca Burz", "Zdjecie motocykla podczas burzy.", "storm", 2500],
  ["lodowy-jezdziec", "Lodowy Jezdziec", "Jazda motocyklem w zimowych warunkach.", "snow", 2500],
  ["krol-przeleczy", "Krol Przeleczy", "Odkrywanie przeleczy gorskich.", "mountain", 3000],
  ["pogromca-zamkow", "Pogromca Zamkow", "Odwiedzanie polskich zamkow.", "castle", 3000],
  ["zdobywca-wybrzeza", "Zdobywca Wybrzeza", "Odkrywanie punktow polskiego wybrzeza.", "coast", 3000],
].map(([slug, name, description, icon, xp]) => ({
  id: slug,
  slug,
  name,
  description,
  icon,
  xp,
}));

const CITY_TEMPLATES: Array<[string, string, string, string, string, number, number, number, boolean, boolean, number]> = [
  ["serce-miasta", "Serce miasta", "Dotrzyj do historycznego centrum i odkryj jego charakter", "explore", "centrum", 0, 0, 1800, false, false, 300],
  ["miejski-kadr", "Pocztowka z trasy", "Zrob wyrazne zdjecie charakterystycznego miejsca", "photo", "punkt miejski", 0.004, 0.003, 2200, true, false, 450],
  ["motocyklowy-kadr", "Maszyna i miasto", "Uwiecznij motocykl podczas miejskiej wyprawy", "motoshot", "centrum", -0.003, 0.004, 2400, true, true, 650],
  ["zielony-przystanek", "Zielony przystanek", "Odszukaj park, bulwar lub spokojny punkt odpoczynku", "poi", "teren rekreacyjny", 0.006, -0.004, 2500, false, false, 350],
  ["petla-odkrywcy", "Petla odkrywcy", "Przejedz przez przeciwlegle czesci miasta i zakoncz petle", "ride", "trasa miejska", -0.006, -0.005, 2800, false, true, 550],
];

let seedCache: { cities: Row[]; missions: Row[] } | null = null;

function buildSeed() {
  if (seedCache) return seedCache;

  const cities: Row[] = LOCAL_MISSION_CITIES.map(([slug, name, voivodeship, lat, lon]) => ({
    id: slug,
    slug,
    name,
    voivodeship,
    center_lat: lat,
    center_lon: lon,
    active_missions: 10,
    required_missions: 5,
    completion_xp: 5000,
  }));

  const missions: Row[] = [];
  const base = (city: Row, slug: string) => ({
    id: `${city.slug}--${slug}`,
    city_id: city.id,
    slug,
    is_special: false,
    special_badge_id: null,
    verification_prompt: null,
  });

  for (const city of cities) {
    const lat = Number(city.center_lat);
    const lon = Number(city.center_lon);
    const name = String(city.name);

    missions.push({
      ...base(city, "foto-symbol-miasta"),
      title: `Symbol miasta: ${name}`,
      description: "Sfotografuj rozpoznawalny symbol lub charakterystyczne miejsce miasta.",
      mission_type: "photo",
      target_name: `rozpoznawalny symbol miasta ${name}`,
      target_lat: lat,
      target_lon: lon,
      radius_m: 1800,
      photo_required: true,
      motorcycle_required: false,
      xp: 400,
    });
    missions.push({
      ...base(city, "motoshot-centrum"),
      title: `MotoShot: ${name}`,
      description: "Zrob zdjecie swojego motocykla przy rozpoznawalnym miejscu miasta.",
      mission_type: "motoshot",
      target_name: `centrum miasta ${name}`,
      target_lat: lat,
      target_lon: lon,
      radius_m: 2000,
      photo_required: true,
      motorcycle_required: true,
      xp: 600,
    });

    const points = Number(city.active_missions) + 5 - 2;
    for (let no = 1; no <= points; no += 1) {
      const angle = (no / Math.max(points, 1)) * 2 * Math.PI;
      const radiusDeg = 0.01 + (no % 5) * 0.004;
      const slug = `punkt-${String(no).padStart(2, "0")}`;
      missions.push({
        ...base(city, slug),
        title: `Punkt odkrywcy ${no}`,
        description: `Dotrzyj do wyznaczonego punktu w miescie ${name}.`,
        mission_type: "explore",
        target_name: `punkt odkrywcy ${no} - ${name}`,
        target_lat: lat + Math.sin(angle) * radiusDeg,
        target_lon:
          lon + (Math.cos(angle) * radiusDeg) / Math.max(Math.cos((lat * Math.PI) / 180), 0.35),
        radius_m: 300,
        photo_required: false,
        motorcycle_required: false,
        xp: 250,
      });
    }

    for (const [slug, title, description, kind, target, dLat, dLon, radius, photo, moto, xp] of CITY_TEMPLATES) {
      missions.push({
        ...base(city, slug),
        title: `${title} - ${name}`,
        description: `${description} w miescie ${name}`,
        mission_type: kind,
        target_name: target,
        target_lat: lat + dLat,
        target_lon: lon + dLon,
        radius_m: radius,
        photo_required: photo,
        motorcycle_required: moto,
        xp,
      });
    }
  }

  const warszawa = cities.find((city) => city.slug === "warszawa");
  if (warszawa) {
    missions.push({
      ...base(warszawa, "specjalna-nocny-wilk"),
      title: "Nocny Wilk",
      description: "Zrob zdjecie motocykla przy charakterystycznym miejscu po zmroku.",
      mission_type: "motoshot",
      target_name: "nocna Warszawa",
      target_lat: warszawa.center_lat,
      target_lon: warszawa.center_lon,
      radius_m: 2500,
      photo_required: true,
      motorcycle_required: true,
      xp: 2000,
      is_special: true,
      special_badge_id: "nocny-wilk",
    });
  }

  seedCache = { cities, missions };
  return seedCache;
}

const SEED_TABLES: Record<string, () => Row[]> = {
  mq_cities: () => buildSeed().cities,
  mq_city_missions: () => buildSeed().missions,
  mq_special_badges: () => SPECIAL_BADGES,
};

/* ----------------------------------------------------------- local db */

function readTable(table: string): Row[] {
  const seed = SEED_TABLES[table];
  if (seed) return seed();

  try {
    const raw = localStorage.getItem(DB_PREFIX + table);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeTable(table: string, rows: Row[]) {
  if (SEED_TABLES[table]) return;
  localStorage.setItem(DB_PREFIX + table, JSON.stringify(rows));
}

function likeToRegExp(pattern: string) {
  const escaped = pattern
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/%/g, ".*")
    .replace(/_/g, ".");
  return new RegExp(`^${escaped}$`, "i");
}

type Filter = (row: Row) => boolean;

class LocalQuery implements PromiseLike<Result> {
  private filters: Filter[] = [];
  private orders: Array<{ column: string; ascending: boolean }> = [];
  private limitCount: number | null = null;
  private columns: string[] | null = null;
  private single: "maybe" | "one" | null = null;
  private mode: "select" | "upsert" | "insert" | "delete" = "select";
  private payload: Row[] = [];
  private conflictKeys: string[] = ["id"];

  constructor(private table: string) {}

  select(columns?: string) {
    if (this.mode === "select" && columns && columns.trim() !== "*") {
      this.columns = columns.split(",").map((c) => c.trim()).filter(Boolean);
    }
    return this;
  }

  eq(column: string, value: unknown) {
    this.filters.push((row) => row[column] === value);
    return this;
  }

  neq(column: string, value: unknown) {
    this.filters.push((row) => row[column] !== value);
    return this;
  }

  in(column: string, values: unknown[]) {
    this.filters.push((row) => values.includes(row[column]));
    return this;
  }

  ilike(column: string, pattern: string) {
    const re = likeToRegExp(pattern);
    this.filters.push((row) => re.test(String(row[column] ?? "")));
    return this;
  }

  order(column: string, options?: { ascending?: boolean }) {
    this.orders.push({ column, ascending: options?.ascending !== false });
    return this;
  }

  limit(count: number) {
    this.limitCount = count;
    return this;
  }

  maybeSingle() {
    this.single = "maybe";
    return this;
  }

  singleRow() {
    this.single = "one";
    return this;
  }

  upsert(rows: Row | Row[], options?: { onConflict?: string }) {
    this.mode = "upsert";
    this.payload = Array.isArray(rows) ? rows : [rows];
    if (options?.onConflict) {
      this.conflictKeys = options.onConflict.split(",").map((k) => k.trim());
    }
    return this;
  }

  insert(rows: Row | Row[]) {
    this.mode = "insert";
    this.payload = Array.isArray(rows) ? rows : [rows];
    return this;
  }

  delete() {
    this.mode = "delete";
    return this;
  }

  private execute(): Result {
    let rows = readTable(this.table);

    if (this.mode === "upsert" || this.mode === "insert") {
      const keyOf = (row: Row) => this.conflictKeys.map((k) => String(row[k])).join("|");
      const next = [...rows];
      for (const item of this.payload) {
        const index = next.findIndex((row) => keyOf(row) === keyOf(item));
        if (index >= 0) {
          if (this.mode === "upsert") next[index] = { ...next[index], ...item };
        } else {
          next.push({ ...item });
        }
      }
      writeTable(this.table, next);
      return { data: this.payload, error: null };
    }

    if (this.mode === "delete") {
      const kept = rows.filter((row) => !this.filters.every((f) => f(row)));
      writeTable(this.table, kept);
      return { data: null, error: null };
    }

    rows = rows.filter((row) => this.filters.every((f) => f(row)));

    if (this.orders.length) {
      rows = [...rows].sort((a, b) => {
        for (const { column, ascending } of this.orders) {
          const av = a[column];
          const bv = b[column];
          if (av === bv) continue;
          const cmp = String(av ?? "").localeCompare(String(bv ?? ""), "pl", { numeric: true });
          return ascending ? cmp : -cmp;
        }
        return 0;
      });
    }

    if (this.limitCount !== null) rows = rows.slice(0, this.limitCount);

    if (this.columns) {
      const cols = this.columns;
      rows = rows.map((row) => Object.fromEntries(cols.map((c) => [c, row[c] ?? null])));
    }

    if (this.single) {
      if (this.single === "one" && rows.length !== 1) {
        return { data: null, error: { message: "Brak rekordu." } };
      }
      return { data: rows[0] ?? null, error: null };
    }

    return { data: rows, error: null };
  }

  then<TResult1 = Result, TResult2 = never>(
    onfulfilled?: ((value: Result) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): PromiseLike<TResult1 | TResult2> {
    let result: Result;
    try {
      result = this.execute();
    } catch (error) {
      result = {
        data: null,
        error: { message: error instanceof Error ? error.message : "Blad lokalnej bazy." },
      };
    }
    return Promise.resolve(result).then(onfulfilled, onrejected);
  }
}

/* --------------------------------------------------------------- rpc */

function hashString(value: string) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function assignCityMissions(cityId: string) {
  const userId = getLocalUserId();
  const city = readTable("mq_cities").find((row) => row.id === cityId);
  if (!city) return;

  const assignments = readTable("mq_mission_assignments");
  const already = assignments.filter((row) => row.user_id === userId);
  const missions = readTable("mq_city_missions").filter(
    (row) => row.city_id === cityId && !row.is_special
  );
  const assignedInCity = missions.filter((m) => already.some((a) => a.mission_id === m.id));
  const limit = Number(city.active_missions || 10);

  if (assignedInCity.length >= limit) return;

  const picked = [...missions]
    .sort((a, b) => hashString(String(a.id) + userId) - hashString(String(b.id) + userId))
    .slice(0, limit)
    .filter((m) => !already.some((a) => a.mission_id === m.id))
    .map((m) => ({ user_id: userId, mission_id: m.id, assigned_at: new Date().toISOString() }));

  writeTable("mq_mission_assignments", [...assignments, ...picked]);
}

async function rpc(name: string, params?: Row): Promise<Result> {
  if (name === "mq_assign_city_missions") {
    assignCityMissions(String(params?.p_city_id ?? ""));
    return { data: null, error: null };
  }

  if (name === "mq_real_player_leaderboard") {
    return { data: [], error: null };
  }

  return { data: null, error: { message: `Nieznana funkcja lokalna: ${name}` } };
}

/* --------------------------------------------------------- functions */

function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function verifyMission(body: Row): Row {
  const userId = getLocalUserId();
  const mission = readTable("mq_city_missions").find((row) => row.id === body.missionId);
  if (!mission) return { error: "Nie znaleziono misji." };

  const completions = readTable("mq_mission_completions");
  if (completions.some((row) => row.user_id === userId && row.mission_id === mission.id)) {
    return { approved: true, alreadyCompleted: true, mission };
  }

  const lat = Number(body.latitude);
  const lon = Number(body.longitude);
  const hasTarget = Number.isFinite(Number(mission.target_lat)) && Number.isFinite(Number(mission.target_lon));
  const distance =
    Number.isFinite(lat) && Number.isFinite(lon) && hasTarget
      ? distanceMeters(lat, lon, Number(mission.target_lat), Number(mission.target_lon))
      : null;
  const locationAccepted = distance !== null && distance <= Number(mission.radius_m || 350);
  const photoAccepted = !mission.photo_required || Boolean(body.storagePath);

  if (!locationAccepted || !photoAccepted) {
    return {
      approved: false,
      distance,
      reason: !locationAccepted
        ? distance === null
          ? "Brak pozycji GPS."
          : `Jestes za daleko od celu (${Math.round(distance)} m).`
        : "Dodaj zdjecie do tej misji.",
    };
  }

  const now = new Date().toISOString();
  writeTable("mq_mission_completions", [
    ...completions,
    {
      user_id: userId,
      mission_id: mission.id,
      storage_path: body.storagePath ?? null,
      distance_m: distance,
      completed_at: now,
    },
  ]);

  let specialBadgeUnlocked = false;
  let cityCompleted = false;

  if (mission.is_special && mission.special_badge_id) {
    const badges = readTable("mq_user_special_badges");
    if (!badges.some((b) => b.user_id === userId && b.badge_id === mission.special_badge_id)) {
      writeTable("mq_user_special_badges", [
        ...badges,
        { user_id: userId, badge_id: mission.special_badge_id, mission_id: mission.id, unlocked_at: now },
      ]);
      specialBadgeUnlocked = true;
    }
  } else {
    const city = readTable("mq_cities").find((row) => row.id === mission.city_id);
    const cityMissionIds = new Set(
      readTable("mq_city_missions")
        .filter((m) => m.city_id === mission.city_id && !m.is_special)
        .map((m) => m.id)
    );
    const done = readTable("mq_mission_completions").filter(
      (row) => row.user_id === userId && cityMissionIds.has(row.mission_id)
    ).length;
    const cityCompletions = readTable("mq_city_completions");
    const alreadyCity = cityCompletions.some(
      (row) => row.user_id === userId && row.city_id === mission.city_id
    );
    if (city && !alreadyCity && done >= Number(city.required_missions || 5)) {
      writeTable("mq_city_completions", [
        ...cityCompletions,
        { user_id: userId, city_id: mission.city_id, completed_at: now },
      ]);
      cityCompleted = true;
    }
  }

  return { approved: true, cityCompleted, distance, specialBadgeUnlocked };
}

/* ----------------------------------------------------------- storage */

async function blobToBase64(blob: Blob) {
  const buffer = await blob.arrayBuffer();
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

// Zdjecia z aparatu maja po kilka MB - zmniejszamy je przed zapisem.
async function shrinkImage(file: Blob, maxSide = 1600, quality = 0.82): Promise<Blob> {
  if (!file.type.startsWith("image/") || typeof createImageBitmap !== "function") {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 600 * 1024) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality)
    );
    return blob ?? file;
  } catch {
    return file;
  }
}

function mediaPath(bucket: string, path: string) {
  return `media/${bucket}/${path}`.replace(/\/+/g, "/");
}

function storageBucket(bucket: string) {
  return {
    async upload(path: string, file: Blob, _options?: Row): Promise<Result> {
      try {
        const image = await shrinkImage(file);
        const target = mediaPath(bucket, path);

        if (Capacitor.isNativePlatform()) {
          await Filesystem.writeFile({
            path: target,
            data: await blobToBase64(image),
            directory: Directory.Data,
            recursive: true,
          });
          if (!localStorage.getItem(MEDIA_BASE_KEY)) {
            const { uri } = await Filesystem.getUri({ path: "", directory: Directory.Data });
            localStorage.setItem(MEDIA_BASE_KEY, uri.replace(/\/$/, ""));
          }
        } else {
          const dataUrl = `data:${image.type || "image/jpeg"};base64,${await blobToBase64(image)}`;
          const map = JSON.parse(localStorage.getItem(MEDIA_WEB_KEY) || "{}");
          map[target] = dataUrl;
          localStorage.setItem(MEDIA_WEB_KEY, JSON.stringify(map));
        }

        return { data: { path }, error: null };
      } catch (error) {
        console.error("Local media save error:", error);
        return {
          data: null,
          error: { message: "Nie udalo sie zapisac zdjecia w telefonie." },
        };
      }
    },

    getPublicUrl(path: string) {
      const target = mediaPath(bucket, path);
      let publicUrl = "";

      if (Capacitor.isNativePlatform()) {
        const base = localStorage.getItem(MEDIA_BASE_KEY) || "";
        publicUrl = Capacitor.convertFileSrc(`${base}/${target}`);
      } else {
        try {
          publicUrl = JSON.parse(localStorage.getItem(MEDIA_WEB_KEY) || "{}")[target] || "";
        } catch {
          publicUrl = "";
        }
      }

      return { data: { publicUrl } };
    },

    async remove(paths: string[]): Promise<Result> {
      if (Capacitor.isNativePlatform()) {
        await Promise.all(
          paths.map((p) =>
            Filesystem.deleteFile({ path: mediaPath(bucket, p), directory: Directory.Data }).catch(() => undefined)
          )
        );
      }
      return { data: null, error: null };
    },
  };
}

/* ------------------------------------------------------------- client */

export const localBackend = {
  auth: {
    async getUser() {
      return { data: { user: getLocalUser() }, error: null };
    },
    async getSession() {
      return { data: { session: { user: getLocalUser() } }, error: null };
    },
    async signInAnonymously() {
      const user = getLocalUser();
      return { data: { user, session: { user } }, error: null };
    },
    async signOut() {
      return { error: null };
    },
    onAuthStateChange(_callback: (...args: unknown[]) => void) {
      return { data: { subscription: { unsubscribe() {} } } };
    },
    async signInWithPassword(_args?: unknown) {
      return { data: { user: null, session: null }, error: offlineError };
    },
    async signUp(_args?: unknown) {
      return { data: { user: null, session: null }, error: offlineError };
    },
    async signInWithOAuth(_args?: unknown) {
      return { data: null, error: offlineError };
    },
    async resetPasswordForEmail(_email?: string, _options?: unknown) {
      return { data: null, error: offlineError };
    },
    async updateUser(_args?: unknown) {
      return { data: null, error: offlineError };
    },
  },

  from(table: string) {
    return new LocalQuery(table);
  },

  rpc,

  storage: {
    from: storageBucket,
  },

  functions: {
    async invoke<T = unknown>(name: string, options?: { body?: Row }): Promise<Result<T | null>> {
      if (name === "verify-mission-photo") {
        const result = verifyMission(options?.body ?? {});
        if (result.error) return { data: null, error: { message: String(result.error) } };
        return { data: result as T, error: null };
      }
      return { data: null, error: { message: `Nieznana funkcja: ${name}` } };
    },
  },
};

/* --------------------------------------------------------- backup */

const BACKUP_DIR = "MotoQuest";
const AUTO_BACKUP_DIR = "MotoQuest/auto";
const AUTO_BACKUP_KEEP = 5;

function collectLocalData() {
  const data: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key && key.startsWith("mq_") && key !== MEDIA_WEB_KEY && key !== MEDIA_BASE_KEY) {
      data[key] = localStorage.getItem(key) ?? "";
    }
  }
  // Wyprawy, kafelki itp. leza w plikach (bigStore) - nie widac ich przy iteracji.
  Object.assign(data, getBigStoreEntries());
  return data;
}

async function listMediaFiles(dir = "media"): Promise<string[]> {
  try {
    const { files } = await Filesystem.readdir({ path: dir, directory: Directory.Data });
    const result: string[] = [];
    for (const file of files) {
      const path = `${dir}/${file.name}`;
      if (file.type === "directory") result.push(...(await listMediaFiles(path)));
      else result.push(path);
    }
    return result;
  } catch {
    return [];
  }
}

// Kopia zapasowa: wszystkie klucze mq_* (postep, wyprawy, garaz, misje),
// a w pelnej kopii takze zdjecia (base64).
export async function exportLocalBackup(includeMedia = true) {
  const media: Record<string, string> = {};

  if (includeMedia) {
    if (Capacitor.isNativePlatform()) {
      for (const path of await listMediaFiles()) {
        try {
          const { data } = await Filesystem.readFile({ path, directory: Directory.Data });
          if (typeof data === "string") media[path] = data;
        } catch {
          // pomijamy uszkodzony plik
        }
      }
    } else {
      try {
        Object.assign(media, JSON.parse(localStorage.getItem(MEDIA_WEB_KEY) || "{}"));
      } catch {
        // ignore
      }
    }
  }

  return JSON.stringify({
    app: "MotoQuest",
    format: 2,
    exportedAt: new Date().toISOString(),
    data: collectLocalData(),
    media,
  });
}

export async function importLocalBackup(text: string) {
  const parsed = JSON.parse(text);
  if (!parsed || parsed.app !== "MotoQuest" || typeof parsed.data !== "object") {
    throw new Error("To nie jest kopia MotoQuest.");
  }

  for (const [key, value] of Object.entries(parsed.data as Record<string, string>)) {
    if (key.startsWith("mq_") && key !== MEDIA_BASE_KEY && key !== MEDIA_WEB_KEY) {
      localStorage.setItem(key, String(value));
    }
  }

  const media = (parsed.media ?? {}) as Record<string, string>;
  if (Capacitor.isNativePlatform()) {
    for (const [path, data] of Object.entries(media)) {
      if (data.startsWith("data:")) continue;
      await Filesystem.writeFile({ path, data, directory: Directory.Data, recursive: true });
    }
    const { uri } = await Filesystem.getUri({ path: "", directory: Directory.Data });
    localStorage.setItem(MEDIA_BASE_KEY, uri.replace(/\/$/, ""));
  } else if (Object.keys(media).length) {
    localStorage.setItem(MEDIA_WEB_KEY, JSON.stringify(media));
  }

  window.dispatchEvent(new Event("motoquest-progress-updated"));
  window.dispatchEvent(new Event("storage"));
}

function backupStamp() {
  return new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
}

// Pelna kopia (dane + zdjecia) do Dokumenty/MotoQuest.
export async function saveFullBackupToDocuments() {
  const fileName = `motoquest-kopia-${backupStamp()}.json`;
  await Filesystem.writeFile({
    path: `${BACKUP_DIR}/${fileName}`,
    data: await exportLocalBackup(true),
    directory: Directory.Documents,
    encoding: Encoding.UTF8,
    recursive: true,
  });
  return `Dokumenty/${BACKUP_DIR}/${fileName}`;
}

// Automatyczna kopia danych (bez zdjec) po kazdej wyprawie; trzymamy 5 ostatnich.
export async function autoBackupAfterTrip() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await Filesystem.writeFile({
      path: `${AUTO_BACKUP_DIR}/motoquest-auto-${backupStamp()}.json`,
      data: await exportLocalBackup(false),
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    const { files } = await Filesystem.readdir({ path: AUTO_BACKUP_DIR, directory: Directory.Documents });
    const old = files
      .map((file) => file.name)
      .filter((name) => name.startsWith("motoquest-auto-"))
      .sort()
      .slice(0, -AUTO_BACKUP_KEEP);
    for (const name of old) {
      await Filesystem.deleteFile({ path: `${AUTO_BACKUP_DIR}/${name}`, directory: Directory.Documents }).catch(() => undefined);
    }
    localStorage.setItem("mq_last_auto_backup", new Date().toISOString());
  } catch (error) {
    console.error("Auto backup error:", error);
  }
}
