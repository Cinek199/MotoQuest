"use client";

import { Capacitor } from "@capacitor/core";
import { useEffect, useRef, useState } from "react";

import {
  exportLocalBackup,
  importLocalBackup,
  saveFullBackupToDocuments,
} from "../lib/localBackend";

// Zastepuje panel chmury: dane sa tylko w telefonie, wiec dajemy
// kopie zapasowa do pliku (np. przed zmiana telefonu lub reinstalacja).
export default function BackupPanel() {
  const [status, setStatus] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const [lastAuto, setLastAuto] = useState("");

  useEffect(() => {
    const value = localStorage.getItem("mq_last_auto_backup");
    if (value) setLastAuto(new Date(value).toLocaleString("pl-PL"));
  }, []);

  const exportBackup = async () => {
    setStatus("Zapisywanie kopii ze zdjęciami...");
    try {
      if (Capacitor.isNativePlatform()) {
        const where = await saveFullBackupToDocuments();
        setStatus(`Zapisano: ${where}`);
        return;
      }

      const url = URL.createObjectURL(
        new Blob([await exportLocalBackup(true)], { type: "application/json" })
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `motoquest-kopia-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setStatus("Kopia pobrana.");
    } catch (error) {
      console.error("Backup export error:", error);
      setStatus("Nie udało się zapisać kopii.");
    }
  };

  const importBackup = async (file?: File) => {
    if (!file) return;
    if (!window.confirm("Wczytać kopię? Obecny postęp zostanie zastąpiony danymi z pliku.")) {
      return;
    }
    try {
      setStatus("Wczytywanie kopii...");
      await importLocalBackup(await file.text());
      setStatus("Kopia wczytana. Uruchamiam ponownie...");
      window.setTimeout(() => window.location.reload(), 700);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Nie udało się wczytać kopii.");
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <section className="mq-cloud-panel">
      <div className="mq-cloud-panel-head">
        <div>
          <span className="mq-profile-eyebrow">Dane w telefonie</span>
          <h2>Kopia zapasowa</h2>
          <p>
            MotoQuest działa bez kont i serwerów. Zrób kopię przed zmianą
            telefonu albo odinstalowaniem aplikacji.
          </p>
        </div>

        <div className="mq-cloud-orb is-online">
          <span />
        </div>
      </div>

      <div className="mq-cloud-status-card is-online">
        <div>
          <strong>Tryb lokalny</strong>
          <p>{status || (lastAuto ? `Automatyczna kopia po wyprawie: ${lastAuto}. Pełna kopia ze zdjęciami - przycisk poniżej.` : "Codziennie i po każdej wyprawie aplikacja robi automatyczna kopię w Dokumenty/MotoQuest/auto. Pełna kopia ze zdjęciami - przycisk poniżej.")}</p>
        </div>
      </div>

      <div className="mq-settings-actions" style={{ marginTop: 12 }}>
        <button type="button" className="mq-setting-link" onClick={() => void exportBackup()}>
          Zapisz pełną kopię (ze zdjęciami)
        </button>
        <button
          type="button"
          className="mq-setting-link"
          onClick={() => inputRef.current?.click()}
        >
          Wczytaj kopię z pliku
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(event) => void importBackup(event.target.files?.[0])}
        />
      </div>
    </section>
  );
}
