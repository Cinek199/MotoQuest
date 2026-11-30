// Tryb offline: postep zyje tylko w telefonie (klucze mq_*), XP liczy usePlayerStats.
// Dawna synchronizacja z chmura (mergeProgress) jest w archive/unused-2.3/lib/playerService-2.2.ts.
// Funkcje zostaja dla zgodnosci wywolan - tylko informuja ekrany o zmianie postepu
// (wczesniej przy kazdym nowym kafelku parsowaly wszystkie dane, lacznie z trasami).

function notifyProgressChanged() {
  window.dispatchEvent(new Event("motoquest-progress-updated"));
}

export async function savePlayer(userId?: string) {
  void userId;
  notifyProgressChanged();
}

export async function loadPlayer(userId?: string) {
  void userId;
  notifyProgressChanged();
}
