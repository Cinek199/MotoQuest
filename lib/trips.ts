import { unlockAchievement } from "./achievements";
import { calculateDistanceKm } from "./distance";
import { autoBackupAfterTrip } from "./localBackend";
import { getJson, setJson, STORAGE_KEYS } from "./storage";

export type TripRoutePoint = {
  accuracy: number | null;
  lat: number;
  lon: number;
  speedKmh: number | null;
  timestamp: number;
};

export type ActiveTrip = {
  name: string;
  route: TripRoutePoint[];
  startDistance: number;
  startTiles: number;
  startTowns: number;
  startVoivodeships: number;
  startedAt: number;
};

export type FinishedTrip = {
  averageSpeedKmh: number;
  date: string;
  distance: number;
  duration: number;
  endedAt: number;
  id: string;
  name: string;
  route: TripRoutePoint[];
  startedAt: number;
  tiles: number;
  towns: number;
  voivodeships: number;
  xp: number;
};

const MIN_POINT_DISTANCE_KM = 0.015;
const MIN_POINT_INTERVAL_MS = 5000;
// Bateria: zapis trasy (do ~1 MB JSON) najczesciej co 2 s, nawet przy szybkiej jezdzie.
const MIN_POINT_GAP_MS = 2000;

let activeTripRaw: string | null | undefined;
let activeTripCache: ActiveTrip | null = null;

// Wydajnosc: wiele ekranow pyta o aktywna wyprawe co kilka sekund, a jej trasa
// rosnie do setek KB. Parsujemy JSON tylko, gdy zapis faktycznie sie zmienil,
// i zwracamy ten sam obiekt - React nie przerysowuje wtedy ekranu.
export function getActiveTrip() {
  const raw = localStorage.getItem(STORAGE_KEYS.activeTrip);
  if (raw === activeTripRaw) {
    return activeTripCache;
  }
  activeTripRaw = raw;
  try {
    activeTripCache = raw ? (JSON.parse(raw) as ActiveTrip) : null;
  } catch {
    activeTripCache = null;
  }
  return activeTripCache;
}

export function hasActiveTrip() {
  return localStorage.getItem(STORAGE_KEYS.activeTrip) !== null;
}

// Start jazdy jednym dotknieciem z mapy (nazwa automatyczna, np. "Jazda 30.11 22:40").
export function startNewTrip(name?: string) {
  const now = new Date();
  const trip: ActiveTrip = {
    name:
      name?.trim() ||
      `Jazda ${now.toLocaleDateString("pl-PL", { day: "2-digit", month: "2-digit" })} ${now.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}`,
    route: [],
    startedAt: now.getTime(),
    startDistance: getNumber(STORAGE_KEYS.distance),
    startTiles: getJson<string[]>(STORAGE_KEYS.tiles, []).length,
    startTowns: getJson<string[]>(STORAGE_KEYS.towns, []).length,
    startVoivodeships: getJson<string[]>(STORAGE_KEYS.voivodeships, []).length,
  };
  saveActiveTrip(trip);
  window.dispatchEvent(new Event("motoquest-progress-updated"));
  return trip;
}

export function saveActiveTrip(trip: ActiveTrip) {
  setJson(STORAGE_KEYS.activeTrip, trip);
}

export function finishActiveTrip() {
  const latestActiveTrip = getActiveTrip();

  if (!latestActiveTrip) {
    return null;
  }

  const distance = Math.max(
    0,
    getNumber(STORAGE_KEYS.distance) - latestActiveTrip.startDistance
  );
  const tiles = Math.max(
    0,
    getJson<string[]>(STORAGE_KEYS.tiles, []).length - latestActiveTrip.startTiles
  );
  const towns = Math.max(
    0,
    getJson<string[]>(STORAGE_KEYS.towns, []).length - latestActiveTrip.startTowns
  );
  const voivodeships = Math.max(
    0,
    getJson<string[]>(STORAGE_KEYS.voivodeships, []).length -
      latestActiveTrip.startVoivodeships
  );
  const endedAt = Date.now();
  const duration = Math.max(
    1,
    Math.floor((endedAt - latestActiveTrip.startedAt) / 1000 / 60)
  );

  const finishedTrip: FinishedTrip = {
    averageSpeedKmh: calculateAverageSpeedKmh(distance, duration),
    date: new Date(endedAt).toLocaleDateString("pl-PL"),
    distance,
    duration,
    endedAt,
    id: createTripId(latestActiveTrip.name, latestActiveTrip.startedAt, endedAt),
    name: latestActiveTrip.name,
    // Trasa uproszczona: 5-10x mniej danych, na mapie i w GPX wyglada tak samo.
    route: simplifyRoute(latestActiveTrip.route),
    startedAt: latestActiveTrip.startedAt,
    tiles,
    towns,
    voivodeships,
    xp: calculateTripXp({
      distance,
      tiles,
      towns,
      voivodeships,
    }),
  };

  const nextTrips = [
    finishedTrip,
    ...getJson<FinishedTrip[]>(STORAGE_KEYS.trips, []),
  ];

  setJson(STORAGE_KEYS.trips, nextTrips);
  localStorage.removeItem(STORAGE_KEYS.activeTrip);
  // Kopia zapasowa po kazdej wyprawie (Dokumenty/MotoQuest/auto, 5 ostatnich).
  window.setTimeout(() => void autoBackupAfterTrip(), 1500);
  unlockTripAchievements(nextTrips, finishedTrip);

  return {
    finishedTrip,
    nextTrips,
  };
}

