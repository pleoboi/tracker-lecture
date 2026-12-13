import { supabase } from "./supabase";
import { AUTHOR_CACHE_VERSION, authorKey, type AuthorInfo } from "./authorTypes";

export const normName = (s: string) =>
  (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Titres comparés sans article de tête : « L'Idiot » = « Idiot ». */
export const titleKey = (s: string) => normName(s).replace(/^(l|le|la|les|un|une|des|the|a|an) /, "");

/** « Cyril Lieron & Benoit Dahan » → ["Cyril Lieron", "Benoit Dahan"]. */
export function splitAuthors(author: string | null | undefined): string[] {
  return (author || "")
    .split(/\s*(?:&|,|;|\bet\b|\band\b|\/)\s*/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 1 && !/^auteur inconnu$/i.test(s));
}

export const authorHref = (name: string) => `/livre/auteur?nom=${encodeURIComponent(name.trim())}`;

// Variantes de translittération courantes (Dostoïevski / Dostoevsky…)
const fold = (w: string) =>
  w.replace(/y/g, "i").replace(/ii/g, "i").replace(/ie/g, "e").replace(/oe/g, "o").replace(/ph/g, "f").replace(/w/g, "v").replace(/(.)\1/g, "$1");

/**
 * Même personne ? Le nom de famille (dernier mot) doit correspondre, et le
 * prénom aussi quand les deux en ont un (initiale acceptée).
 */
export function sameAuthorName(a: string, b: string): boolean {
  const wa = normName(a).split(" ").filter(Boolean);
  const wb = normName(b).split(" ").filter(Boolean);
  if (!wa.length || !wb.length) return false;
  const la = fold(wa[wa.length - 1]), lb = fold(wb[wb.length - 1]);
  if (la !== lb) return false;
  if (wa.length === 1 || wb.length === 1) return true;
  const fa = fold(wa[0]), fb = fold(wb[0]);
  return fa === fb || fa[0] === fb[0] && (fa.length === 1 || fb.length === 1) || fa.startsWith(fb) || fb.startsWith(fa) || fa.slice(0, 3) === fb.slice(0, 3);
}

/** Le champ auteur d'un livre contient-il cette personne ? */
export const bookHasAuthor = (bookAuthor: string, name: string) => splitAuthors(bookAuthor).some((a) => sameAuthorName(a, name));

export type AuthorBook = {
  id: number;
  title: string;
  author: string;
  cover_url: string | null;
  published_year: number | null;
  series: string | null;
  series_number: number | null;
  readers: number;
  avgRating: number | null;
  myStatus: string | null;
};

export type AuthorSwena = {
  books: AuthorBook[];
  /** Membre qui a terminé le plus de ses livres (au moins 2). */
  topReader: { userId: string; count: number } | null;
  /** Pages lues par tous les membres dans ses livres. */
  pages: number;
  /** Livres de lui que j'ai terminés. */
  myCompleted: number;
};

/** Livres de cet auteur présents sur Swena, une fiche par livre (la sienne si on l'a). */
export async function fetchAuthorBooks(name: string, myId?: string): Promise<AuthorBook[]> {
  return (await fetchAuthorSwena(name, myId)).books;
}

export async function fetchAuthorSwena(name: string, myId?: string): Promise<AuthorSwena> {
  const words = normName(name).split(" ").filter((w) => w.length > 2);
  const last = words[words.length - 1] ?? normName(name);
  if (!last) return { books: [], topReader: null, pages: 0, myCompleted: 0 };
  // filtre large côté base sur un morceau du nom de famille (sans accents, ils varient), puis tri précis ici
  // voyelles en joker : « levy » trouve aussi « Lévy »
  const stem = last.slice(0, 5).replace(/[aeiouy]/g, "_");
  const { data } = await supabase
    .from("books")
    .select("id, title, author, cover_url, published_year, series, series_number, user_id, status, rating, progress")
    .ilike("author", `%${stem}%`)
    .limit(1000);
  type Row = { id: number; title: string; author: string; cover_url: string | null; published_year: number | null; series: string | null; series_number: number | null; user_id: string; status: string; rating: number | null; progress: number | null };
  const groups = new Map<string, { best: Row; mine: Row | null; users: Set<string>; ratings: number[] }>();
  const completedBy = new Map<string, number>();
  let pages = 0;
  for (const b of (data ?? []) as Row[]) {
    if (!bookHasAuthor(b.author, name)) continue;
    pages += Math.max(0, Number(b.progress) || 0);
    if (b.status === "completed") completedBy.set(b.user_id, (completedBy.get(b.user_id) ?? 0) + 1);
    const key = b.series && b.series_number != null ? `${normName(b.series)}#${Number(b.series_number)}` : normName(b.title);
    let g = groups.get(key);
    if (!g) { g = { best: b, mine: null, users: new Set(), ratings: [] }; groups.set(key, g); }
    g.users.add(b.user_id);
    if (b.rating && b.rating > 0) g.ratings.push(Number(b.rating));
    if (b.user_id === myId) g.mine = b;
    if (!g.best.cover_url && b.cover_url) g.best = b;
  }
  const top = [...completedBy.entries()].sort((x, y) => y[1] - x[1])[0];
  const books = [...groups.values()]
    .map(({ best, mine, users, ratings }) => {
      const b = mine && (mine.cover_url || !best.cover_url) ? mine : best;
      return {
        id: mine?.id ?? b.id,
        title: b.title,
        author: b.author,
        cover_url: b.cover_url ?? best.cover_url,
        published_year: b.published_year ?? best.published_year,
        series: b.series,
        series_number: b.series_number,
        readers: users.size,
        avgRating: ratings.length ? Math.round((ratings.reduce((s, r) => s + r, 0) / ratings.length) * 10) / 10 : null,
        myStatus: mine?.status ?? null,
      };
    })
    .sort((a, b) => b.readers - a.readers || (a.series ?? "").localeCompare(b.series ?? "") || (a.series_number ?? 0) - (b.series_number ?? 0) || a.title.localeCompare(b.title));
  return {
    books,
    topReader: top && top[1] >= 2 ? { userId: top[0], count: top[1] } : null,
    pages,
    myCompleted: myId ? completedBy.get(myId) ?? 0 : 0,
  };
}

/**
 * Fiche auteur : d'abord la copie gardée en base (immédiate), sinon le serveur,
 * qui va la chercher (Wikipédia, Wikidata, Open Library) et l'enregistre.
 */
export async function loadAuthorInfo(name: string): Promise<AuthorInfo | null> {
  try {
    const { data, error } = await supabase
      .from("authors")
      .select("name, description, bio, photo_url, facts, works, fetched_at")
      .eq("key", authorKey(name))
      .maybeSingle();
    if (!error && data && data.facts?.v === AUTHOR_CACHE_VERSION && Date.now() - Date.parse(data.fetched_at) < 30 * 86400000) {
      // images pas encore copiées dans notre stockage : le serveur relance la copie, sans attendre
      const ours = (u: string | null) => !u || u.includes("/storage/v1/object/public/book-covers/");
      if (!ours(data.photo_url) || (data.works ?? []).some((w: { coverUrl: string | null }) => !ours(w.coverUrl))) {
        void fetch(`/api/authors?nom=${encodeURIComponent(name)}`).catch(() => {});
      }
      return { name: data.name, description: data.description, bio: data.bio, photo: data.photo_url, facts: data.facts ?? {}, works: data.works ?? [] };
    }
  } catch { /* table absente : on passe par le serveur */ }
  try {
    const r = await fetch(`/api/authors?nom=${encodeURIComponent(name)}`);
    return r.ok ? ((await r.json()) as AuthorInfo) : null;
  } catch {
    return null;
  }
}
