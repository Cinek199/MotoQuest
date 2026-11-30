"use client";

import { useEffect, useRef } from "react";

const EVENTS = ["motoquest-progress-updated", "storage", "mq-voivodeships-updated", "mq-notifications-updated"];

// Odswiezanie danych z localStorage bez ciaglego odpytywania:
// - natychmiast po zdarzeniach zmiany postepu (kilka naraz = jedno odswiezenie),
// - po powrocie aplikacji na pierwszy plan,
// - awaryjnie co `fallbackMs`, ale tylko gdy ekran jest widoczny.
// Zwraca funkcje sprzatajaca (do uzycia w useEffect).
export function subscribeStorageRefresh(callback: () => void, fallbackMs = 5000) {
  let scheduled = 0;
  const run = () => {
    if (scheduled) return;
    scheduled = window.setTimeout(() => {
      scheduled = 0;
      callback();
    }, 50);
  };
  const onVisible = () => {
    if (document.visibilityState === "visible") run();
  };

  EVENTS.forEach((name) => window.addEventListener(name, run));
  document.addEventListener("visibilitychange", onVisible);
  const interval = window.setInterval(() => {
    if (document.visibilityState === "visible") run();
  }, fallbackMs);

  return () => {
    window.clearTimeout(scheduled);
    window.clearInterval(interval);
    EVENTS.forEach((name) => window.removeEventListener(name, run));
    document.removeEventListener("visibilitychange", onVisible);
  };
}

export function useStorageRefresh(callback: () => void, fallbackMs = 5000) {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    callbackRef.current();
    return subscribeStorageRefresh(() => callbackRef.current(), fallbackMs);
  }, [fallbackMs]);
}
