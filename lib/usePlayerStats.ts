"use client";

import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import { subscribeStorageRefresh } from "./useStorageRefresh";
import { unlockAchievement } from "./achievements";
import {
  getDiscoveredAreaKm2,
  getPolandDiscoveryPercent,
} from "./explorationProgress";

export interface PlayerStats {
  areaKm2: number;
  discoveryPercent: number;
  tiles: number;
  towns: number;
  xp: number;
  level: number;
}

export function usePlayerStats() {
  const [stats, setStats] = useState<PlayerStats>({
    areaKm2: 0,
    discoveryPercent: 0,
    tiles: 0,
    towns: 0,
    xp: 0,
    level: 1,
  });

  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) return;

      const update = async () => {
        const tiles = JSON.parse(
          localStorage.getItem("mq_tiles") || "[]"
        ).length;

        const towns = JSON.parse(
          localStorage.getItem("mq_towns") || "[]"
        ).length;

        const voivodeships = JSON.parse(
          localStorage.getItem("mq_voivodeships") || "[]"
        ).length;
        const trips = JSON.parse(
          localStorage.getItem("mq_trips") || "[]"
        ).length;
        const distance = Number(localStorage.getItem("mq_distance") || "0");

        unlockProgressAchievements({
          areaKm2: getDiscoveredAreaKm2(tiles),
          distance,
          tiles,
          towns,
          trips,
          voivodeships,
        });

        const achievements = JSON.parse(
          localStorage.getItem("mq_achievements") || "[]"
        );

        const achievementXp = achievements.reduce(
          (sum: number, a: any) => sum + (a.xp || 0),
          0
        );

        const xp =
          tiles * 25 +
          towns * 250 +
          achievementXp;

        const level =
          Math.floor(xp / 1000) + 1;

        setStats({
          areaKm2: getDiscoveredAreaKm2(tiles),
          discoveryPercent: getPolandDiscoveryPercent(tiles),
          tiles,
          towns,
          xp,
          level,
        });

      };

      await update();

      // Bez ciaglego odpytywania - odswiezenie po zmianie postepu.
      cleanup = subscribeStorageRefresh(() => void update(), 15000);
    }

    let cleanup: (() => void) | undefined;
    let cancelled = false;
    void init().then(() => {
      if (cancelled) cleanup?.();
    });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  return stats;
}

function unlockProgressAchievements({
  areaKm2,
  distance,
  tiles,
  towns,
  trips,
  voivodeships,
}: {
  areaKm2: number;
  distance: number;
  tiles: number;
  towns: number;
  trips: number;
  voivodeships: number;
}) {
  if (towns >= 10) {
    unlockAchievement("towns-10", "Lokalny odkrywca", 500);
  }

  if (towns >= 50) {
    unlockAchievement("towns-50", "Miliony drog", 1500);
  }

  if (areaKm2 >= 25 || tiles >= 100) {
    unlockAchievement("tiles-100", "Odkrywca obszaru", 750);
  }

  if (areaKm2 >= 250 || tiles >= 1000) {
    unlockAchievement("tiles-1000", "Kartograf powierzchni", 3000);
  }

  if (voivodeships >= 8) {
    unlockAchievement("voivodeships-8", "Pol Polski", 2500);
  }

  if (voivodeships >= 16) {
    unlockAchievement("voivodeships-16", "Korona Polski", 7000);
  }

  if (distance >= 100) {
    unlockAchievement("distance-100", "Setka na liczniku", 1000);
  }

  if (distance >= 1000) {
    unlockAchievement("distance-1000", "Dlugodystansowiec", 5000);
  }

  if (trips >= 10) {
    unlockAchievement("trip-10", "Kolekcjoner tras", 2500);
  }
}
