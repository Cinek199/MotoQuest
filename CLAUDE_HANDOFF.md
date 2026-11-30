# MotoQuest - przekazanie projektu do Claude

Data przekazania: 2026-11-30.
Folder roboczy: F:\COSMO_AI_OFFICE\projects\motoquest
Repozytorium: https://github.com/Cinek199/MotoQuest
Strona/PWA: https://motoquest.vercel.app

## Najpierw przeczytaj

AGENTS.md oraz docs/AI_CONTEXT.md, docs/ARCHITECTURE.md,
docs/CHANGELOG.md, docs/NEXT_TASKS.md i docs/TODO.md, jesli istnieja.
Dokumenty w repo sa zrodlem prawdy; ten plik uzupelnia kontekst rozmowy.
Nie przebudowuj projektu od zera. Oszczedzaj limit i czytaj potrzebne pliki.

## Pochodzenie tej kopii - wazne

To klon repozytorium GitHub, HEAD przy przekazaniu:
8641e9a1d45858cc1ea5b5b25cd666c47edde611 (Optimize Android map performance).
Dawny folder C:\Users\marci\Desktop\motoquest-app nie istnieje w obecnym srodowisku.
Nie mozna potwierdzic odzyskania wszystkich jego lokalnych, niezatwierdzonych zmian.
Stara kopia w katalogu work poprzedniego workspace jest z czerwca i NIE jest
aktualnym projektem. Nie nadpisuj nia tego repozytorium.

## Co budujemy

MotoQuest 1.4: motocyklowa aplikacja eksploracyjna. Next.js App Router,
React, TypeScript, MapLibre GL JS, Canvas Fog of Discovery, Supabase
Auth/Storage/postep, PWA oraz Capacitor Android z natywnym trackingiem GPS.
Funkcje: odkrywanie kafelkow, mgla, wyprawy, miasta/misje, XP/poziomy,
osiagniecia, ranking zarejestrowanych graczy, profil i garaz motocykli.
Styl: ciemny premium adventure, MQ, pomaranczowy #ff6b00.
Weryfikacja zdjec ma byc przez GPS, bez platnego OpenAI.

## Stan i najblizszy problem

UI Premium Auth/Profile/Garage/Achievements wykonano. iPhone PWA smoke test PASS.
Testy mapy/GPS iPhone czesciowe: orientacja, gesty, zoom, centrowanie,
marker i HUD PASS. iOS PWA nie gwarantuje GPS przy zablokowanym ekranie.
Android Huawei P20 Lite: po optymalizacji mapa dziala znacznie lepiej.
Ostatni zgloszony problem: GPS nie dziala, a usluga pracy w tle startuje
automatycznie i nie daje sie wylaczyc, nawet po zamknieciu aplikacji.

Po commicie HEAD byly lokalnie przygotowane poprawki tego problemu:
- start uslugi tylko przy aktywnej wyprawie i zatrzymanie bez aktywnej wyprawy;
- zatrzymanie uslugi po zakonczeniu wyprawy z panelu mapy;
- START_NOT_STICKY i stopSelf w onTaskRemoved;
- prosba o natywne uprawnienia lokalizacji przez Capacitor.
Wtedy build web i Android przechodzily, lecz brak potwierdzenia na telefonie.
Zmiany nie zostaly wypchniete do GitHub. Nie uznawaj ich za obecne lub przetestowane.

W docs/handoff-recovery dolaczono zachowane skrypty opisujace te poprawki.
To MATERIAL DO PRZEGLADU, nie gotowa migracja. Maja na sztywno wpisana
nieistniejaca sciezke pulpitu. Nie uruchamiaj ich bez analizy i adaptacji.
Nie stosuj ponownie skryptu optymalizacji mapy, jesli jest juz w HEAD.

Sprawdz szczegolnie:
1. GPS na pierwszym planie (navigator.geolocation) kontra natywne punkty,
   uprawnienia i zachowanie WebView na Huawei.
2. Cykl zycia trackingu poza zamontowanym MapView i zatrzymanie wyprawy
   z kazdego miejsca, rowniez TripsPanel.
3. Background tracking tylko podczas swiadomie aktywnej wyprawy,
   brak samoczynnego restartu, prawidlowe zamkniecie powiadomienia.
4. Fizyczny test: ruch i blokada ekranu 3-5 min, powrot, punkty,
   kafelki, dystans, zapis wyprawy, bateria i brak crasha.

## Granice zmian

Nie zmieniaj bez potrzeby Supabase, schematu/RLS, kluczy mq_*, naliczania XP,
mergeProgress, auth i synchronizacji. GPS/MapView/Fog sa wysokiego ryzyka:
minimalne zmiany, osobne testy. Nie usuwaj funkcji ani danych.
TASK-006 pozostaje BLOCKED do pelnego testu mapy/GPS lub decyzji uzytkownika.
TASK-007 pozostaje BLOCKED do testu misji miejskich GPS/zdjec.
TASK-013 to fizyczny test Android background GPS. Potwierdz statusy w dokumentach.

## Uruchomienie i wydanie

Przejrzyj package.json. Standardowo: npm ci, npm run build, npm run dev.
Do Androida potrzebne sa lokalne JDK i Android SDK; nie sa czescia przekazania.
Nie przenosz local.properties z obcego komputera bez poprawienia sciezek.
Nie pobrano sekretow ani .env z dawnego pulpitu. Uzyskaj konfiguracje bezpiecznie,
nie wypisuj tokenow w logach, nie commituj kluczy ani plikow podpisu APK.

Android: sprawdz capacitor.config.ts i skrypty android:build/android:sync.
Dotychczas APK ladowalo https://motoquest.vercel.app, wiec zmiany web wymagaja
osobnego wdrozenia PWA, a natywne nowego APK i instalacji.
Publiczny APK: public/downloads/motoquest-android-latest.apk, metadata obok.
Przed wydaniem sprawdz versionCode/versionName i zgodnosc APK z kodem;
APK z klona moze nie zawierac ostatnich lokalnych poprawek.

## Pierwsze zadanie dla Claude

Zweryfikuj git status, dokumentacje i dostepnosc konfiguracji. Przeanalizuj
problem GPS/uslugi Android oraz skrypty odzyskiwania. Zaproponuj minimalna
poprawke, wykonaj ja po akceptacji zgodnie z zasadami projektu, uruchom build
web i Android, przygotuj aktualny APK i instrukcje fizycznego testu Huawei.
Nie deklaruj testu na telefonie ani wdrozenia, jesli go nie wykonales.
