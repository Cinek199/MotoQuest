// Warstwy rysowane NAD mgla:
// - Twoje odkrycia przy duzym oddaleniu (widok calej Polski) - mgla pokazuje wtedy
//   tylko ograniczona liczbe kafelkow, a same kafelki maja ulamek piksela,
// - tereny znajomych z kart postepu (kazdy w swoim kolorze).
//
// Wydajnosc: wspolrzedne kafelkow liczymy raz (Web Mercator), a przy ruchu mapy
// tylko je przeksztalcamy (afinicznie). Male kafelki laczymy w piksele, wiec
// nawet dziesiatki tysiecy kafelkow to jedno wypelnienie sciezki na warstwe.

import maplibregl from "maplibre-gl";

import { TILE_SIZE } from "./tiles";

export type OverlaySource = {
  alpha: number;
  color: string;
  key: string;
  maxZoom?: number;
  tiles: string[];
};

export type OverlayLayer = {
  alpha: number;
  color: string;
  path: Path2D;
};

type Prepared = {
  west: Float64Array;
  north: Float64Array;
  south: Float64Array;
};

const TILE_MERC_WIDTH = TILE_SIZE / 360;
const prepared = new WeakMap<string[], Prepared>();

function mercY(lat: number) {
  const r = (lat * Math.PI) / 180;
  return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2;
}

function prepare(tiles: string[]) {
  const cached = prepared.get(tiles);
  if (cached) return cached;
  const west = new Float64Array(tiles.length);
  const north = new Float64Array(tiles.length);
  const south = new Float64Array(tiles.length);
  tiles.forEach((tile, i) => {
    const [x, y] = tile.split("_").map(Number);
    west[i] = (x * TILE_SIZE + 180) / 360;
    south[i] = mercY(y * TILE_SIZE);
    north[i] = mercY((y + 1) * TILE_SIZE);
  });
  const result = { west, north, south };
  prepared.set(tiles, result);
  return result;
}

export function computeOverlayLayers(map: maplibregl.Map, sources: OverlaySource[]): OverlayLayer[] {
  const zoom = map.getZoom();
  const active = sources.filter((s) => s.tiles.length > 0 && (s.maxZoom === undefined || zoom < s.maxZoom));
  if (active.length === 0) return [];

  const canvas = map.getContainer();
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;

  // Przeksztalcenie Mercator -> ekran z trzech punktow (uwzglednia obrot mapy).
  const center = maplibregl.MercatorCoordinate.fromLngLat(map.getCenter());
  const d = 1e-4;
  const at = (x: number, y: number) => map.project(new maplibregl.MercatorCoordinate(x, y).toLngLat());
  const p0 = at(center.x, center.y);
  const px = at(center.x + d, center.y);
  const py = at(center.x, center.y + d);
  const axx = (px.x - p0.x) / d;
  const axy = (px.y - p0.y) / d;
  const ayx = (py.x - p0.x) / d;
  const ayy = (py.y - p0.y) / d;
  const toX = (mx: number, my: number) => p0.x + axx * (mx - center.x) + ayx * (my - center.y);
  const toY = (mx: number, my: number) => p0.y + axy * (mx - center.x) + ayy * (my - center.y);
  const tilePx = Math.abs(axx) * TILE_MERC_WIDTH + Math.abs(axy) * TILE_MERC_WIDTH;

  return active.map((source) => {
    const { west, north, south } = prepare(source.tiles);
    const path = new Path2D();
    const margin = Math.max(4, tilePx * 2);

    if (tilePx < 3) {
      // Daleko: kafelek = kwadrat 2-3 px, laczony w siatke pikseli (bez duplikatow).
      const size = Math.max(2, Math.ceil(tilePx));
      const seen = new Set<number>();
      for (let i = 0; i < west.length; i += 1) {
        const cx = toX(west[i] + TILE_MERC_WIDTH / 2, (north[i] + south[i]) / 2);
        const cy = toY(west[i] + TILE_MERC_WIDTH / 2, (north[i] + south[i]) / 2);
        if (cx < -margin || cy < -margin || cx > width + margin || cy > height + margin) continue;
        const gx = Math.floor(cx / size);
        const gy = Math.floor(cy / size);
        const key = gx * 100000 + gy;
        if (seen.has(key)) continue;
        seen.add(key);
        path.rect(gx * size, gy * size, size, size);
      }
    } else {
      // Blisko: prawdziwy ksztalt kafelka (z obrotem mapy).
      for (let i = 0; i < west.length; i += 1) {
        const e = west[i] + TILE_MERC_WIDTH;
        const x1 = toX(west[i], north[i]);
        const y1 = toY(west[i], north[i]);
        if (x1 < -margin - tilePx * 2 || y1 < -margin - tilePx * 2 || x1 > width + margin + tilePx * 2 || y1 > height + margin + tilePx * 2) continue;
        path.moveTo(x1, y1);
        path.lineTo(toX(e, north[i]), toY(e, north[i]));
        path.lineTo(toX(e, south[i]), toY(e, south[i]));
        path.lineTo(toX(west[i], south[i]), toY(west[i], south[i]));
        path.closePath();
      }
    }

    return { alpha: source.alpha, color: source.color, path };
  });
}

export function drawOverlayLayers(context: CanvasRenderingContext2D, layers: OverlayLayer[]) {
  if (layers.length === 0) return;
  context.save();
  context.globalCompositeOperation = "source-over";
  for (const layer of layers) {
    context.globalAlpha = layer.alpha;
    context.fillStyle = layer.color;
    context.fill(layer.path);
  }
  context.restore();
}
