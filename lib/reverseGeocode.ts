import { findTownOffline } from "./offlineGeo";

// Offline: nazwa miejscowosci z danych wbudowanych w aplikacje (GeoNames).
let lastTown = "";
let lastLookup = 0;
let lastLat = 0;
let lastLon = 0;

export async function getTownName(lat: number, lon: number) {
  const now = Date.now();
  const moved = Math.abs(lat - lastLat) + Math.abs(lon - lastLon) > 0.002;

  if (lastTown && now - lastLookup < 5000 && !moved) {
    return lastTown;
  }

  try {
    const town = (await findTownOffline(lat, lon)) || "Nieznana";
    lastTown = town;
    lastLookup = now;
    lastLat = lat;
    lastLon = lon;
    return town;
  } catch {
    return lastTown || "Nieznana";
  }
}
