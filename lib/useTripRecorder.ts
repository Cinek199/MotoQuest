"use client";

// Zapis aktywnej wyprawy, gdy ekran Mapa NIE jest otwarty (Profil, Garaz itd.).
// Na mapie robi to useMotoQuestTracking - ten hook wtedy spi (enabled=false),
// wiec oba nigdy nie zapisuja tych samych punktow.

import { useEffect } from "react";

import { unlockAchievement } from "./achievements";
import { calculateDistanceKm } from "./distance";
import { addDistanceToActiveBike } from "./garage";
import { getVoivodeship } from "./getVoivodeship";
import {
  drainNativeLocations,
  isNativeAndroid,
  type NativeLocationPoint,
  startNativeBackgroundTracking,
} from "./nativeAndroid";
import { getTownName } from "./reverseGeocode";
import { addUniqueString, getJson, getNumber, setJson, setNumber, STORAGE_KEYS } from "./storage";
import { getTileId } from "./tiles";
import { appendActiveTripPoint, hasActiveTrip } from "./trips";
import { unlockDistanceAchievements } from "./useMotoQuestTracking";

type Point = {
  accuracy: number | null;
  lat: number;
  lon: number;
  speedKmh: number | null;
  timestamp: number;
};

function voivodeshipSlug(name: string) {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function useTripRecorder(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;

    let watchId: number | null = null;
    let last: { lat: number; lon: number } | null = null;
    let lastPlaceCheck = 0;
    let nativeBusy = false;
    // Ponowny start uslugi co 30 s (gdyby system ja zamknal), nie co 4 s.
    let nativeStartedAt = 0;
    let stopped = false;

    const notify = () => {
      window.dispatchEvent(new Event("motoquest-progress-updated"));
      window.dispatchEvent(new Event("storage"));
    };

    const recordPoint = async (point: Point, checkPlace: boolean) => {
      appendActiveTripPoint(point);

      if (last) {
        const km = calculateDistanceKm(last.lat, last.lon, point.lat, point.lon);
        if (km < 2) {
          const total = getNumber(STORAGE_KEYS.distance) + km;
          setNumber(STORAGE_KEYS.distance, total);
          addDistanceToActiveBike(km);
          unlockDistanceAchievements(total);
        }
      }
      last = { lat: point.lat, lon: point.lon };

      const tiles = getJson<string[]>(STORAGE_KEYS.tiles, []);
      const tileId = getTileId(point.lat, point.lon);
      const newTile = !tiles.includes(tileId);
      if (newTile) setJson(STORAGE_KEYS.tiles, [...tiles, tileId]);

      if (!checkPlace && !newTile) return;

      const voivodeship = await getVoivodeship(point.lat, point.lon);
      if (voivodeship !== "Nieznane") {
        if (newTile) {
          const counts = getJson<Record<string, number>>(STORAGE_KEYS.voivodeshipTiles, {});
          const slug = voivodeshipSlug(voivodeship);
          counts[slug] = (counts[slug] || 0) + 1;
          setJson(STORAGE_KEYS.voivodeshipTiles, counts);
        }
        if (addUniqueString(STORAGE_KEYS.voivodeships, voivodeship).added) {
          unlockAchievement("first-voivodeship", "Pierwsze województwo", 500);
        }
        window.dispatchEvent(new Event("mq-voivodeships-updated"));
      }

      if (checkPlace) {
        const town = await getTownName(point.lat, point.lon);
        if (town !== "Nieznana" && addUniqueString(STORAGE_KEYS.towns, town).added) {
          unlockAchievement("first-town", "Pierwsza miejscowość", 100);
        }
      }
    };

    const startWatch = () => {
      if (watchId !== null || !("geolocation" in navigator)) return;
      watchId = navigator.geolocation.watchPosition(
        (position) => {
          if (!hasActiveTrip()) return;
          if (last && (position.coords.accuracy ?? 0) > 120) return;
          const now = Date.now();
          const checkPlace = now - lastPlaceCheck > 15000;
          if (checkPlace) lastPlaceCheck = now;
          void recordPoint(
            {
              accuracy: position.coords.accuracy ?? null,
              lat: position.coords.latitude,
              lon: position.coords.longitude,
              speedKmh:
                typeof position.coords.speed === "number" && Number.isFinite(position.coords.speed)
                  ? position.coords.speed * 3.6
                  : null,
              timestamp: position.timestamp || now,
            },
            checkPlace
          ).then(notify);
        },
        () => {},
        { enableHighAccuracy: true, maximumAge: 0 }
      );
    };

    const stopWatch = () => {
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      watchId = null;
    };

    // Punkty zebrane przez usluge Android, gdy aplikacja byla w tle.
    const syncNative = async () => {
      if (!isNativeAndroid() || nativeBusy || !hasActiveTrip()) return;
      nativeBusy = true;
      try {
        if (Date.now() - nativeStartedAt > 30000) {
          await startNativeBackgroundTracking();
          nativeStartedAt = Date.now();
        }
        const points = (await drainNativeLocations())
          .filter((p: NativeLocationPoint) => Number.isFinite(p.lat) && Number.isFinite(p.lon))
          .sort((a, b) => a.timestamp - b.timestamp);
        for (let i = 0; i < points.length; i += 1) {
          const p = points[i];
          await recordPoint(
            {
              accuracy: p.accuracy,
              lat: p.lat,
              lon: p.lon,
              speedKmh: typeof p.speed === "number" && Number.isFinite(p.speed) ? p.speed * 3.6 : null,
              timestamp: p.timestamp,
            },
            i === points.length - 1
          );
        }
        if (points.length) notify();
      } catch {
        // brak uprawnien - zapis z przegladarki nadal dziala
      } finally {
        nativeBusy = false;
      }
    };

    // Wyprawa moze zostac rozpoczeta/zakonczona z panelu Wyprawy w trakcie.
    const tick = () => {
      if (stopped) return;
      if (hasActiveTrip()) {
        startWatch();
        void syncNative();
      } else {
        stopWatch();
        nativeStartedAt = 0;
      }
    };

    tick();
    const interval = window.setInterval(tick, 4000);
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      stopped = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      stopWatch();
    };
  }, [enabled]);
}
