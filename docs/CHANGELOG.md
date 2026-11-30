# 2.6 - Przeglad wygladu - 2026-11-30

- Mapa: "Start jazdy" nad dolnym menu (pion), "Szukam GPS..." do zlapania pozycji; wskaznik GPS liczony z pozycji (wczesniej porownanie z "Ladowanie..." dawalo zielony GPS przed fixem i szary na wsi bez miejscowosci).
- Dolne menu: 3 zakladki rowno na cala szerokosc; w poziomie 3 + przycisk chowania.
- Profil: usuniete powtorzenia (drugi pasek XP, skrot Ranking, drugi przycisk osiagniec) i nieosiagalne odznaki misji miejskich.
- Ranking: zwarty naglowek, wiersze w jednej linii z wynikiem po prawej, przyciski karty obok siebie, km2 -> km².
- Ustawienia: mniejszy naglowek; przelaczniki naprawde dzialaja (Powiadomienia o osiagnieciach, Ruchoma mgla = dryf, Nie wygaszaj podczas jazdy).
- Osiagniecia i Powiadomienia: przycisk powrotu.
- Polskie znaki w tekstach interfejsu (ok. 110 tekstow).
- Naprawiono porownywanie nazw wojewodztw z "l": Lodzkie nie zaliczalo sie na Mapie Polski ani w licznikach kafelkow (NFD nie rozklada "l").
- versionCode 12, versionName 2.6.

# 2.5 - Znajomi (karty postepu), odkrywanie zawsze wlaczone - 2026-11-30

- Karty postepu (`lib/progressCard.ts`): plik z nickiem, statystykami i kafelkami (gzip), wysylany przez systemowe "Udostepnij" (@capacitor/share). Wczytanie karty znajomego z pliku. Znajomi w `mq_friends` (bigStore, kopia zapasowa).
- Zakladka Ranking: ranking Ty + znajomi (`components/FriendsPanel.tsx`) i rekordy osobiste; widocznosc znajomego na mapie, usuwanie.
- Mapa: tereny znajomych w ich kolorach nad mgla oraz widok calej Polski - po oddaleniu (zoom < 12) Twoje odkrycia jako pomaranczowe plamy (`lib/mapOverlays.ts`).
- Odkrywanie dziala od uruchomienia aplikacji, takze zminimalizowanej i przy zablokowanym ekranie (usluga w tle z powiadomieniem). Calkowite zamkniecie (Wstecz / z listy ostatnich) zatrzymuje usluge (`MainActivity.onDestroy`, `onTaskRemoved`). Wyprawa ("Start jazdy" na mapie) jest opcjonalna - zapisuje trase do rekordow.
- Ukryte zakladki Zadania, Garaz, Wyprawy (kod zostaje); menu: Mapa, Profil, Ranking.
- Automatyczna kopia zapasowa takze raz na dobe.
- Poziomo na telefonie: przyciski mapy w dwoch kolumnach (zoom nie jest juz uciety).
- versionCode 11, versionName 2.5.

# 2.4 - Porzadki i wdrazanie jednym poleceniem - 2026-11-30

- `npm run android:deploy` (`scripts/deploy-phone.ps1`): build + instalacja na OnePlus 8 przez ADB (USB/Wi-Fi) z zachowaniem danych; uruchamia aplikacje tylko, gdy ekran jest wlaczony i nie ma na nim innej aplikacji (np. BMW OS). Opcje: `-SkipBuild`, `-NoLaunch`, `-Serial`.
- 9 nieuzywanych plikow przeniesionych do `archive/unused-2.3/` (m.in. `achievements_v11.ts`, `towns.ts`, `location.ts`, `VoivodeshipPanel.tsx`).
- `lib/playerService.ts`: `savePlayer`/`loadPlayer` tylko sygnalizuja zmiane postepu (wczesniej parsowaly wszystkie dane przy kazdym nowym kafelku); dawna wersja z `mergeProgress` w archiwum.
- `lib/progressCore.ts`: wspolna logika licznika kafelkow wojewodztw (mapa + nagrywanie poza mapa).
- versionCode 10, versionName 2.4.

