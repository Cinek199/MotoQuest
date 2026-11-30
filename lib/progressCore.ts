import { getJson, setJson, STORAGE_KEYS } from "./storage";

// Wspolne dla zapisu na mapie (useMotoQuestTracking) i poza mapa (useTripRecorder).

export function voivodeshipSlug(name: string) {
  return name
    .replace(/[łŁ]/g, "l") // "ł" nie rozklada sie w NFD
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Licznik odkrytych kafelkow w wojewodztwie (mapa Polski, odznaki).
export function countVoivodeshipTile(voivodeship: string) {
  const counts = getJson<Record<string, number>>(STORAGE_KEYS.voivodeshipTiles, {});
  const slug = voivodeshipSlug(voivodeship);
  counts[slug] = (counts[slug] || 0) + 1;
  setJson(STORAGE_KEYS.voivodeshipTiles, counts);
  window.dispatchEvent(new Event("mq-voivodeships-updated"));
}