export function appendActiveTripPoint(point: TripRoutePoint) {
  const trip = getActiveTrip();

  if (!trip) {
    return false;
  }

  const lastPoint = trip.route.at(-1);

  if (lastPoint) {
    const distanceFromLastPoint = calculateDistanceKm(
      lastPoint.lat,
      lastPoint.lon,
      point.lat,
      point.lon
    );

    const timeFromLastPoint = point.timestamp - lastPoint.timestamp;

    if (
      timeFromLastPoint < MIN_POINT_GAP_MS ||
      (distanceFromLastPoint < MIN_POINT_DISTANCE_KM &&
        timeFromLastPoint < MIN_POINT_INTERVAL_MS)
    ) {
      return false;
    }
  }

  saveActiveTrip({
    ...trip,
    route: [...trip.route, point],
  });

  return true;
}

// Douglas-Peucker: usuwa punkty lezace (z dokladnoscia ~6 m) na prostej miedzy
// sasiadami. Zawsze zostaja: pierwszy, ostatni i punkt z predkoscia maksymalna
// (rekordy). Wspolrzedne zaokraglone do ~1 m.
const SIMPLIFY_TOLERANCE_M = 6;

export function simplifyRoute(route: TripRoutePoint[]): TripRoutePoint[] {
  if (route.length <= 2) return route.map(roundPoint);

  const latRef = (route[0].lat * Math.PI) / 180;
  const mPerDegLat = 111320;
  const mPerDegLon = 111320 * Math.cos(latRef);
  const xy = route.map((p) => [p.lon * mPerDegLon, p.lat * mPerDegLat] as const);
  const keep = new Uint8Array(route.length);
  keep[0] = 1;
  keep[route.length - 1] = 1;

  let maxSpeedIndex = -1;
  let maxSpeed = -1;
  route.forEach((p, i) => {
    const speed = Number(p.speedKmh ?? -1);
    if (speed > maxSpeed && speed < 330) {
      maxSpeed = speed;
      maxSpeedIndex = i;
    }
  });
  if (maxSpeedIndex >= 0) keep[maxSpeedIndex] = 1;

  const stack: Array<[number, number]> = [[0, route.length - 1]];
  while (stack.length) {
    const [start, end] = stack.pop() as [number, number];
    const [ax, ay] = xy[start];
    const [bx, by] = xy[end];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let maxDist = 0;
    let index = -1;
    for (let i = start + 1; i < end; i += 1) {
      const [px, py] = xy[i];
      let dist: number;
      if (len2 === 0) {
        dist = Math.hypot(px - ax, py - ay);
      } else {
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
        dist = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      }
      if (dist > maxDist) {
        maxDist = dist;
        index = i;
      }
    }
    if (index >= 0 && maxDist > SIMPLIFY_TOLERANCE_M) {
      keep[index] = 1;
      stack.push([start, index], [index, end]);
    }
  }

  return route.filter((_, i) => keep[i]).map(roundPoint);
}

function roundPoint(p: TripRoutePoint): TripRoutePoint {
  return {
    accuracy: p.accuracy === null ? null : Math.round(p.accuracy),
    lat: Math.round(p.lat * 1e5) / 1e5,
    lon: Math.round(p.lon * 1e5) / 1e5,
    speedKmh: p.speedKmh === null ? null : Math.round(p.speedKmh * 10) / 10,
    timestamp: p.timestamp,
  };
}

export function calculateTripXp({
  distance,
  tiles,
  towns,
  voivodeships,
}: {
  distance: number;
  tiles: number;
  towns: number;
  voivodeships: number;
}) {
  return (
    Math.round(distance * 10) +
    tiles * 25 +
    towns * 250 +
    voivodeships * 500
  );
}

export function calculateAverageSpeedKmh(distance: number, durationMinutes: number) {
  if (durationMinutes <= 0) {
    return 0;
  }

  return distance / (durationMinutes / 60);
}

function createTripId(name: string, startedAt: unknown, endedAt: unknown) {
  const start = safeNumber(startedAt, Date.now());
  const end = safeNumber(endedAt, start);
  const safeName = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-+|-+$/g, "");

  return `trip-${start}-${end}-${safeName || "wyprawa"}`;
}

function safeNumber(value: unknown, fallback = 0) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function getNumber(key: string) {
  return safeNumber(Number(localStorage.getItem(key) || 0));
}

function unlockTripAchievements(
  trips: FinishedTrip[],
  finishedTrip: FinishedTrip
) {
  if (trips.length >= 1) {
    unlockAchievement("trip-1", "Pierwsza wyprawa", 250);
  }

  if (trips.length >= 5) {
    unlockAchievement("trip-5", "5 wypraw", 1000);
  }

  if (trips.length >= 10) {
    unlockAchievement("trip-10", "10 wypraw", 2500);
  }

  if (finishedTrip.distance >= 1000) {
    unlockAchievement("trip-1000km", "1000 km w jednej wyprawie", 5000);
  }
}
