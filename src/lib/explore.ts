// Explorer : catalogue de la communauté (tous les livres des membres regroupés par œuvre)
// et listes calculées à partir de lui (plus lus, mieux notés, sagas, auteurs, genres...).
import { supabase } from "./supabase";
import { authorKey } from "./authorTypes";

export type CatalogBook = {
  key: string;
  /** Fiche à ouvrir : mon exemplaire si je l'ai, sinon celui d'un membre. */
  id: number;
  title: string;
  author: string;
  cover: string | null;
  genres: string[];
  pages: number;
  year: number | null;
  summary: string | null;
  series: string | null;
  seriesNumber: number | null;
  readers: number;
  completed: number;
  ratingAvg: number;
  ratingCount: number;
  /** Dernière activité d'un membre sur ce livre (ajout, début ou fin de lecture). */
  lastActivity: string;
  addedAt: string;
  mine: boolean;
  myStatus: string | null;
  /** Ma note (0 = pas notée) et la date de mon dernier mouvement sur ce livre : base du profil de goût. */
  myRating: number;
  myAt: string | null;
  /** Qui a ce livre, avec statut et note : sert à trouver les lecteurs aux goûts proches des miens. */
  byUser: { u: string; r: number; s: string }[];
};

type Row = {
  id: number; title: string; author: string | null; cover_url: string | null; genre: string | null;
  pages: number | null; published_year: number | null; summary: string | null; series: string | null; series_number: number | null;
  rating: number | null; status: string; user_id: string; created_at: string; date_read: string | null; date_started: string | null;
};

/** Genres trop larges pour rapprocher deux livres (presque tout est « Roman » ou « Fiction »). */
const MANGA_RE = /\bmanga|manhwa|manhua|webtoon/i;

export const GENERIC_GENRES = new Set(["Roman", "Fiction", "Non-Fiction"]);

export const norm = (s: string) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
export const workKey = (title: string, author: string | null) =>
  `${norm(title.replace(/\(.*?\)/g, "")).replace(/^(l|le|la|les|un|une|des|the|a|an) /, "")}|${norm(author ?? "").split(" ").pop() ?? ""}`;

let cache: { userId: string; promise: Promise<CatalogBook[]> } | null = null;

/** Catalogue de la communauté, chargé une fois par session. */
export function loadCatalog(userId: string): Promise<CatalogBook[]> {
  if (cache?.userId === userId) return cache.promise;
  const promise = (async () => {
    const rows: Row[] = [];
    for (let from = 0; ; from += 1000) {
      const { data } = await supabase
        .from("books")
        .select("id, title, author, cover_url, genre, pages, published_year, summary, series, series_number, rating, status, user_id, created_at, date_read, date_started")
        .order("id")
        .range(from, from + 999);
      rows.push(...((data ?? []) as Row[]));
      if (!data || data.length < 1000) break;
    }
    return buildCatalog(rows, userId);
  })();
  cache = { userId, promise };
  promise.catch(() => { cache = null; });
  return promise;
}

