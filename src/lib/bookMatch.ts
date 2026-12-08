/**
 * Rapprochement de livres entre membres (import Goodreads) : les titres Goodreads sont souvent
 * en anglais, avec la série entre parenthèses (« The Final Empire (Mistborn, #1) »), alors que la
 * fiche déjà en base peut porter le titre français. On compare donc des « titres de base ».
 */

const strip = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

const VOL_RE = /\b(?:tome|t|vol|volume|partie|part|livre|book|acte|pt|episode|chapitre)\.?\s*0*(\d+)\b/i;
const EDITION_RE = /\b(?:nouvelle [ée]dition|[ée]dition (?:collector|int[ée]grale|illustr[ée]e|sp[ée]ciale|poche)|french edition|prix [a-zé]+ \d{4}|goncourt \d{4})/gi;

/**
 * Identité d'un livre : le titre sans la casse, les accents, les apostrophes, la ponctuation, la série
 * entre parenthèses et les mentions d'édition (« nouvelle édition », « Prix Goncourt 2023 »…), plus le
 * numéro de tome quand il y en a un. « Les Misérables » et « Les Misérables, tome 1 » sont donc deux livres,
 * « Tome 1 » et « Acte 1 » un seul. Deux tomes aux sous-titres différents restent deux livres.
 */
export function bookIdentity(title: string): { base: string; vol: number | null } {
  const raw = (title || "").replace(/[’‘`´]/g, "'");
  const parens = [...raw.matchAll(/[(\[]([^)\]]*)[)\]]/g)].map((m) => m[1]);
  let main = raw.replace(/[(\[][^)\]]*[)\]]/g, " ").replace(EDITION_RE, " ");
  let vol: number | null = null;
  const m = main.match(VOL_RE);
  if (m && m.index !== undefined) {
    vol = parseInt(m[1], 10);
    // le texte après le numéro de tome (« : Le risque ») est un sous-titre du tome : on le garde, sans le marqueur
    main = main.slice(0, m.index) + " " + main.slice(m.index + m[0].length);
  }
  const base = strip(main);
  if (vol === null) {
    // « Another Story of Bad Boys (Another Story of Bad Boys, #2) » : le numéro de la série compte seulement
    // quand le titre est le nom de la série lui-même
    for (const p of parens) {
      const num = p.match(/(?:#|tome\s*|vol\.?\s*|book\s*)(\d+)/i);
      const series = strip(p.replace(/,?\s*(?:#|tome|vol\.?|book)\s*\d+.*$/i, ""));
      if (num && series && series === base && parseInt(num[1], 10) > 1) { vol = parseInt(num[1], 10); break; }
    }
  }
  return { base, vol };
}

/** Clé d'identité (titre de base + tome) : deux fiches de même clé et d'auteur compatible sont le même livre. */
export function coreTitle(title: string): string {
  const { base, vol } = bookIdentity(title);
  return vol ? `${base} ${vol}` : base;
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
  series?: string | null;
  series_number?: number | null;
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

/** Nettoie un titre saisi : apostrophes courbes du clavier mobile → droites, espaces multiples. */
export function tidyTitle(title: string): string {
  return (title || "").replace(/[’‘`´]/g, "'").replace(/\s{2,}/g, " ").trim();
}

/**
 * Parmi les façons d'écrire un même livre, celle qu'on garde : la plus répandue, puis sans parenthèses
 * (« Divergent » plutôt que « Divergent (Divergent, #1) »), puis la mieux écrite (majuscules).
 */
export function pickCanonicalTitle(titles: string[]): string {
  const count = new Map<string, number>();
  for (const t of titles.map(tidyTitle).filter(Boolean)) count.set(t, (count.get(t) ?? 0) + 1);
  const caps = (t: string) => (t.match(/[A-ZÀ-Ý]/g) ?? []).length;
  return [...count.entries()].sort((a, b) =>
    b[1] - a[1] ||
    Number(/[(\[]/.test(a[0])) - Number(/[(\[]/.test(b[0])) ||
    caps(b[0]) - caps(a[0]) ||
    a[0].length - b[0].length,
  )[0]?.[0] ?? "";
}

/** Même idée pour l'auteur (« Giuliano Da Empoli » plutôt que « Giuliano da Empoli » minoritaire). */
export function pickCanonicalAuthor(authors: (string | null | undefined)[]): string {
  const clean = authors.map((a) => (a || "").replace(/\s{2,}/g, " ").trim()).filter((a) => a && a !== "Auteur inconnu");
  return pickCanonicalTitle(clean);
}

/** Motif pour `ilike` qui ignore la forme de l'apostrophe (' ou ’) et échappe % et _. */
export function titleLike(title: string, partial = false): string {
  const p = tidyTitle(title).replace(/[\%_]/g, "\$&").replace(/'/g, "_");
  return partial ? `%${p}%` : p;
}