# 2.3 - Stabilnosc danych, mapa offline, dziennik - 2026-11-30

- Duze dane (`mq_trips`, `mq_active_trip`, `mq_tiles`, `mq_trip_photos`) poza localStorage (limit 5-10 MB): `lib/bigStore.ts` - pliki aplikacji (telefon) / IndexedDB (przegladarka), wczytywane do pamieci przed startem UI, zapis w tle co 1 s i natychmiast przy zejsciu w tlo, atomowo (tmp + rename). Migracja z localStorage przy pierwszym starcie; stare dane kasowane dopiero po udanym zapisie; nieczytelny plik nigdy nie jest nadpisywany. Komunikat w aplikacji przy bledzie zapisu.
- Trasa upraszczana po zakonczeniu wyprawy (Douglas-Peucker 6 m, zachowany punkt Vmax, wspolrzedne ~1 m).
- Podczas wyprawy ekran 60 Hz (preferredRefreshRate) razem z "nie wygaszaj".
- Na postoju (< ~5 km/h) mapa nie obraca sie za kompasem - obraca sie tylko strzalka.
- Szybszy start: usuniete sztuczne opoznienia splash (1,3 s).
- Ustawienia -> Mapa offline: pobieranie mapy 5/10/20/40 km wokol pozycji (zoom 6-15, ikony, czcionki); cache do 60 000 wpisow.
- Dziennik bledow: Dokumenty/MotoQuest/dziennik.txt (rotacja 512 KB), nic nie jest wysylane.
- Pomiar OnePlus 8, Mapa, telefon na biurku: ok. 12% + 6% CPU.
- versionCode 9, versionName 2.3.

# 2.2 - Wydajnosc i bateria - 2026-11-30

Pomiar OnePlus 8, ekran Mapa, GPS wlaczony, bez ruchu: CPU aplikacji + WebView
z ok. 105% + 73% (2.1) do ok. 12-16% + 7-8% (2.2).

- Kamera mapy i znacznik nie animuja sie na postoju (ruch < 4 m / obrot < 4 st.) - wczesniej kazdy odczyt GPS wymuszal ~1 s renderowania mapy w 90 kl./s.
- Kompas obraca strzalke max 10 razy/s i przy zmianie min. 2 st.
- Mgla: dane poza stanem Reacta (przesuwanie mapy nie przerysowuje calego ekranu), plotno rysowane na zadanie, dryf 4 kl./s (2 na slabszych), bez dryfu podczas wyprawy, granica bez shadowBlur.
- MapLibre: pixelRatio max 2 (1,5 na slabszych), bez odswiezania wygaslych kafelkow, cache 120 kafelkow.
- Aktywna wyprawa parsowana tylko po zmianie (cache w `lib/trips.ts`, `hasActiveTrip()`); punkt trasy max co 2 s.
- Panele odswiezane zdarzeniami (`lib/useStorageRefresh.ts`) zamiast timerow 1-2 s; Wyprawy nie zapisuja calej listy co 2 s; statystyki bez parsowania wszystkiego co 5 s.
- Usluga GPS w tle: tylko dostawca GPS (siec tylko awaryjnie), 10 m; bez zbednych wywolan start/stop co kilka sekund.
- HUD: rozmycie tla 12 px zamiast 24 px.
- versionCode 8, versionName 2.2.

# 2.1 - Offline: trasa, kopie, mapa i porzadki - 2026-11-30

