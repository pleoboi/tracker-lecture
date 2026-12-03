/**
 * Rapprochement de livres entre membres (import Goodreads) : les titres Goodreads sont souvent
 * en anglais, avec la série entre parenthèses (« The Final Empire (Mistborn, #1) »), alors que la
 * fiche déjà en base peut porter le titre français. On compare donc des « titres de base ».
 */

const strip = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Titre réduit à l'essentiel : sans série (parenthèses), sans sous-titre ni numéro de tome. */
export function coreTitle(title: string): string {
  const t = (title || "")
    .replace(/\(.*?\)/g, " ")
    .replace(/\[.*?\]/g, " ")
    .split(/\s*[:–—]\s+|\s+-\s+/)[0]
    // « Tome 2 » devient « 2 » : on garde le numéro pour ne pas confondre deux tomes d'une série
    .replace(/\b(?:tome|vol\.?|volume|book|livre|t)\s*(\d+)\b/gi, " $1 ")
    .replace(/,\s*#?(\d+)\s*$/g, " $1");
  return strip(t);
}

const STOP = new Set(["the", "les", "des", "une", "and", "von", "van", "der", "del", "de", "la", "le", "du", "un", "of", "a", "an", "l", "d"]);

/** Mots significatifs d'un nom d'auteur. */
export function authorWords(author: string | null | undefined): string[] {
  return strip(author || "").split(" ").filter((w) => w.length > 2 && !STOP.has(w));
}

/** Vrai si les deux auteurs partagent un nom (ou si l'un des deux est inconnu). */
export function sameAuthor(a: string | null | undefined, b: string | null | undefined): boolean {
  const wa = authorWords(a), wb = authorWords(b);
  if (!wa.length || !wb.length) return true;
  return wa.some((w) => wb.some((x) => x === w || x.includes(w) || w.includes(x)));
}

/** Similarité 0–1 (Dice) entre deux titres de base. */
export function titleSimilarity(a: string, b: string): number {
  const ca = coreTitle(a), cb = coreTitle(b);
  if (!ca || !cb) return 0;
  if (ca === cb) return 1;
  const wa = ca.split(" ").filter((w) => w.length > 1);
  const wb = new Set(cb.split(" ").filter((w) => w.length > 1));
  if (!wa.length || !wb.size) return 0;
  const common = wa.filter((w) => wb.has(w)).length;
  return (2 * common) / (wa.length + wb.size);
}

export type PoolBook = {
  title: string;
  author: string | null;
  isbn13?: string | null;
  openlibrary_work_id?: string | null;
  cover_url: string | null;
  summary: string | null;
  genre: string | null;
  published_year: number | null;
  pages: number | null;
};

/** Nombre de champs utiles renseignés : sert à préférer la fiche la plus complète. */
export function completeness(b: Pick<PoolBook, "cover_url" | "summary" | "genre" | "published_year" | "pages">): number {
  return (b.cover_url ? 2 : 0) + (b.summary ? 2 : 0) + (b.genre ? 2 : 0) + (b.published_year ? 1 : 0) + (b.pages ? 1 : 0);
}

export type CommunityIndex = {
  find: (row: { title: string; author: string | null; isbn13: string | null; workId: string | null }) => { book: PoolBook; by: "isbn" | "oeuvre" | "titre" } | null;
};

/** Index des fiches des autres membres : ISBN, œuvre Open Library, puis titre de base + auteur. */
export function buildCommunityIndex(pool: PoolBook[]): CommunityIndex {
  const better = (cur: PoolBook | undefined, next: PoolBook) => (!cur || completeness(next) > completeness(cur) ? next : cur);
  const byIsbn = new Map<string, PoolBook>();
  const byWork = new Map<string, PoolBook>();
  const byCore = new Map<string, PoolBook[]>();
  for (const b of pool) {
    if (b.isbn13) byIsbn.set(b.isbn13, better(byIsbn.get(b.isbn13), b));
    if (b.openlibrary_work_id) byWork.set(b.openlibrary_work_id, better(byWork.get(b.openlibrary_work_id), b));
    const c = coreTitle(b.title);
    if (c) (byCore.get(c) ?? byCore.set(c, []).get(c)!).push(b);
  }
  return {
    find(row) {
      if (row.isbn13) { const h = byIsbn.get(row.isbn13); if (h) return { book: h, by: "isbn" }; }
      if (row.workId) { const h = byWork.get(row.workId); if (h) return { book: h, by: "oeuvre" }; }
      const c = coreTitle(row.title);
      if (!c) return null;
      // Titre de base identique, puis quasi identique (≥ 0,85) : toujours avec un auteur compatible
      let best: PoolBook | undefined;
      for (const b of byCore.get(c) ?? []) if (sameAuthor(row.author, b.author)) best = better(best, b);
      if (best) return { book: best, by: "titre" };
      for (const [k, list] of byCore) {
        if (Math.abs(k.length - c.length) > 8) continue;
        if (titleSimilarity(c, k) < 0.85) continue;
        for (const b of list) if (sameAuthor(row.author, b.author)) best = better(best, b);
      }
      return best ? { book: best, by: "titre" } : null;
    },
  };
}