export function buildCatalog(rows: Row[], userId: string): CatalogBook[] {
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    if (!r.title?.trim()) continue;
    // Les mangas ont leur propre espace (Mangathèque) : jamais dans Explorer
    if (MANGA_RE.test(r.genre ?? "")) continue;
    const k = workKey(r.title, r.author);
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(r);
  }
  const out: CatalogBook[] = [];
  for (const [key, g] of groups) {
    const mineRow = g.find((r) => r.user_id === userId);
    const rep = mineRow ?? g.find((r) => r.cover_url) ?? g[0];
    const rated = g.filter((r) => (r.rating ?? 0) > 0);
    const dates = g.flatMap((r) => [r.created_at, r.date_read, r.date_started]).filter(Boolean) as string[];
    out.push({
      key,
      id: rep.id,
      title: rep.title,
      author: rep.author ?? "",
      cover: g.find((r) => r.cover_url)?.cover_url ?? null,
      genres: (g.find((r) => r.genre?.trim())?.genre ?? "").split(",").map((x) => x.trim()).filter(Boolean),
      pages: Math.max(0, ...g.map((r) => r.pages ?? 0)),
      year: g.find((r) => r.published_year)?.published_year ?? null,
      summary: g.find((r) => r.summary)?.summary ?? null,
      series: g.find((r) => r.series)?.series ?? null,
      seriesNumber: g.find((r) => r.series_number != null)?.series_number ?? null,
      readers: new Set(g.map((r) => r.user_id)).size,
      completed: new Set(g.filter((r) => r.status === "completed").map((r) => r.user_id)).size,
      ratingAvg: rated.length ? rated.reduce((a, r) => a + (r.rating ?? 0), 0) / rated.length : 0,
      ratingCount: rated.length,
      lastActivity: dates.sort().at(-1) ?? rep.created_at,
      addedAt: g.map((r) => r.created_at).sort()[0],
      mine: !!mineRow,
      myStatus: mineRow?.status ?? null,
      myRating: mineRow?.rating ?? 0,
      myAt: mineRow ? ([mineRow.created_at, mineRow.date_read, mineRow.date_started].filter(Boolean) as string[]).sort().at(-1) ?? null : null,
      byUser: g.map((r) => ({ u: r.user_id, r: r.rating ?? 0, s: r.status })),
    });
  }
  return out;
}

const byPopularity = (a: CatalogBook, b: CatalogBook) => b.readers - a.readers || b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount;
export const notMine = (b: CatalogBook) => !b.mine;
export const withCover = (b: CatalogBook) => !!b.cover;
export const specific =(genres: string[]) => genres.filter((g) => !GENERIC_GENRES.has(g));

export const mostRead = (c: CatalogBook[], n = 10) => c.filter(withCover).sort(byPopularity).slice(0, n);

/** Mieux notés : au moins 2 notes, moyenne puis nombre de notes. */
export const topRated = (c: CatalogBook[], n = 15) =>
  c.filter((b) => b.ratingCount >= 2 && withCover(b)).sort((a, b) => b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount).slice(0, n);

export const recentlyAdded = (c: CatalogBook[], n = 15) => c.filter((b) => withCover(b) && notMine(b)).sort((a, b) => b.addedAt.localeCompare(a.addedAt)).slice(0, n);

export const shortReads = (c: CatalogBook[], n = 15) => c.filter((b) => b.pages >= 40 && b.pages <= 180 && withCover(b) && notMine(b)).sort(byPopularity).slice(0, n);
export const longReads = (c: CatalogBook[], n = 15) => c.filter((b) => b.pages >= 550 && withCover(b) && notMine(b)).sort(byPopularity).slice(0, n);

export const inGenre = (c: CatalogBook[], genre: string, n = 15, onlyNew = true) =>
  c.filter((b) => b.genres.includes(genre) && withCover(b) && (!onlyNew || notMine(b))).sort(byPopularity).slice(0, n);

/** « Parce que tu as terminé X » : genres précis et auteur en commun, livres que je n'ai pas. */
export function becauseYouRead(c: CatalogBook[], seed: CatalogBook, n = 12) {
  const g = new Set(specific(seed.genres));
  const seedAuthor = norm(seed.author);
  return c
    .filter((b) => notMine(b) && withCover(b) && b.key !== seed.key)
    .map((b) => {
      const overlap = specific(b.genres).filter((x) => g.has(x)).length;
      const sameAuthor = seedAuthor && norm(b.author) === seedAuthor ? 1 : 0;
      return { b, score: overlap * 2 + sameAuthor * 3 + Math.min(b.readers, 5) * 0.3 + b.ratingAvg * 0.2, overlap, sameAuthor };
    })
    .filter((x) => x.overlap >= Math.min(2, g.size) || x.sameAuthor)
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .map((x) => x.b);
}

