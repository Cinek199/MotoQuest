"use client";

import { useRef, useState } from "react";

import { estimateMapArea, prefetchMapArea } from "../lib/mapTileCache";

const RADII = [5, 10, 20, 40];

function getPosition() {
  return new Promise<GeolocationPosition>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      maximumAge: 10 * 60 * 1000,
      timeout: 15000,
    })
  );
}

// Pobranie mapy okolicy przed wyjazdem w teren bez zasiegu.
export default function OfflineMapPanel() {
  const [radius, setRadius] = useState(10);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const start = async () => {
    setBusy(true);
    setStatus("Ustalanie pozycji...");
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const position = await getPosition();
      const { latitude: lat, longitude: lon } = position.coords;
      const estimate = estimateMapArea(lat, lon, radius);

      if (
        !window.confirm(
          `Pobrac mape w promieniu ${radius} km? To ok. ${estimate.count} kafelkow, do ~${estimate.megabytes} MB. Najlepiej przez Wi-Fi.`
        )
      ) {
        setStatus("");
        return;
      }

      const result = await prefetchMapArea(
        lat,
        lon,
        radius,
        (done, total) => setStatus(`Pobieranie: ${Math.round((done / total) * 100)}% (${done}/${total})`),
        controller.signal
      );

      if (controller.signal.aborted) {
        setStatus("Przerwano. Pobrana czesc zostaje w telefonie.");
      } else if (result.failed > 0) {
        setStatus(`Gotowe, ale ${result.failed} z ${result.total} plikow sie nie pobralo (brak internetu?). Mozna powtorzyc.`);
      } else {
        setStatus(`Gotowe: mapa ${radius} km wokol Ciebie dziala bez internetu.`);
      }
    } catch (error) {
      setStatus(
        error instanceof GeolocationPositionError
          ? "Brak pozycji GPS - wlacz lokalizacje i sprobuj ponownie."
          : "Nie udalo sie pobrac mapy. Sprawdz internet."
      );
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  return (
    <div className="mq-settings-group">
      <div className="mq-settings-group-head">
        <span className="mq-profile-eyebrow">Mapa offline</span>
        <h3>Pobierz mape okolicy</h3>
      </div>

      <div className="mq-settings-nick">
        <label htmlFor="offline-radius">
          Przed wyjazdem w teren bez zasiegu. Obejrzane wczesniej miejsca i tak zostaja w telefonie.
        </label>
        <div className="mq-settings-nick-row">
          <select
            id="offline-radius"
            value={radius}
            disabled={busy}
            onChange={(event) => setRadius(Number(event.target.value))}
            style={{ flex: 1 }}
          >
            {RADII.map((r) => (
              <option key={r} value={r}>
                {r} km wokol mnie
              </option>
            ))}
          </select>
          {busy ? (
            <button type="button" onClick={() => abortRef.current?.abort()}>
              Przerwij
            </button>
          ) : (
            <button type="button" onClick={() => void start()}>
              Pobierz
            </button>
          )}
        </div>
        {status ? <small>{status}</small> : null}
      </div>
    </div>
  );
}
