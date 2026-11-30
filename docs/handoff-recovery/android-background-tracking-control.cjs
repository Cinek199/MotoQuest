const fs = require("fs");
const path = require("path");

const repo = "C:\\Users\\marci\\Desktop\\motoquest-app";

function write(file, content) {
  fs.writeFileSync(file, content, "utf8");
}

const nativeAndroidPath = path.join(repo, "lib", "nativeAndroid.ts");
let nativeAndroid = fs.readFileSync(nativeAndroidPath, "utf8");

if (!nativeAndroid.includes("export async function stopNativeBackgroundTracking")) {
  nativeAndroid = nativeAndroid.replace(
    `export async function drainNativeLocations() {
  if (!isNativeAndroid()) {
    return [];
  }

  const result = await MotoQuestNative.drainLocations();
  return Array.isArray(result.points) ? result.points : [];
}
`,
    `export async function stopNativeBackgroundTracking() {
  if (!isNativeAndroid()) {
    return false;
  }

  await MotoQuestNative.stopBackgroundTracking();
  return true;
}

export async function drainNativeLocations() {
  if (!isNativeAndroid()) {
    return [];
  }

  const result = await MotoQuestNative.drainLocations();
  return Array.isArray(result.points) ? result.points : [];
}
`
  );
}

write(nativeAndroidPath, nativeAndroid);

const trackingPath = path.join(repo, "lib", "useMotoQuestTracking.ts");
let tracking = fs.readFileSync(trackingPath, "utf8");

tracking = tracking.replace(
  `import {
  drainNativeLocations,
  isNativeAndroid,
  type NativeLocationPoint,
  startNativeBackgroundTracking,
} from "./nativeAndroid";`,
  `import {
  drainNativeLocations,
  isNativeAndroid,
  stopNativeBackgroundTracking,
  type NativeLocationPoint,
  startNativeBackgroundTracking,
} from "./nativeAndroid";`
);

tracking = tracking.replace(
  `import { appendActiveTripPoint } from "./trips";`,
  `import { appendActiveTripPoint, getActiveTrip } from "./trips";`
);

tracking = tracking.replace(
  `    const syncNativeTracking = async () => {
      if (!isNativeAndroid() || nativeSyncRunning) {
        return;
      }

      nativeSyncRunning = true;

      try {
        await startNativeBackgroundTracking();
        const points = await drainNativeLocations();

        if (points.length > 0) {
          await handleNativeLocations(points, map);
        }
      } catch (error) {
        if (
          !(error instanceof Error) ||
          !error.message.includes("LOCATION_PERMISSION_REQUIRED")
        ) {
          console.error("Native background tracking error:", error);
        }
      } finally {
        nativeSyncRunning = false;
      }
    };`,
  `    const syncNativeTracking = async () => {
      if (!isNativeAndroid() || nativeSyncRunning) {
        return;
      }

      nativeSyncRunning = true;

      try {
        const activeTrip = getActiveTrip();

        if (!activeTrip) {
          await stopNativeBackgroundTracking();
          return;
        }

        await startNativeBackgroundTracking();
        const points = await drainNativeLocations();

        if (points.length > 0) {
          await handleNativeLocations(points, map);
        }
      } catch (error) {
        if (
          !(error instanceof Error) ||
          !error.message.includes("LOCATION_PERMISSION_REQUIRED")
        ) {
          console.error("Native background tracking error:", error);
        }
      } finally {
        nativeSyncRunning = false;
      }
    };`
);

tracking = tracking.replace(
  `      cleanupCompass();
      if (markerAnimationRef.current !== null) window.cancelAnimationFrame(markerAnimationRef.current);`,
  `      cleanupCompass();
      if (!getActiveTrip()) {
        void stopNativeBackgroundTracking();
      }
      if (markerAnimationRef.current !== null) window.cancelAnimationFrame(markerAnimationRef.current);`
);

write(trackingPath, tracking);

const mapViewPath = path.join(repo, "components", "MapView.tsx");
let mapView = fs.readFileSync(mapViewPath, "utf8");

mapView = mapView.replace(
  `import {
  enterNativePictureInPicture,
  isNativeAndroid,
} from "../lib/nativeAndroid";`,
  `import {
  enterNativePictureInPicture,
  isNativeAndroid,
  stopNativeBackgroundTracking,
} from "../lib/nativeAndroid";`
);

mapView = mapView.replace(
  `    setActiveTrip(null);

    const {
      data: { user },
    } = await supabase.auth.getUser();`,
  `    setActiveTrip(null);
    await stopNativeBackgroundTracking();

    const {
      data: { user },
    } = await supabase.auth.getUser();`
);

write(mapViewPath, mapView);

const servicePath = path.join(repo, "android", "app", "src", "main", "java", "pl", "motoquest", "app", "BackgroundLocationService.java");
let service = fs.readFileSync(servicePath, "utf8");

service = service.replace(
  `        startLocationUpdates();
        return START_STICKY;
    }`,
  `        startLocationUpdates();
        return START_NOT_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        stopSelf();
        super.onTaskRemoved(rootIntent);
    }`
);

write(servicePath, service);

const changelogPath = path.join(repo, "docs", "CHANGELOG.md");
let changelog = fs.readFileSync(changelogPath, "utf8");
const entry = `# 1.4 - Android background tracking control - 2026-06-23\r\n\r\n- Zmieniono uruchamianie Android background GPS: usluga startuje tylko podczas aktywnej wyprawy.\r\n- Dodano zatrzymanie natywnego sledzenia po zakonczeniu wyprawy oraz gdy nie ma aktywnej trasy.\r\n- Zmieniono usluge Android na START_NOT_STICKY, aby nie wznawiala sie samoczynnie po zamknieciu aplikacji.\r\n\r\n`;
if (!changelog.includes("# 1.4 - Android background tracking control - 2026-06-23")) {
  changelog = entry + changelog;
}
write(changelogPath, changelog);

const todoPath = path.join(repo, "docs", "TODO.md");
let todo = fs.readFileSync(todoPath, "utf8");
if (!todo.includes("Android: sprawdzic, czy usluga background GPS nie startuje bez aktywnej wyprawy")) {
  todo = todo.replace(
    `- [ ] Android P20 Lite map performance retest po optymalizacji MapLibre/Fog`,
    `- [ ] Android P20 Lite map performance retest po optymalizacji MapLibre/Fog\r\n- [ ] Android: sprawdzic, czy usluga background GPS nie startuje bez aktywnej wyprawy\r\n- [ ] Android: sprawdzic, czy usluga background GPS znika po zakonczeniu wyprawy`
  );
}
write(todoPath, todo);