/** Genres précis les plus présents dans ma bibliothèque. */
export function myTopGenres(c: CatalogBook[], n = 3) {
  const count = new Map<string, number>();
  for (const b of c) if (b.mine) for (const g of specific(b.genres)) count.set(g, (count.get(g) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([g]) => g);
}

export type Saga = { name: string; author: string; tomes: CatalogBook[]; readers: number; mineCount: number };

/** Sagas présentes sur Swena (2 tomes ou plus), les plus suivies d'abord. */
export function sagas(c: CatalogBook[], n = 12, onlyNew = true): Saga[] {
  const map = new Map<string, CatalogBook[]>();
  for (const b of c) {
    if (!b.series) continue;
    const k = `${norm(b.series)}|${norm(b.author).split(" ").pop()}`;
    (map.get(k) ?? map.set(k, []).get(k)!).push(b);
  }
  return [...map.values()]
    .filter((t) => t.length >= 2)
    .map((t) => {
      const tomes = [...t].sort((a, b) => (a.seriesNumber ?? 99) - (b.seriesNumber ?? 99));
      return { name: tomes[0].series!, author: tomes[0].author, tomes, readers: Math.max(...t.map((b) => b.readers)), mineCount: t.filter((b) => b.mine).length };
    })
    .filter((s) => !onlyNew || s.mineCount === 0)
    .sort((a, b) => b.readers - a.readers || b.tomes.length - a.tomes.length)
    .slice(0, n);
}

export type AuthorStat = { name: string; key: string; books: number; readers: number; recent: number; cover: string | null };

/** Auteurs les plus lus ; « recent » = activité sur les 90 derniers jours. */
export function topAuthors(c: CatalogBook[], n = 12): AuthorStat[] {
  const since = new Date(Date.now() - 90 * 86400000).toISOString();
  const map = new Map<string, AuthorStat>();
  for (const b of c) {
    if (!b.author || /inconnu/i.test(b.author)) continue;
    const k = authorKey(b.author);
    const a = map.get(k) ?? { name: b.author, key: k, books: 0, readers: 0, recent: 0, cover: null };
    a.books++;
    a.readers += b.readers;
    if (b.lastActivity >= since) a.recent += b.readers;
    a.cover ??= b.cover;
    map.set(k, a);
  }
  return [...map.values()].sort((a, b) => b.recent - a.recent || b.readers - a.readers).slice(0, n);
}

/** Recherche locale dans le catalogue (titre, auteur, saga). */
export function searchCatalog(c: CatalogBook[], q: string, n = 20) {
  const t = norm(q);
  if (!t) return [];
  return c
    .filter((b) => norm(`${b.title} ${b.author} ${b.series ?? ""}`).includes(t))
    .sort((a, b) => Number(norm(b.title).startsWith(t)) - Number(norm(a.title).startsWith(t)) || byPopularity(a, b))
    .slice(0, n);
}

export function searchAuthors(c: CatalogBook[], q: string, n = 15): AuthorStat[] {
  const t = norm(q);
  if (!t) return [];
  return topAuthors(c, 10000).filter((a) => norm(a.name).includes(t)).slice(0, n);
}

/** Photos d'auteurs (table authors) ; les fiches manquantes sont créées en arrière-plan. */
export async function authorPhotos(names: string[], fetchMissing = 0): Promise<Map<string, string>> {
  const keys = names.map(authorKey);
  const out = new Map<string, string>();
  if (!keys.length) return out;
  const { data } = await supabase.from("authors").select("key, photo_url").in("key", keys);
  const known = new Set<string>();
  for (const r of (data ?? []) as { key: string; photo_url: string | null }[]) {
    known.add(r.key);
    if (r.photo_url) out.set(r.key, r.photo_url);
  }
  const missing = names.filter((nm) => !known.has(authorKey(nm))).slice(0, fetchMissing);
  await Promise.all(missing.map(async (nm) => {
    try {
      const r = await fetch(`/api/authors?nom=${encodeURIComponent(nm)}`);
      const info = r.ok ? ((await r.json()) as { photo?: string | null }) : null;
      if (info?.photo) out.set(authorKey(nm), info.photo);
    } catch { /* photo facultative */ }
  }));
  return out;
}

export const authorHref = (name: string) => `/livre/auteur?nom=${encodeURIComponent(name)}`;
export const sagaHref = (s: Saga) => `/livre/saga?nom=${encodeURIComponent(s.name)}&auteur=${encodeURIComponent(s.author)}`;
export const fmtRating = (v: number) => v.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
