"use client";

import { useEffect, useState } from "react";

import { getProfile, saveProfile } from "../lib/profile";
import { supabase } from "../lib/supabase";
import OfflineMapPanel from "./OfflineMapPanel";

const options = [
  [
    "mq-setting-notifications",
    "Powiadomienia",
    "Informacje o nowych osiągnięciach",
  ],
  [
    "mq-setting-discovery",
    "Ruchoma mgła",
    "Animowany dryf mgły na mapie (wyłącz, by oszczędzać baterię)",
  ],
  [
    "mq-setting-wake",
    "Nie wygaszaj podczas jazdy",
    "Ekran włączony, gdy nagrywasz jazdę (Start jazdy)",
  ],
] as const;

function detectIosPwa() {
  if (typeof window === "undefined") {
    return false;
  }

  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

  const isIos =
    /iPad|iPhone|iPod/.test(window.navigator.userAgent) ||
    (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);

  return standalone && isIos;
}

export default function SettingsPanel() {
  const [values, setValues] = useState<Record<string, boolean>>({});
  const [nickname, setNickname] = useState("");
  const [status, setStatus] = useState("");
  const [showIosPwaNotice, setShowIosPwaNotice] = useState(false);

  useEffect(() => {
    setValues(
      Object.fromEntries(
        options.map(([key]) => [key, localStorage.getItem(key) !== "0"])
      )
    );
    setNickname(getProfile().nickname);
    setShowIosPwaNotice(detectIosPwa());
  }, []);

  const toggle = (key: string) => {
    setValues((current) => {
      const next = !current[key];

      localStorage.setItem(key, next ? "1" : "0");

      return { ...current, [key]: next };
    });
  };

  const saveNickname = async () => {
    const clean = nickname.trim();

    if (clean.length < 3) {
      return setStatus("Nick musi mieć minimum 3 znaki.");
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user && !user.is_anonymous) {
      const { data: taken } = await supabase
        .from("profiles")
        .select("id")
        .ilike("username", clean)
        .neq("id", user.id)
        .maybeSingle();

      if (taken) {
        return setStatus("Ten nick jest już zajęty.");
      }

      const { error } = await supabase.from("profiles").upsert({
        id: user.id,
        updated_at: new Date().toISOString(),
        username: clean,
      });

      if (error) {
        return setStatus("Nie udało się zapisać nicku w chmurze.");
      }
    }

    saveProfile({ ...getProfile(), nickname: clean });
    window.dispatchEvent(new Event("motoquest-progress-updated"));
    setStatus("Nick został zapisany.");
  };

  return (
    <section className="mq-settings-panel">
      <div className="mq-settings-hero">
        <div className="mq-settings-hero-mark">MQ</div>
        <div>
          <span className="mq-profile-eyebrow">Ustawienia konta</span>
          <h2>Centrum kontroli MotoQuest</h2>
          <p>
            Tutaj zarządzasz tożsamością kierowcy i preferencjami. Wszystkie
            dane są zapisane w tym telefonie.
          </p>
        </div>
      </div>

      <div className="mq-settings-group">
        <div className="mq-settings-group-head">
          <span className="mq-profile-eyebrow">Profil</span>
          <h3>Nick użytkownika</h3>
        </div>

        <div className="mq-settings-nick">
          <label htmlFor="settings-nickname">Jak będziesz widoczny w aplikacji</label>
          <div className="mq-settings-nick-row">
            <input
              id="settings-nickname"
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
            />
            <button type="button" onClick={() => void saveNickname()}>
              Zapisz
            </button>
          </div>
          {status ? <small>{status}</small> : null}
        </div>
      </div>

      <div className="mq-settings-group">
        <div className="mq-settings-group-head">
          <span className="mq-profile-eyebrow">Preferencje</span>
          <h3>Komfort jazdy i odkrywania</h3>
        </div>

        <div className="mq-settings-list">
          {options.map(([key, title, description]) => (
            <button
              key={key}
              type="button"
              className="mq-setting-row"
              onClick={() => toggle(key)}
            >
              <span className="mq-setting-copy">
                <b>{title}</b>
                <small>{description}</small>
              </span>
              <i className={values[key] ? "is-on" : ""}>
                <em />
              </i>
            </button>
          ))}
        </div>
      </div>

      {showIosPwaNotice ? (
        <div className="mq-settings-notice" role="note" aria-label="Informacja o iPhone PWA">
          <strong>iPhone PWA</strong>
          <p>
            Na iPhone odkrywanie trasy działa najpewniej przy aktywnym ekranie.
            iOS może wstrzymac PWA po zablokowaniu ekranu.
          </p>
        </div>
      ) : null}

      <OfflineMapPanel />

      <div className="mq-settings-version">MotoQuest 2.6 offline</div>
    </section>
  );
}