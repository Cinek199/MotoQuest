// MotoQuest offline: zamiast klienta Supabase uzywamy lokalnego backendu
// o tym samym API. Wszystkie dane zostaja w telefonie, bez kont i serwerow.
// Typ `any` zachowuje zgodnosc z istniejacymi komponentami.
import { localBackend } from "./localBackend";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const supabase: any = localBackend;
