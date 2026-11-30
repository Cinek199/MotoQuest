import { findVoivodeshipOffline } from "./offlineGeo";

// Offline: wojewodztwo z granic wbudowanych w aplikacje.
export async function getVoivodeship(lat: number, lon: number) {
  try {
    return (await findVoivodeshipOffline(lat, lon)) || "Nieznane";
  } catch {
    return "Nieznane";
  }
}
