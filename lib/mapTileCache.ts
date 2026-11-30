// Trwaly cache podkladu mapy (styl, kafelki wektorowe, czcionki, ikony).
// Kazdy obejrzany fragment mapy zostaje w telefonie (Cache Storage) i jest
// dostepny pozniej bez internetu. Bez serwerow i kont - tylko darmowy CARTO.

import maplibregl from "maplibre-gl";

const PROTOCOL = "mqcache";
const CACHE_NAME = "mq-map-v1";
const MAX_ENTRIES = 25000;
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
