const fs = require("fs");
const path = require("path");

const repo = "C:\\Users\\marci\\Desktop\\motoquest-app";
const mapViewPath = path.join(repo, "components", "MapView.tsx");
let source = fs.readFileSync(mapViewPath, "utf8");

source = source.replace(
  `const FOG_DRIFT_X = 0.00058;
const FOG_DRIFT_Y = 0.00036;
const FOG_MAP_PARALLAX = 0.28;`,
  `const FOG_DRIFT_X = 0.00058;
const FOG_DRIFT_Y = 0.00036;
const FOG_MAP_PARALLAX = 0.28;
const NORMAL_FOG_SYNC_MS = 120;
const LOW_POWER_FOG_SYNC_MS = 320;
const LOW_POWER_REVEAL_LIMIT = 140;
const NORMAL_REVEAL_LIMIT = 360;
const LOW_POWER_BOUNDARY_LIMIT = 180;
const NORMAL_BOUNDARY_LIMIT = 520;`
);

source = source.replace(
  `    if (map.getSource(sourceId)) {
      return;
    }

    const [tileX, tileY] = tileId.split("_").map(Number);

    map.addSource(sourceId, {
      type: "geojson",
      data: {
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [createTilePolygon(tileX, tileY)],
        },
        properties: {},
      },
    });

    map.addLayer({
      id: sourceId,
      type: "fill",
      source: sourceId,
      paint: {
        "fill-color": "#ffffff",
        "fill-opacity": 0,
      },
    });`,
  `    // Discovered tiles are rendered by the fog canvas. Adding one invisible
    // MapLibre source/layer per tile makes gestures very slow on low-end Android.
    void sourceId;`
);

source = source.replace(
  `      fogSyncFrame = window.requestAnimationFrame(() => {
        fogSyncFrame = 0;
        const now = performance.now();
        if (now - lastFogSync < 90) return;
        lastFogSync = now;
        updateFogOverlay(`,
  `      fogSyncFrame = window.requestAnimationFrame(() => {
        fogSyncFrame = 0;
        const now = performance.now();
        const syncDelay = isLowPowerDevice()
          ? LOW_POWER_FOG_SYNC_MS
          : NORMAL_FOG_SYNC_MS;
        if (now - lastFogSync < syncDelay) return;
        lastFogSync = now;
        updateFogOverlay(`
);

source = source.replace(
  `  const discoveredCoords = [...discoveredTileIds].map((tileId) =>
    tileId.split("_").map(Number)
  );
  const worldAnchor = map.project([0, 0]);`,
  `  const lowPower = isLowPowerDevice();
  const maxRevealTiles = lowPower ? LOW_POWER_REVEAL_LIMIT : NORMAL_REVEAL_LIMIT;
  const maxBoundaryEdges = lowPower ? LOW_POWER_BOUNDARY_LIMIT : NORMAL_BOUNDARY_LIMIT;
  const revealRadius = lowPower ? 1 : 2;
  const clearByDistance = lowPower ? [1, 0.24] : [1, 0.36, 0.12];
  const expandedWest = bounds.getWest() - TILE_SIZE * (revealRadius + 1);
  const expandedEast = bounds.getEast() + TILE_SIZE * (revealRadius + 1);
  const expandedSouth = bounds.getSouth() - TILE_SIZE * (revealRadius + 1);
  const expandedNorth = bounds.getNorth() + TILE_SIZE * (revealRadius + 1);
  const discoveredCoords = [...discoveredTileIds]
    .map((tileId) => tileId.split("_").map(Number))
    .filter(([tileX, tileY]) => {
      const tileWest = tileX * TILE_SIZE;
      const tileEast = tileWest + TILE_SIZE;
      const tileSouth = tileY * TILE_SIZE;
      const tileNorth = tileSouth + TILE_SIZE;

      return (
        tileEast >= expandedWest &&
        tileWest <= expandedEast &&
        tileNorth >= expandedSouth &&
        tileSouth <= expandedNorth
      );
    });
  const worldAnchor = map.project([0, 0]);`
);

source = source.replace(
  `  discoveredCoords.forEach(([tileX, tileY]) => {
    for (let xOffset = -2; xOffset <= 2; xOffset += 1) {
      for (let yOffset = -2; yOffset <= 2; yOffset += 1) {
        const distance = Math.max(Math.abs(xOffset), Math.abs(yOffset));
        const clearByDistance = [1, 0.36, 0.12];
        const clear = clearByDistance[distance] ?? 0;`,
  `  discoveredCoords.forEach(([tileX, tileY]) => {
    for (let xOffset = -revealRadius; xOffset <= revealRadius; xOffset += 1) {
      for (let yOffset = -revealRadius; yOffset <= revealRadius; yOffset += 1) {
        const distance = Math.max(Math.abs(xOffset), Math.abs(yOffset));
        const clear = clearByDistance[distance] ?? 0;`
);

