// Lokalny dziennik bledow: Dokumenty/MotoQuest/dziennik.txt
// Zapisuje bledy JS (console.error, wyjatki, odrzucone obietnice), zeby po
// dziwnym zachowaniu w trasie dalo sie sprawdzic, co sie stalo - bez komputera.
// Nic nie jest nigdzie wysylane.

import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";

const LOG_PATH = "MotoQuest/dziennik.txt";
const OLD_LOG_PATH = "MotoQuest/dziennik-poprzedni.txt";
const MAX_LOG_BYTES = 512 * 1024;
const FLUSH_MS = 5000;

let installed = false;
let buffer: string[] = [];
let timer = 0;
let writing = false;

function describe(value: unknown): string {
  if (value instanceof Error) return `${value.name}: ${value.message}${value.stack ? `\n  ${value.stack.split("\n").slice(1, 4).join("\n  ")}` : ""}`;
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function add(kind: string, parts: unknown[]) {
  const line = `${new Date().toISOString()} [${kind}] ${parts.map(describe).join(" ")}`.slice(0, 2000);
  buffer.push(line);
  if (buffer.length > 200) buffer = buffer.slice(-200);
  if (!timer) timer = window.setTimeout(() => void flush(), FLUSH_MS);
}

async function flush() {
  window.clearTimeout(timer);
  timer = 0;
  if (writing || buffer.length === 0) return;
  writing = true;
  const text = `${buffer.join("\n")}\n`;
  buffer = [];
  try {
    const size = await Filesystem.stat({ path: LOG_PATH, directory: Directory.Documents })
      .then((info) => info.size)
      .catch(() => -1);
    if (size > MAX_LOG_BYTES) {
      await Filesystem.deleteFile({ path: OLD_LOG_PATH, directory: Directory.Documents }).catch(() => undefined);
      await Filesystem.rename({
        from: LOG_PATH,
        to: OLD_LOG_PATH,
        directory: Directory.Documents,
        toDirectory: Directory.Documents,
      }).catch(() => undefined);
    }
    if (size < 0 || size > MAX_LOG_BYTES) {
      await Filesystem.writeFile({
        path: LOG_PATH,
        data: `MotoQuest - dziennik bledow\n${text}`,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
        recursive: true,
      });
    } else {
      await Filesystem.appendFile({
        path: LOG_PATH,
        data: text,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
      });
    }
  } catch {
    // Dziennik nie moze psuc aplikacji - po prostu pomijamy.
  } finally {
    writing = false;
  }
}

export function installErrorLog(appVersion: string) {
  if (installed || typeof window === "undefined" || !Capacitor.isNativePlatform()) return;
  installed = true;

  const originalError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    add("blad", args);
    originalError(...args);
  };
  window.addEventListener("error", (event) => {
    add("wyjatek", [event.error ?? event.message, `${event.filename}:${event.lineno}`]);
  });
  window.addEventListener("unhandledrejection", (event) => {
    add("obietnica", [event.reason]);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void flush();
  });

  add("start", [`MotoQuest ${appVersion}`, navigator.userAgent]);
}
