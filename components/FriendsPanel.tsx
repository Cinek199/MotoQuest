"use client";

import { useEffect, useRef, useState } from "react";

import { getProfile } from "../lib/profile";
import {
  type CardStats,
  type Friend,
  getFriends,
  getMyStats,
  importFriendCard,
  saveFriends,
  shareMyCard,
} from "../lib/progressCard";
import { subscribeStorageRefresh } from "../lib/useStorageRefresh";

type Row = {
  id: string;
  nick: string;
  color: string;
  me: boolean;
  stats: CardStats;
  friend?: Friend;
};

function formatArea(area: number) {
  return area < 10 ? `${area.toFixed(1)} km2` : `${Math.round(area)} km2`;
}

function ageLabel(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days <= 0) return "dzisiaj";
  if (days === 1) return "wczoraj";
  return `${days} dni temu`;
}

// Ranking Ty + znajomi z kart postepu (bez kont i serwerow).
export default function FriendsPanel() {
  const [rows, setRows] = useState<Row[]>([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const load = () => {
      const me: Row = {
        id: "me",
        nick: getProfile().nickname || "Ty",
        color: "#ff6b00",
        me: true,
        stats: getMyStats(),
      };
      const friends = getFriends().map<Row>((friend) => ({
        id: friend.id,
        nick: friend.nick,
        color: friend.color,
        me: false,
        stats: friend.stats,
        friend,
      }));
      setRows([me, ...friends].sort((a, b) => b.stats.tiles - a.stats.tiles));
    };
    load();
    return subscribeStorageRefresh(load, 15000);
  }, []);

  const share = async () => {
    setBusy(true);
    setStatus("");
    try {
      await shareMyCard();
      setStatus("Karta gotowa - wyslij ja znajomym. Po kolejnych wyprawach wyslij nowa.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (!/cancel/i.test(message)) setStatus("Nie udalo sie udostepnic karty.");
    } finally {
      setBusy(false);
    }
  };

  const importCard = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const { friend, updated } = await importFriendCard(await file.text());
      setStatus(updated ? `Zaktualizowano: ${friend.nick}` : `Dodano znajomego: ${friend.nick}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Nie udalo sie wczytac karty.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const toggleVisible = (id: string) => {
    saveFriends(getFriends().map((f) => (f.id === id ? { ...f, visible: !f.visible } : f)));
  };

  const remove = (friend: Friend) => {
    if (!window.confirm(`Usunac ${friend.nick} z listy znajomych?`)) return;
    saveFriends(getFriends().filter((f) => f.id !== friend.id));
  };

  return (
    <section className="mq-ranking-premium">
      <div className="mq-ranking-premium-head">
        <div>
          <span className="mq-profile-eyebrow">Znajomi</span>
          <h2>Ranking odkrywcow</h2>
          <p>
            Bez kont: wymieniacie sie kartami postepu przez komunikator. Ranking
            pokazuje stan z ostatnio otrzymanej karty.
          </p>
        </div>
        <div className="mq-ranking-premium-pill">
          <strong>{rows.length - 1}</strong>
          <span>znajomych</span>
        </div>
      </div>

      <div className="mq-settings-actions" style={{ margin: "12px 0" }}>
        <button type="button" className="mq-setting-link" disabled={busy} onClick={() => void share()}>
          Udostepnij moj postep
        </button>
        <button
          type="button"
          className="mq-setting-link"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          Dodaj karte znajomego
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(event) => void importCard(event.target.files?.[0])}
        />
      </div>
      {status ? <div className="mq-ranking-premium-empty">{status}</div> : null}

      <div className="mq-ranking-premium-list">
        {rows.map((row, index) => (
          <article key={row.id} className="mq-ranking-premium-row">
            <strong className="mq-ranking-premium-position">{index + 1}</strong>
            <div
              className="mq-ranking-avatar"
              style={{ background: row.color, color: "#111", fontWeight: 800 }}
            >
              {row.nick.slice(0, 1).toUpperCase()}
            </div>
            <div className="mq-ranking-premium-player">
              <b>
                {row.nick}
                {row.me ? " (Ty)" : ""}
              </b>
              <span>
                {row.stats.towns} miejsc. · {row.stats.voivodeships} woj. · {Math.round(row.stats.distanceKm)} km
                {row.friend ? ` · karta ${ageLabel(row.friend.exportedAt)}` : ""}
              </span>
              {row.friend ? (
                <span style={{ display: "flex", gap: 12, marginTop: 4 }}>
                  <button
                    type="button"
                    onClick={() => toggleVisible(row.id)}
                    style={{ color: row.friend.visible ? row.color : "#888", fontSize: 12 }}
                  >
                    {row.friend.visible ? "Na mapie: tak" : "Na mapie: nie"}
                  </button>
                  <button
                    type="button"
                    onClick={() => row.friend && remove(row.friend)}
                    style={{ color: "#888", fontSize: 12 }}
                  >
                    Usun
                  </button>
                </span>
              ) : null}
            </div>
            <em className="mq-ranking-premium-area">
              {formatArea(row.stats.areaKm2)}
              <span>obszaru</span>
            </em>
          </article>
        ))}
      </div>
    </section>
  );
}
