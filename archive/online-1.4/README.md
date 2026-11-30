# Archiwum: MotoQuest 1.4 online (Supabase / Vercel / PWA)

Kod nieuzywany od wersji 2.0 offline (2026-11-30). Zachowany, nie usuniety,
na wypadek powrotu do kont i synchronizacji:

- `app/(auth)` + `components/Auth*` - logowanie, rejestracja, reset hasla
- `components/LeaderboardPanel.tsx` - ranking graczy (RPC Supabase)
- `components/CloudStatusPanel.tsx` - status chmury
- `lib/playerCloud.ts`, `lib/loadPlayer.ts`, `services/` - stara synchronizacja
- `supabase/`, `supabase_migration_*.sql` - Edge Function i migracje SQL
- `public/` - stare APK do pobrania i Service Worker PWA

Folder jest wylaczony z kompilacji (tsconfig `exclude`).
