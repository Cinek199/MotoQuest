import { findTownOffline } from "./offlineGeo";

export async function getTownName(lat: number, lon: number) {
  try {
    return await findTownOffline(lat, lon);
  } catch {
    return null;
  }
}