- Wyprawa nagrywa sie takze poza ekranem Mapa (`lib/useTripRecorder.ts`): GPS, dystans, kafelki, miejscowosci, punkty z uslugi Android.
- Miejscowosci i wojewodztwa liczone offline (`lib/offlineGeo.ts`, `public/geo/towns.txt` z GeoNames CC-BY 4.0, `public/geo/voivodeships.json` z ppatrzyk/polska-geojson). Brak zapytan do Nominatim.
- Trwaly cache podkladu mapy (`lib/mapTileCache.ts`, protokol `mqcache://` + Cache Storage, limit 25 000 wpisow).
- Automatyczna kopia danych po kazdej wyprawie (Dokumenty/MotoQuest/auto, 5 ostatnich); reczna pelna kopia zawiera zdjecia.
- Ekran nie gasnie tylko podczas aktywnej wyprawy (natywne `setKeepScreenOn` + Wake Lock).
- Podpis release wlasnym kluczem spoza repo (`scripts/create-release-key.ps1`, `%USERPROFILE%/MotoQuest-klucz`); `scripts/build-android.ps1` buduje release, gdy klucz istnieje.
- Nieuzywany kod online (auth, ranking, chmura, Supabase, PWA, stare APK) przeniesiony do `archive/online-1.4/`; usunieto pakiety @supabase/* i next-pwa.
- versionCode 7, versionName 2.1.

# 2.0 - Offline Android (bez serwerow i kont) - 2026-11-30

- APK zawiera cala aplikacje (statyczny eksport Next.js w `out/`), nie laduje juz motoquest.vercel.app.
- Supabase zastapiony lokalnym backendem `lib/localBackend.ts` o tym samym API (auth/from/rpc/storage/functions); `lib/supabase.ts` eksportuje ten backend.
- Postep, profil, garaz, wyprawy, misje i odznaki sa zapisywane tylko w telefonie (klucze `mq_*` bez zmian, tabele lokalne `mq_local_db:*`).
- Zdjecia (avatar, motocykle, wyprawy, misje) sa zmniejszane i zapisywane w plikach aplikacji (@capacitor/filesystem).
- Misje miejskie: 80 miast i pule misji generowane lokalnie (`lib/localSeedCities.ts`), weryfikacja GPS w telefonie zamiast Edge Function.
- Ranking zastapiony panelem Rekordy osobiste (`components/PersonalRecordsPanel.tsx`).
- Panel chmury zastapiony Kopia zapasowa - eksport/import JSON do Dokumenty/MotoQuest (`components/BackupPanel.tsx`).
- Usunieto z UI logowanie/rejestracje/wylogowanie (pliki auth zostaja w repo, nieuzywane).
- Wylaczono PWA/Service Worker.
- Android GPS: usluga w tle startuje tylko przy aktywnej wyprawie, zatrzymuje sie po jej zakonczeniu (z mapy i z panelu wypraw), START_NOT_STICKY + stopSelf w onTaskRemoved, natywna prosba o uprawnienia lokalizacji.
- versionCode 6, versionName 2.0.

# 1.4 - Android map performance fix - 2026-06-23

- Zoptymalizowano ekran mapy pod slabsze telefony Android, w tym Huawei P20 Lite.
- Usunieto niewidoczne warstwy MapLibre tworzone dla kazdego odkrytego kafelka.
- Ograniczono przeliczanie Fog of Discovery do widocznego obszaru mapy i zmniejszono koszt canvas fog na low-end Android.

# 1.4 - TASK-013 Android background GPS prep - 2026-06-23

- Przygotowano plan fizycznego testu Android background GPS dla APK/Capacitor.
- Udokumentowano ograniczenie iPhone PWA background tracking: po zablokowaniu ekranu iOS moze wstrzymac aplikacje.
- Dodano zalecenie UX, aby na iPhone PWA odkrywac z aktywnym ekranem.
# 1.4 - TASK-012 iPhone GPS/map pretest - 2026-06-23

- Fizyczny test iPhone PWA potwierdzil stabilna mape, gesty, centrowanie, marker i HUD.
- Spowolniono dryf Fog of Discovery po tescie jazdy.
- Udokumentowano ograniczenie iOS PWA: aplikacja nie odkrywa przejazdu przy zablokowanym ekranie, bo system wstrzymuje web/PWA w tle.

# 1.4 - Smoke test iPhone PWA - 2026-06-23

- Mobile UI Fix Pack smoke test na iPhone zakonczony pozytywnie. Przygotowano kolejny etap testow mapy, mgly i GPS.
# Changelog MotoQuest

# 1.4 - UI Premium Achievements & Ranking - 2026-06-20

- Przebudowano wizualnie osiagniecia, specjalne odznaki, mape Polski i ranking graczy.
- Dodano bardziej czytelne karty progresu, prestizowe badge cards, premium leaderboard oraz odswiezony panel wojewodztw z herbami.
- Zachowano dotychczasowa logike XP, filtrow osiagniec, rankingu RPC i postepu wojewodztw.

# 1.4 - UI Premium Garage - 2026-06-20

- Przebudowano wizualnie garaz motocykli i panel aktywnego motocykla w stylu premium.
- Dodano wyrazniejsze karty maszyn, nowy pusty stan oraz bardziej czytelny formularz dodawania motocykla ze zdjeciem.
- Zachowano dotychczasowa logike dodawania, wyboru aktywnego motocykla, uploadu zdjec i synchronizacji.

# 1.4 - UI Premium Profile - 2026-06-20

- Przebudowano wizualnie profil gracza, pasek XP, odznaki specjalne, status chmury i ustawienia.
- Profil pokazuje teraz premium dashboard z aktywnym motocyklem, ostatnia aktywnoscia i skrotami do kluczowych zakladek.
- Zachowano dotychczasowa logike synchronizacji, avatara, nicku, danych XP i ustawien konta.

## 1.4 - UI Premium Auth - 2026-06-20

- Przebudowano wizualnie logowanie, rejestracje i reset hasla.
- Dodano glassmorphism, mocniejszy branding MQ i motocyklowy klimat adventure.
- Poprawiono safe area, zachowanie z klawiatura mobilna oraz stany loading, disabled i error.
- Poprawiono przewijanie rejestracji i widocznosc przycisku Apple na niskich ekranach.
- Zachowano dotychczasowa logike Supabase Auth, OAuth, resetu hasla i sesji.

## 1.4 - 2026-06-20

- Ranking prawdziwych graczy wedlug odkrytego obszaru.
- Osobna zakladka Wyprawy i dzialajace filtry.
- 80 miast, po 5 na wojewodztwo, oraz nowe misje i ikony.
- Zwijane panele osiagniec i mapa Polski z herbami.
- Funkcjonalny panel warstw mapy.
- Plynniejszy znacznik GPS, obrot mapy i adaptacyjna mgla.

## 1.3 - 2026-06-20

- Zapamietanie konta, ustawienia w profilu i zmiana nicku.
- Synchronizacja garazu i aktywnego motocykla.
- Dzialajace filtry osiagniec i ostatnia miejscowosc.

## 1.2 - 2026-06-19

- Nowe logowanie, rejestracja, profil i reset hasla.
- Weryfikacja misji przez GPS bez OpenAI.

## 1.1 - 2026-06-18

- Android background GPS, Picture in Picture i misje miejskie V5.

## 1.0 - 2026-06-18

- Pierwsze instalowalne APK MotoQuest.

## 1.4 - Mobile UI Fix Pack
- Naprawiono safe area i status bar na iPhone.
- Poprawiono spacing nad headerem i pod dolna nawigacja.
- Zmniejszono typografie i wysokosci kart na mobile.
- Poprawiono odznaki specjalne, ikony i karty osiagniec.
- Poprawiono badge wypraw oraz responsywnosc kart.
- Dopracowano MapHud bez zmiany MapView, GPS i Fog of Discovery.