source = source.replace(
  `    revealTiles.push({
      clear,
      points,
    });`,
  `    if (revealTiles.length >= maxRevealTiles) {
      return;
    }

    revealTiles.push({
      clear,
      points,
    });`
);

source = source.replace(
  `      boundaryEdges.push({
        from,
        to,
      });`,
  `      if (boundaryEdges.length >= maxBoundaryEdges) {
        return;
      }

      boundaryEdges.push({
        from,
        to,
      });`
);

const oldFogOverlay = `function MapFogOverlay({
  boundaryEdges,
  revealTiles,
  textureOffset,
  showBoundary,
}: {
  boundaryEdges: FogBoundaryEdge[];
  revealTiles: FogRevealTile[];
  textureOffset: FogTextureOffset;
  showBoundary: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fogTexture, setFogTexture] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    const image = new Image();

    image.onload = () => setFogTexture(image);
    image.src = "/fog/fog-texture.png";
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas || !fogTexture) {
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const lowPower = (navigator.hardwareConcurrency || 4) <= 4 || ((navigator as Navigator & { deviceMemory?: number }).deviceMemory || 4) <= 3;
    const dpr = lowPower ? 0.75 : Math.min(1.25, window.devicePixelRatio || 1);
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    const context = canvas.getContext("2d");

    if (!context) {
      return;
    }

    let animationFrame = 0;
    let lastPaint = 0;

    const paint = (time: number) => {
      if (time - lastPaint < (lowPower ? 280 : 140)) {
        animationFrame = window.requestAnimationFrame(paint);
        return;
      }

      lastPaint = time;
      drawFogCanvas(
        context,
        fogTexture,
        width,
        height,
        revealTiles,
        showBoundary ? boundaryEdges : [],
        textureOffset,
        time
      );
      animationFrame = window.requestAnimationFrame(paint);
    };

    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    animationFrame = window.requestAnimationFrame(paint);

    return () => window.cancelAnimationFrame(animationFrame);
  }, [boundaryEdges, fogTexture, revealTiles, showBoundary, textureOffset]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[12] h-full w-full"
    />
  );
}`;

const newFogOverlay = `function MapFogOverlay({
  boundaryEdges,
  revealTiles,
  textureOffset,
  showBoundary,
}: {
  boundaryEdges: FogBoundaryEdge[];
  revealTiles: FogRevealTile[];
  textureOffset: FogTextureOffset;
  showBoundary: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boundaryEdgesRef = useRef(boundaryEdges);
  const revealTilesRef = useRef(revealTiles);
  const showBoundaryRef = useRef(showBoundary);
  const textureOffsetRef = useRef(textureOffset);
  const [fogTexture, setFogTexture] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    boundaryEdgesRef.current = boundaryEdges;
    revealTilesRef.current = revealTiles;
    showBoundaryRef.current = showBoundary;
    textureOffsetRef.current = textureOffset;
  }, [boundaryEdges, revealTiles, showBoundary, textureOffset]);

  useEffect(() => {
    const image = new Image();

    image.onload = () => setFogTexture(image);
    image.src = "/fog/fog-texture.png";
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas || !fogTexture) {
      return;
    }

    const context = canvas.getContext("2d", { alpha: true });

    if (!context) {
      return;
    }

    const lowPower = isLowPowerDevice();
    const dpr = lowPower ? 0.55 : Math.min(1.15, window.devicePixelRatio || 1);
    let animationFrame = 0;
    let lastPaint = 0;
    let canvasWidth = 0;
    let canvasHeight = 0;

    const resizeCanvasIfNeeded = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);
      const nextCanvasWidth = Math.round(width * dpr);
      const nextCanvasHeight = Math.round(height * dpr);

      if (canvas.width !== nextCanvasWidth || canvas.height !== nextCanvasHeight) {
        canvas.width = nextCanvasWidth;
        canvas.height = nextCanvasHeight;
        canvasWidth = width;
        canvasHeight = height;
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      return { height, width };
    };

    const paint = (time: number) => {
      const minFrameTime = lowPower ? 420 : 170;

      if (time - lastPaint < minFrameTime) {
        animationFrame = window.requestAnimationFrame(paint);
        return;
      }

      lastPaint = time;
      const { height, width } = resizeCanvasIfNeeded();
      canvasWidth = width;
      canvasHeight = height;
      drawFogCanvas(
        context,
        fogTexture,
        canvasWidth,
        canvasHeight,
        revealTilesRef.current,
        showBoundaryRef.current ? boundaryEdgesRef.current : [],
        textureOffsetRef.current,
        time
      );
      animationFrame = window.requestAnimationFrame(paint);
    };

    resizeCanvasIfNeeded();
    animationFrame = window.requestAnimationFrame(paint);

    return () => window.cancelAnimationFrame(animationFrame);
  }, [fogTexture]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[12] h-full w-full"
    />
  );
}`;

