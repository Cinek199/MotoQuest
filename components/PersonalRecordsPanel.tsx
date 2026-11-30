"use client";

import { useEffect, useState } from "react";

import { getDiscoveredAreaKm2 } from "../lib/explorationProgress";
import { getJson, getNumber, STORAGE_KEYS } from "../lib/storage";
import type { FinishedTrip } from "../lib/trips";

type RecordItem = {
  id: string;
  label: string;
  value: string;
  detail: string;
};

function formatKm(value: number) {
  return value < 100 ? `${value.toFixed(1)} km` : `${Math.round(value)} km`;
}

function formatMinutes(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

function bestBy(trips: FinishedTrip[], pick: (trip: FinishedTrip) => number) {
  let best: FinishedTrip | null = null;
  let bestValue = 0;
  for (const trip of trips) {
    const value = Number(pick(trip) || 0);
    if (value > bestValue) {
      best = trip;
      bestValue = value;
    }
  }
  return { trip: best, value: bestValue };
}

function tripLabel(trip: FinishedTrip | null) {
  if (!trip) return "Brak wypraw";
  return `${trip.name || "Wyprawa"} - ${trip.date || ""}`.trim();
}

function buildRecords(): { records: RecordItem[]; totals: RecordItem[] } {
  const trips = getJson<FinishedTrip[]>(STORAGE_KEYS.trips, []);
  const tiles = getJson<unknown[]>(STORAGE_KEYS.tiles, []);
  const towns = getJson<unknown[]>(STORAGE_KEYS.towns, []);
  const distance = getNumber(STORAGE_KEYS.distance);

  const longest = bestBy(trips, (t) => t.distance);
  const duration = bestBy(trips, (t) => t.duration);
  const avg = bestBy(trips, (t) => (t.distance >= 1 ? t.averageSpeedKmh : 0));
  const topTiles = bestBy(trips, (t) => t.tiles);
  const topTowns = bestBy(trips, (t) => t.towns);
  const topXp = bestBy(trips, (t) => t.xp);
  const vmax = bestBy(trips, (t) =>
    Math.max(0, ...(t.route || []).map((p) => Number(p.speedKmh || 0)).filter((v) => v < 330))
  );

  const records: RecordItem[] = [
    { id: "longest", label: "Najdluzsza wyprawa", value: formatKm(longest.value), detail: tripLabel(longest.trip) },
    { id: "duration", label: "Najdluzej w siodle", value: formatMinutes(duration.value), detail: tripLabel(duration.trip) },
    { id: "vmax", label: "Predkosc maksymalna", value: `${Math.round(vmax.value)} km/h`, detail: tripLabel(vmax.trip) },
    { id: "avg", label: "Najlepsza srednia", value: `${Math.round(avg.value)} km/h`, detail: tripLabel(avg.trip) },
    { id: "tiles", label: "Najwiecej kafelkow", value: `${topTiles.value}`, detail: tripLabel(topTiles.trip) },
    { id: "towns", label: "Najwiecej miejscowosci", value: `${topTowns.value}`, detail: tripLabel(topTowns.trip) },
    { id: "xp", label: "Najwiecej XP w wyprawie", value: `${topXp.value} XP`, detail: tripLabel(topXp.trip) },
  ];

  const area = getDiscoveredAreaKm2(tiles.length);
  const totals: RecordItem[] = [
    { id: "trips", label: "Wyprawy", value: `${trips.length}`, detail: "zapisane" },
    { id: "distance", label: "Dystans", value: formatKm(distance), detail: "lacznie" },
    { id: "area", label: "Obszar", value: area < 10 ? `${area.toFixed(1)} km2` : `${Math.round(area)} km2`, detail: `${tiles.length} kafelkow` },
    { id: "townsTotal", label: "Miejscowosci", value: `${towns.length}`, detail: "odkryte" },
  ];

  return { records, totals };
}

export default function PersonalRecordsPanel() {
  const [data, setData] = useState<ReturnType<typeof buildRecords> | null>(null);

  useEffect(() => {
    const sync = () => setData(buildRecords());
    sync();
    window.addEventListener("motoquest-progress-updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("motoquest-progress-updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  if (!data) {
    return <div className="mq-ranking-premium-empty">Ladowanie rekordow...</div>;
  }

  const podium = data.totals.slice(0, 3);

  return (
    <section className="mq-ranking-premium">
      <div className="mq-ranking-premium-head">
        <div>
          <span className="mq-profile-eyebrow">Twoja droga</span>
          <h2>Rekordy osobiste</h2>
          <p>Najlepsze wyniki z Twoich wypraw. Wszystko liczone w telefonie.</p>
        </div>

        <div className="mq-ranking-premium-pill">
          <strong>{data.totals[3].value}</strong>
          <span>miejscowosci</span>
        </div>
      </div>

      <div className="mq-ranking-podium">
        {podium.map((item, index) => (
          <article
            key={item.id}
            className={["mq-ranking-podium-card", `is-place-${index + 1}`].join(" ")}
          >
            <div className="mq-ranking-podium-rank">{index + 1}</div>
            <strong>{item.value}</strong>
            <span>{item.label}</span>
            <em>{item.detail}</em>
          </article>
        ))}
      </div>

      <div className="mq-ranking-premium-list">
        {data.records.map((item, index) => (
          <article key={item.id} className="mq-ranking-premium-row">
            <strong className="mq-ranking-premium-position">{index + 1}</strong>
            <div className="mq-ranking-premium-player">
              <b>{item.label}</b>
              <span>{item.detail}</span>
            </div>
            <em className="mq-ranking-premium-area">{item.value}</em>
          </article>
        ))}
      </div>
    </section>
  );
}
