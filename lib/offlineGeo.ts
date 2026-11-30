// Offline: miejscowosci i wojewodztwa liczone w telefonie, bez internetu.
// Dane: public/geo/towns.txt (GeoNames PL, CC-BY 4.0) i
// public/geo/voivodeships.json (ppatrzyk/polska-geojson).

type Town = { name: string; lat: number; lon: number; pop: number };
type Voivodeship = { name: string; polygons: number[][][][] };

const CELL = 0.1; // ok. 11 km
let townGrid: Map<string, Town[]> | null = null;
let townsPromise: Promise<Map<string, Town[]>> | null = null;
let voivodeships: Voivodeship[] | null = null;
let voivodeshipsPromise: Promise<Voivodeship[]> | null = null;

const cellKey = (lat: number, lon: number) =>
  `${Math.floor(lat / CELL)}:${Math.floor(lon / CELL)}`;

function loadTowns() {
  if (townGrid) return Promise.resolve(townGrid);
  townsPromise ??= fetch("/geo/towns.txt")
    .then((response) => response.text())
    .then((text) => {
      const grid = new Map<string, Town[]>();
      for (const line of text.split("\n")) {
        const [name, lat, lon, pop] = line.split("|");
        if (!name) continue;
        const town = { name, lat: Number(lat), lon: Number(lon), pop: Number(pop) || 0 };
        const key = cellKey(town.lat, town.lon);
        const bucket = grid.get(key);
        if (bucket) bucket.push(town);
        else grid.set(key, [town]);
      }
      townGrid = grid;
      return grid;
    })
    .catch((error) => {
      townsPromise = null;
      throw error;
    });
  return townsPromise;
}

function loadVoivodeships() {
  if (voivodeships) return Promise.resolve(voivodeships);
  voivodeshipsPromise ??= fetch("/geo/voivodeships.json")
    .then((response) => response.json() as Promise<Voivodeship[]>)
    .then((data) => {
      voivodeships = data;
      return data;
    })
    .catch((error) => {
      voivodeshipsPromise = null;
      throw error;
    });
  return voivodeshipsPromise;
}

function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const x = ((lon2 - lon1) * Math.PI) / 180 * Math.cos(((lat1 + lat2) * Math.PI) / 360);
  const y = ((lat2 - lat1) * Math.PI) / 180;
  return Math.sqrt(x * x + y * y) * 6371000;
}

// Promien "zabudowy" miejscowosci zalezny od liczby mieszkancow:
// Warszawa ok. 16 km, miasto 50 tys. ok. 2,7 km, wies min. 1,2 km.
const townRadius = (pop: number) => Math.max(1200, 12 * Math.sqrt(pop));

export async function findTownOffline(lat: number, lon: number): Promise<string | null> {
  const grid = await loadTowns();
  const baseLat = Math.floor(lat / CELL);
  const baseLon = Math.floor(lon / CELL);
  let insideBest: { town: Town; pop: number } | null = null;
  let nearest: { town: Town; distance: number } | null = null;

  for (let dLat = -2; dLat <= 2; dLat += 1) {
    for (let dLon = -2; dLon <= 2; dLon += 1) {
      for (const town of grid.get(`${baseLat + dLat}:${baseLon + dLon}`) ?? []) {
        const distance = distanceMeters(lat, lon, town.lat, town.lon);
        if (distance <= townRadius(town.pop) && (!insideBest || town.pop > insideBest.pop)) {
          insideBest = { town, pop: town.pop };
        }
        if (!nearest || distance < nearest.distance) {
          nearest = { town, distance };
        }
      }
    }
  }

  if (insideBest) return insideBest.town.name;
  if (nearest && nearest.distance <= 2500) return nearest.town.name;
  return null;
}

function pointInRing(lon: number, lat: number, ring: number[][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export async function findVoivodeshipOffline(lat: number, lon: number): Promise<string | null> {
  const data = await loadVoivodeships();
  for (const voivodeship of data) {
    for (const polygon of voivodeship.polygons) {
      const [outer, ...holes] = polygon;
      if (pointInRing(lon, lat, outer) && !holes.some((hole) => pointInRing(lon, lat, hole))) {
        return voivodeship.name;
      }
    }
  }
  return null;
}