if (!source.includes(oldFogOverlay)) {
  throw new Error("MapFogOverlay block not found");
}

source = source.replace(oldFogOverlay, newFogOverlay);

const helper = `function isLowPowerDevice() {
  if (typeof navigator === "undefined") {
    return false;
  }

  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  const cores = navigator.hardwareConcurrency || 4;
  const userAgent = navigator.userAgent.toLowerCase();

  return memory <= 3 || cores <= 4 || userAgent.includes("p20 lite");
}

`;

source = source.replace(`function updateFogOverlay(`, `${helper}function updateFogOverlay(`);

source = source.replace(
  `import { createTilePolygon, TILE_SIZE } from "../lib/tiles";`,
  `import { TILE_SIZE } from "../lib/tiles";`
);

fs.writeFileSync(mapViewPath, source, "utf8");

const nextTasksPath = path.join(repo, "docs", "NEXT_TASKS.md");
let nextTasks = fs.readFileSync(nextTasksPath, "utf8");
if (!nextTasks.includes("### Android P20 Lite performance result")) {
  nextTasks = nextTasks.replace(
    `### Kolejny krok\r\n\r\n- zweryfikowac spowolniona mgle na iPhone\r\n- wykonac TASK-013: Android background GPS test\r\n- uwzglednic ograniczenie iPhone PWA: przy zablokowanym ekranie iOS moze wstrzymac PWA w tle, dlatego na iPhonie zalecane jest odkrywanie z aktywnym ekranem`,
    `### Kolejny krok\r\n\r\n- zweryfikowac spowolniona mgle na iPhone\r\n- wykonac TASK-013: Android background GPS test\r\n- uwzglednic ograniczenie iPhone PWA: przy zablokowanym ekranie iOS moze wstrzymac PWA w tle, dlatego na iPhonie zalecane jest odkrywanie z aktywnym ekranem\r\n\r\n### Android P20 Lite performance result\r\n\r\n- Huawei P20 Lite: FAIL przed optymalizacja - mapa dzialala bardzo slabo, gesty przesuwania praktycznie nie byly uzywalne.\r\n- Wykonano optymalizacje renderingowe: usunieto niewidoczne warstwy kafelkow MapLibre, ograniczono przeliczenia mgly do widocznego obszaru i zmniejszono koszt canvas fog na slabszych urzadzeniach.\r\n- Wymagany ponowny test fizyczny po wdrozeniu nowej wersji APK/PWA.`
  );
}
fs.writeFileSync(nextTasksPath, nextTasks, "utf8");

const todoPath = path.join(repo, "docs", "TODO.md");
let todo = fs.readFileSync(todoPath, "utf8");
if (!todo.includes("Android P20 Lite map performance retest")) {
  todo = todo.replace(
    `- [ ] Android: fizyczny test mapy, mgly, GPS i background tracking`,
    `- [ ] Android: fizyczny test mapy, mgly, GPS i background tracking\r\n- [ ] Android P20 Lite map performance retest po optymalizacji MapLibre/Fog`
  );
}
fs.writeFileSync(todoPath, todo, "utf8");

const changelogPath = path.join(repo, "docs", "CHANGELOG.md");
let changelog = fs.readFileSync(changelogPath, "utf8");
const entry = `# 1.4 - Android map performance fix - 2026-06-23\r\n\r\n- Zoptymalizowano ekran mapy pod slabsze telefony Android, w tym Huawei P20 Lite.\r\n- Usunieto niewidoczne warstwy MapLibre tworzone dla kazdego odkrytego kafelka.\r\n- Ograniczono przeliczanie Fog of Discovery do widocznego obszaru mapy i zmniejszono koszt canvas fog na low-end Android.\r\n\r\n`;
if (!changelog.includes("# 1.4 - Android map performance fix - 2026-06-23")) {
  changelog = entry + changelog;
}
fs.writeFileSync(changelogPath, changelog, "utf8");
