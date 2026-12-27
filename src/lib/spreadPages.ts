import { shiftDateISO } from "./books";

/** Seuil à partir duquel un enregistrement d'un coup déclenche la question « sur combien de jours ? ». */
export const SPREAD_THRESHOLD = 120;

/**
 * Jusqu'à ce nombre de jours (hier et aujourd'hui), une répartition est assez fiable pour compter comme une
 * lecture normale : champion du jour et fil d'activité. Au-delà, les lignes sont marquées « estimées ».
 */
export const SPREAD_RELIABLE_DAYS = 2;

/** Liste des jours (YYYY-MM-DD) de `from` à `to` inclus. */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  if (from > to) return out;
  let d = from;
  let guard = 0;
  while (d <= to && guard++ < 800) {
    out.push(d);
    d = shiftDateISO(d, 1);
  }
  return out;
}

/**
 * Répartit `total` pages sur `n` jours avec de petites variations (rendu plus réaliste qu'une ligne plate).
 * Le total est toujours exact. Déterministe : mêmes entrées, mêmes sorties.
 */
export function spreadPages(total: number, n: number): number[] {
  if (n <= 1) return [total];
  const weights: number[] = [];
  let seed = (total * 31 + n * 17) % 9973;
  for (let i = 0; i < n; i++) {
    seed = (seed * 1103515245 + 12345) % 2147483647;
    weights.push(0.6 + (seed % 1000) / 1000 * 0.8); // entre 0,6 et 1,4
  }
  const sum = weights.reduce((a, b) => a + b, 0);
  const base = total >= n ? 1 : 0; // au moins une page par jour quand c'est possible
  const rest = total - base * n;
  const out = weights.map((w) => base + Math.floor((rest * w) / sum));
  let diff = total - out.reduce((a, b) => a + b, 0);
  for (let i = 0; diff > 0; i = (i + 1) % n, diff--) out[i]++;
  return out;
}

/**
 * Journaux d'un livre ajouté directement « terminé » : si on connaît le début et la fin, les pages sont étalées
 * sur ces jours ; si on ne connaît que la fin d'un gros livre, on ne sait pas quand il a été lu, donc la ligne
 * est marquée « estimée ». Les lignes estimées comptent dans les stats mais pas dans le champion du jour.
 */
export function completedBookLogs(opts: { bookId: number; userId: string; startDate?: string | null; endDate: string; pages: number }) {
  const { bookId, userId, startDate, endDate, pages } = opts;
  const mk = (date: string, pages_read: number, end_page: number, estimated: boolean) => ({
    book_id: bookId, date, pages_read, end_page, user_id: userId, estimated,
  });
  if (startDate && startDate < endDate && pages > 1) {
    const days = daysBetween(startDate, endDate);
    const parts = spreadPages(pages, days.length);
    let cum = 0;
    return days
      .map((d, i) => { cum += parts[i]; return mk(d, parts[i], i === days.length - 1 ? pages : cum, true); })
      .filter((r) => r.pages_read > 0);
  }
  return [mk(endDate, pages, pages, !startDate && pages >= SPREAD_THRESHOLD)];
}
