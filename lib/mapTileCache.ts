// Trwaly cache podkladu mapy (styl, kafelki wektorowe, czcionki, ikony).
// Kazdy obejrzany fragment mapy zostaje w telefonie (Cache Storage) i jest
// dostepny pozniej bez internetu. Bez serwerow i kont - tylko darmowy CARTO.

import maplibregl from "maplibre-gl";

const PROTOCOL = "mqcache";
const CACHE_NAME = "mq-map-v1";
// Miejsce na pobrane obszary (ok. 1-2 GB przy duzym uzyciu, zwykle duzo mniej).
const MAX_ENTRIES = 60000;
const COUNT_KEY = "mq_map_cache_writes";

let registered = false;

function prefix(url: string) {
  return url.startsWith("https://") ? `${PROTOCOL}://${url}` : url;
}

function stripPrefix(url: string) {
  // MapLibre potrafi zgubic ":" lub "/" w adresie ikon (sprite) - naprawiamy schemat.
  return url.replace(`${PROTOCOL}://`, "").replace(/^(https?):?\/*/, "$1://");
}

async function openCache() {
  return typeof caches !== "undefined" ? caches.open(CACHE_NAME) : null;
}

async function trimCache(cache: Cache) {
  const writes = Number(localStorage.getItem(COUNT_KEY) || "0") + 1;
  localStorage.setItem(COUNT_KEY, String(writes));
  if (writes % 500 !== 0) return;
  const keys = await cache.keys();
  if (keys.length <= MAX_ENTRIES) return;
  // Najstarsze wpisy sa na poczatku listy.
  await Promise.all(keys.slice(0, keys.length - MAX_ENTRIES + 2000).map((key) => cache.delete(key)));
}

async function fetchCached(url: string, networkFirst: boolean, signal?: AbortSignal) {
  const cache = await openCache().catch(() => null);

  if (cache && !networkFirst) {
    const hit = await cache.match(url);
    if (hit) return hit;
  }

  try {
    const response = await fetch(url, { signal });
    if (response.ok && cache) {
      await cache.put(url, response.clone()).catch(() => undefined);
      void trimCache(cache).catch(() => undefined);
    }
    if (response.ok || !cache) return response;
  } catch (error) {
    if (signal?.aborted) throw error;
  }

  const fallback = cache ? await cache.match(url) : undefined;
  if (fallback) return fallback;
  throw new Error(`Brak mapy offline: ${url}`);
}

// Adresy wewnatrz stylu tez musza isc przez cache.
function rewriteStyle(style: Record<string, unknown>) {
  const sources = (style.sources ?? {}) as Record<string, Record<string, unknown>>;
  for (const source of Object.values(sources)) {
    if (Array.isArray(source.tiles)) source.tiles = source.tiles.map((t) => prefix(String(t)));
    if (typeof source.url === "string") source.url = prefix(source.url);
  }
  if (typeof style.sprite === "string") style.sprite = prefix(style.sprite);
  if (typeof style.glyphs === "string") style.glyphs = prefix(style.glyphs);
  return style;
}

export function registerMapTileCache() {
  if (registered) return;
  registered = true;

  maplibregl.addProtocol(PROTOCOL, async (params, abortController) => {
    const url = stripPrefix(params.url);
    const isStyle = url.endsWith("style.json");
    const response = await fetchCached(url, isStyle, abortController.signal);

    if (isStyle) {
      return { data: rewriteStyle(await response.json()) };
    }
    if (params.type === "json") {
      return { data: await response.json() };
    }
    if (params.type === "string") {
      return { data: await response.text() };
    }
    return { data: await response.arrayBuffer() };
  });
}

export function cachedMapStyle(styleUrl: string) {
  registerMapTileCache();
  return prefix(styleUrl);
}

/* ---------------------------------------------- pobieranie obszaru offline */

export const OFFLINE_STYLE_URL = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";
const PREFETCH_MIN_ZOOM = 6;
const PREFETCH_MAX_ZOOM = 15;
const AVG_TILE_KB = 35;

function lonToTileX(lon: number, z: number) {
  return Math.floor(((lon + 180) / 360) * 2 ** z);
}

function latToTileY(lat: number, z: number) {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
}

function tilesForArea(lat: number, lon: number, radiusKm: number) {
  const dLat = radiusKm / 111.32;
  const dLon = radiusKm / (111.32 * Math.cos((lat * Math.PI) / 180));
  const result: Array<[number, number, number]> = [];
  for (let z = PREFETCH_MIN_ZOOM; z <= PREFETCH_MAX_ZOOM; z += 1) {
    const x0 = lonToTileX(lon - dLon, z);
    const x1 = lonToTileX(lon + dLon, z);
    const y0 = latToTileY(lat + dLat, z);
    const y1 = latToTileY(lat - dLat, z);
    for (let x = x0; x <= x1; x += 1) {
      for (let y = y0; y <= y1; y += 1) result.push([z, x, y]);
    }
  }
  return result;
}

export function estimateMapArea(lat: number, lon: number, radiusKm: number) {
  const count = tilesForArea(lat, lon, radiusKm).length;
  return { count, megabytes: Math.round((count * AVG_TILE_KB) / 1024) };
}

// Pobiera do cache kafelki mapy (zoom 6-15), czcionki i ikony dla okregu wokol punktu.
export async function prefetchMapArea(
  lat: number,
  lon: number,
  radiusKm: number,
  onProgress: (done: number, total: number) => void,
  signal?: AbortSignal
) {
  const styleResponse = await fetchCached(OFFLINE_STYLE_URL, true, signal);
  const style = (await styleResponse.json()) as Record<string, unknown>;
  const sources = Object.values((style.sources ?? {}) as Record<string, { tiles?: string[] }>);
  const templates = sources.flatMap((source) => source.tiles ?? []);

  const extra: string[] = [];
  if (typeof style.sprite === "string") {
    for (const suffix of ["", "@2x"]) {
      extra.push(`${style.sprite}${suffix}.json`, `${style.sprite}${suffix}.png`);
    }
  }
  if (typeof style.glyphs === "string") {
    const fonts = new Set<string>();
    for (const layer of (style.layers ?? []) as Array<{ layout?: Record<string, unknown> }>) {
      const font = layer.layout?.["text-font"];
      if (Array.isArray(font) && font.every((f) => typeof f === "string")) fonts.add(font.join(","));
    }
    for (const font of fonts) {
      for (const range of ["0-255", "256-511", "8192-8447"]) {
        extra.push(
          // Bez encodeURIComponent - MapLibre pyta o "Font A,Font B" i adres musi sie zgadzac z kluczem cache.
          style.glyphs.replace("{fontstack}", font).replace("{range}", range)
        );
      }
    }
  }

  const urls = [
    ...extra,
    ...tilesForArea(lat, lon, radiusKm).flatMap(([z, x, y]) =>
      templates.map((t) => t.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y)))
    ),
  ];

  let done = 0;
  let failed = 0;
  let next = 0;
  const worker = async () => {
    while (next < urls.length) {
      if (signal?.aborted) return;
      const url = urls[next];
      next += 1;
      try {
        await fetchCached(url, false, signal);
      } catch {
        failed += 1;
      }
      done += 1;
      if (done % 10 === 0 || done === urls.length) onProgress(done, urls.length);
    }
  };
  // 6 rownoleglych pobran - szybko, ale bez zatykania sieci.
  await Promise.all(Array.from({ length: 6 }, worker));
  return { total: urls.length, failed };
}
