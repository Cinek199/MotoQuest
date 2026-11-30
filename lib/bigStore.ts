// Duze dane (wyprawy z trasami, aktywna wyprawa, kafelki, zdjecia wypraw)
// trzymamy poza localStorage, ktory w WebView ma limit ok. 5-10 MB.
//
// Jak to dziala:
// - przy starcie aplikacji (zanim pokaze sie interfejs) wczytujemy pliki do pamieci,
// - localStorage.getItem/setItem/removeItem dla tych kluczy obsluguje pamiec,
//   wiec caly istniejacy kod dziala bez zmian (synchronicznie),
// - zapis na dysk odbywa sie w tle (z opoznieniem 1 s) i natychmiast, gdy
//   aplikacja schodzi w tlo; plik zapisujemy atomowo (tmp + zmiana nazwy).
// Telefon: pliki w katalogu aplikacji (Capacitor Filesystem). Przegladarka: IndexedDB.

import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";

export const BIG_KEYS = ["mq_trips", "mq_active_trip", "mq_tiles", "mq_trip_photos", "mq_friends"] as const;
const BIG_KEY_SET = new Set<string>(BIG_KEYS);
const DIR = "store";
const WRITE_DELAY_MS = 1000;

const memory = new Map<string, string>();
// Klucze, ktorych pliku nie dalo sie odczytac - nigdy ich nie nadpisujemy.
const blocked = new Set<string>();
const dirty = new Set<string>();
let writeTimer = 0;
let installed = false;
let readyPromise: Promise<void> | null = null;

/* ------------------------------------------------------------ backends */

type Backend = {
  read(key: string): Promise<string | null>;
  write(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
};

const nativeBackend: Backend = {
  async read(key) {
    try {
      const { data } = await Filesystem.readFile({
        path: `${DIR}/${key}.json`,
        directory: Directory.Data,
        encoding: Encoding.UTF8,
      });
      return typeof data === "string" ? data : null;
    } catch (error) {
      // Brak pliku = brak danych. Plik istnieje, ale nie da sie go odczytac = blad.
      const exists = await Filesystem.stat({ path: `${DIR}/${key}.json`, directory: Directory.Data })
        .then(() => true)
        .catch(() => false);
      if (exists) throw error;
      return null;
    }
  },
  async write(key, value) {
    const tmp = `${DIR}/${key}.tmp`;
    const target = `${DIR}/${key}.json`;
    await Filesystem.writeFile({
      path: tmp,
      data: value,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    await Filesystem.deleteFile({ path: target, directory: Directory.Data }).catch(() => undefined);
    await Filesystem.rename({
      from: tmp,
      to: target,
      directory: Directory.Data,
      toDirectory: Directory.Data,
    });
  },
  async remove(key) {
    await Filesystem.deleteFile({ path: `${DIR}/${key}.json`, directory: Directory.Data }).catch(() => undefined);
  },
};

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("motoquest-store", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("kv");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function idbRequest<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  return idb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const request = run(db.transaction("kv", mode).objectStore("kv"));
        request.onsuccess = () => resolve(request.result as T);
        request.onerror = () => reject(request.error);
      })
  );
}

const webBackend: Backend = {
  async read(key) {
    const value = await idbRequest<string | undefined>("readonly", (s) => s.get(key)).catch(() => undefined);
    return typeof value === "string" ? value : null;
  },
  async write(key, value) {
    await idbRequest("readwrite", (s) => s.put(value, key));
  },
  async remove(key) {
    await idbRequest("readwrite", (s) => s.delete(key)).catch(() => undefined);
  },
};

const backend = () => (Capacitor.isNativePlatform() ? nativeBackend : webBackend);

/* -------------------------------------------------------------- writes */

async function flushNow() {
  window.clearTimeout(writeTimer);
  writeTimer = 0;
  const keys = [...dirty];
  dirty.clear();
  for (const key of keys) {
    try {
      const value = memory.get(key);
      if (value === undefined) await backend().remove(key);
      else await backend().write(key, value);
    } catch (error) {
      dirty.add(key);
      console.error(`Nie udalo sie zapisac ${key}:`, error);
      window.dispatchEvent(new CustomEvent("mq-storage-error", { detail: key }));
    }
  }
}

function scheduleWrite(key: string) {
  if (blocked.has(key)) return;
  dirty.add(key);
  if (!writeTimer) {
    writeTimer = window.setTimeout(() => void flushNow(), WRITE_DELAY_MS);
  }
}

export function flushBigStore() {
  return flushNow();
}

/* ------------------------------------------------------------- install */

function installInterceptors() {
  if (installed) return;
  installed = true;

  const proto = Storage.prototype;
  const originalGet = proto.getItem;
  const originalSet = proto.setItem;
  const originalRemove = proto.removeItem;

  proto.getItem = function (key: string) {
    if (this === window.localStorage && BIG_KEY_SET.has(key)) {
      return memory.has(key) ? (memory.get(key) as string) : null;
    }
    return originalGet.call(this, key);
  };

  proto.setItem = function (key: string, value: string) {
    if (this === window.localStorage && BIG_KEY_SET.has(key)) {
      memory.set(key, String(value));
      scheduleWrite(key);
      return;
    }
    try {
      originalSet.call(this, key, value);
    } catch (error) {
      // Limit localStorage: nie gubimy tego po cichu.
      console.error(`localStorage pelny przy zapisie ${key}:`, error);
      window.dispatchEvent(new CustomEvent("mq-storage-error", { detail: key }));
      throw error;
    }
  };

  proto.removeItem = function (key: string) {
    if (this === window.localStorage && BIG_KEY_SET.has(key)) {
      memory.delete(key);
      scheduleWrite(key);
      return;
    }
    originalRemove.call(this, key);
  };

  // Zapis natychmiast, gdy aplikacja schodzi w tlo lub jest zamykana.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void flushNow();
  });
  window.addEventListener("pagehide", () => void flushNow());

  // Do migracji: dostep do "prawdziwego" localStorage.
  legacy.get = (key) => originalGet.call(window.localStorage, key);
  legacy.remove = (key) => originalRemove.call(window.localStorage, key);
}

const legacy: { get: (key: string) => string | null; remove: (key: string) => void } = {
  get: () => null,
  remove: () => undefined,
};

// Wywolywane raz przy starcie, zanim interfejs zacznie czytac dane.
export function initBigStore() {
  if (readyPromise) return readyPromise;
  readyPromise = (async () => {
    installInterceptors();
    for (const key of BIG_KEYS) {
      let value: string | null;
      try {
        value = await backend().read(key);
      } catch (error) {
        blocked.add(key);
        console.error(`Nie mozna odczytac ${key} - plik zostaje nietkniety:`, error);
        window.dispatchEvent(new CustomEvent("mq-storage-error", { detail: key }));
        continue;
      }
      const old = legacy.get(key);
      if (value === null && old !== null) {
        // Migracja z localStorage (wersje do 2.2). Stare dane kasujemy dopiero
        // po udanym zapisie pliku.
        value = old;
        try {
          await backend().write(key, old);
          legacy.remove(key);
        } catch (error) {
          console.error(`Migracja ${key} nieudana - dane zostaja w localStorage:`, error);
        }
      } else if (old !== null) {
        legacy.remove(key);
      }
      if (value !== null) memory.set(key, value);
    }
  })().catch((error) => {
    console.error("Blad wczytywania danych:", error);
  });
  return readyPromise;
}

// Do kopii zapasowej: duze klucze nie sa widoczne przy iteracji localStorage.
export function getBigStoreEntries() {
  return Object.fromEntries(memory.entries());
}
