import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireAdmin, fetchAllRows } from "../../../../lib/adminAuth.server";
import { CANONICAL_GENRES, normalizeGenres, isRealGenre } from "../../../../lib/genres";
import { coreTitle, authorWords } from "../../../../lib/bookMatch";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Row = { id: number; title: string; author: string | null; isbn13: string | null; genre: string | null; cover_url: string | null; summary: string | null };
const blank = (s: string | null | undefined) => !s || !s.trim();
const groupKey = (b: Pick<Row, "title" | "author">) => `${coreTitle(b.title)}|${authorWords(b.author)[0] ?? ""}`;

const splitGenres = (s: string | null | undefined) => (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);

/**
 * Livres (regroupés : même livre chez plusieurs membres) à compléter, hors ceux mis de côté :
 * - sans genre ou sans couverture sur au moins une copie ;
 * - `thin` : au plus un vrai genre (Roman, Fiction et Non-Fiction n'en sont pas), donc sans doute incomplet.
 */
async function load(db: SupabaseClient) {
  const rows = await fetchAllRows<Row>((a, b) => db.from("books").select("id, title, author, isbn13, genre, cover_url, summary").order("id").range(a, b));
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const k = groupKey(r);
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(r);
  }
  // La table n'accepte que la décision « kept » : c'est le préfixe de la clé (skip:, thin:, dark:) qui dit de quoi il s'agit
  const kept = await fetchAllRows<{ key: string }>((a, b) => db.from("admin_hc_decisions").select("key").order("key").range(a, b));
  return { groups, skip: new Set(kept.map((s) => s.key)) };
}
const show = (g: Row[]) => {
  const first = g.find((b) => !blank(b.isbn13)) ?? g[0];
  return {
    ids: g.map((b) => b.id), title: first.title, author: first.author ?? "", isbn13: first.isbn13 ?? "", copies: g.length,
    cover: g.find((b) => !blank(b.cover_url))?.cover_url ?? null,
    summary: (g.map((b) => b.summary ?? "").sort((a, b) => b.length - a.length)[0] ?? "").slice(0, 600),
  };
};

async function missing(db: SupabaseClient) {
  const { groups, skip } = await load(db);
  const items = [];
  for (const [key, g] of groups) {
    const missingGenre = g.some((b) => blank(b.genre));
    const missingCover = g.every((b) => blank(b.cover_url));
    // Genres déjà connus : ceux de la copie la mieux remplie
    const current = g.map((b) => splitGenres(b.genre)).sort((a, b) => b.length - a.length)[0];
    const real = current.filter(isRealGenre).length;
    const thin = !missingGenre && real <= 1 && !skip.has(`thin:${key}`);
    if (!missingGenre && !missingCover && !thin) continue;
    if ((missingGenre || missingCover) && skip.has(`skip:${key}`)) continue;
    items.push({ key, ...show(g), missingGenre, missingCover, thin, current: current.join(", "), real });
  }
  items.sort((a, b) => a.real - b.real || b.copies - a.copies || a.title.localeCompare(b.title, "fr"));
  return items;
}

/** Paquet « Dark romance ou pas ? » : les romances pas encore tranchées, celles déjà classées Dark Romance d'abord. */
async function romances(db: SupabaseClient) {
  const { groups, skip } = await load(db);
  const items = [];
  for (const [key, g] of groups) {
    const genres = [...new Set(g.flatMap((b) => splitGenres(b.genre)))];
    const dark = genres.includes("Dark Romance");
    if (skip.has(`dark:${key}`) || !(dark || (genres.includes("Romance") && !genres.includes("Classique")))) continue;
    items.push({ key, ...show(g), current: genres.join(", "), dark });
  }
  return items.sort((a, b) => Number(b.dark) - Number(a.dark) || a.author.localeCompare(b.author, "fr") || a.title.localeCompare(b.title, "fr"));
}

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  if (req.nextUrl.searchParams.get("deck") === "dark") return NextResponse.json({ items: await romances(auth.db) });
  const items = await missing(auth.db);
  if (req.nextUrl.searchParams.get("count")) return NextResponse.json({ count: items.filter((i) => i.missingGenre || i.missingCover).length });
  return NextResponse.json({ items });
}

const isKey = (k: unknown): k is string => typeof k === "string" && k.length > 0 && k.length < 500;
const decide = (db: SupabaseClient, key: string) =>
  db.from("admin_hc_decisions").upsert({ key, decision: "kept", updated_at: new Date().toISOString() }, { onConflict: "key" });
/** Ce que les actions modifient : renvoyé avant chaque changement, pour pouvoir l'annuler. */
const UNDO = ["genre", "pages", "published_year", "series", "series_number", "summary", "cover_url"] as const;
type Before = { id: number } & Partial<Record<(typeof UNDO)[number], string | number | null>>;
const snapshot = async (db: SupabaseClient, ids: number[]) =>
  ((await db.from("books").select("id, genre, pages, published_year, series, series_number, summary, cover_url").in("id", ids)).data ?? []) as unknown as Before[];

const cleanIds = (ids: unknown) => (Array.isArray(ids) ? ids.map(Number).filter((n) => Number.isInteger(n) && n > 0) : []);

// ── Recherche de propositions ─────────────────────────────────────────────────
const norm = (t: string) => (t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const words = (a: string) => norm(a).split(" ").filter((w) => w.length > 2);

type Extras = { pages?: number; year?: number; series?: string; seriesNumber?: number | null; summary?: string };
type Suggestion = { maybe?: string[]; subjects?: string[]; keywords?: string[]; byAuthor?: string[]; extras?: Extras; source: "Hardcover" | "Open Library"; title: string; readers: number | null; hcGenres: string[]; genre: string | null; cover: string | null };

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [])
  .flatMap((g) => g.split(/[;/]/)).map((g) => g.replace(/["[\]]/g, "").trim()).filter((g) => g && !NOISE.test(g));
const NOISE = /^(general|fiction|did-not-finish|dnf|to-read|owned|favorites?)$/i;

/** Étiquettes d'une catégorie (« Genre », « Mood », « Tag ») de `cached_tags`, dans l'ordre des votes. */
function tagList(cached: unknown, category: string): { name: string; count: number | null }[] {
  const list = (cached as Record<string, unknown> | null | undefined)?.[category];
  if (!Array.isArray(list)) return [];
  return list.flatMap((t: unknown) => {
    const o = t as { tag?: unknown; count?: unknown };
    const raw = typeof t === "string" ? t : typeof o?.tag === "string" ? o.tag : "";
    const count = typeof o?.count === "number" ? o.count : null;
    return strings([raw]).map((name) => ({ name, count }));
  });
}

/** Ambiances Hardcover qui évoquent un genre : proposées « à envisager », jamais ajoutées d'office. */
const MOOD_GENRES: Record<string, string[]> = {
  adventurous: ["Aventure"], funny: ["Humour"], mysterious: ["Mystère"], tense: ["Suspense"], sad: ["Drame"], emotional: ["Drame"], romantic: ["Romance"], scary: ["Horreur"],
};
const looksFrench = (t: string) => (t.toLowerCase().match(/\b(le|la|les|des|une|est|dans|qui|pour|avec|sur|elle|mais)\b/g) ?? []).length >= 5
  && (t.toLowerCase().match(/\b(the|and|of|with|his|her|is|to)\b/g) ?? []).length < 4;

function titleOk(book: string, cand: string[]) {
  const tb = coreTitle(book);
  return cand.map(coreTitle).filter(Boolean).some((t) => t === tb || (t.length > 3 && tb.includes(t)) || (tb.length > 3 && t.includes(tb)));
}
const UNKNOWN_AUTHOR = /^\s*$|inconnu|unknown/i;
function authorOk(book: string, cand: string[]) {
  if (UNKNOWN_AUTHOR.test(book)) return true;
  const ln = words(book);
  return !ln.length || ln.some((w) => norm(cand.join(" ")).includes(w));
}

type Hint = { label: string; genres: string[] };
const realGenres = (g: string | null | undefined) => splitGenres(g).filter(isRealGenre);

/** Indices dans le titre et le résumé français (texte sans accents) : proposés à part, jamais ajoutés d'office. */
const TEXT_GENRES: [RegExp, string][] = [
  [/\b(enquete|inspecteur|inspectrice|commissaire|detective|policiers?|policiere)\b/, "Policier"],
  [/\b(meurtres?|meurtriere?|assassin\w*|tueur|tueuse|cadavre|crimes?)\b/, "Crime"],
  [/\b(thriller|suspense|glacant|haletant)/, "Thriller"],
  [/\bdark romance\b/, "Dark Romance"],
  [/\b(romance|coup de foudre|tomber amoureu\w+|love|histoire d amour|seduire|seduisante?)\b/, "Romance"],
  [/\b(magie|magiques?|dragons?|sorcieres?|sorciers?|elfes?|vampires?)\b/, "Fantasy"],
  [/\b(vaisseau spatial|galaxies?|extraterrestres?|science fiction|androides?)\b/, "Science-Fiction"],
  [/\b(dystopi\w+|post apocalyptique)/, "Dystopie"],
  [/\b(guerre|soldats?|nazis?|tranchees)\b/, "Guerre"],
  [/\b(1[4-8]\d\d|x[iv]+e siecle|versailles|moyen age)\b/, "Histoire"],
  [/\b(horreur|hantee?s?|terrifiante?s?|demons?)\b/, "Horreur"],
  [/\b(deuil|maladie|cancer|avc|secrets? de famille|drame)\b/, "Drame"],
  [/\b(hilarante?s?|humour|drole)\b/, "Humour"],
];
const textGenres = (title: string, summary: string) => { const t = norm(`${title} ${summary}`); return TEXT_GENRES.filter(([re]) => re.test(t)).map(([, g]) => g); };

/** Sujets et mots-clés anglais (Open Library, Hardcover) que la table des genres ne reconnaît pas. */
const SUBJECT_GENRES: [RegExp, string][] = [
  [/\b(historical|history|19th century|18th century)\b/, "Histoire"],
  [/\b(erotic|love|man woman relationships?|romance|marriage|married people|billionaires?|dating)\b/, "Romance"],
  [/\b(mafia|organized crime|murder|serial murders?|gangsters?|criminals)\b/, "Crime"],
  [/\b(police|detectives?|private investigators|investigation)\b/, "Policier"],
  [/\b(mystery|missing persons)\b/, "Mystère"],
  [/\b(family secrets|domestic fiction|grief|death|bereavement|family life|terminally ill)\b/, "Drame"],
  [/\b(psychological fiction)\b/, "Psychologie"],
  [/\b(magic|witches|vampires?|werewolves|dragons|fairies|demons)\b/, "Fantasy"],
  [/\b(ghosts?|haunted|supernatural)\b/, "Horreur"],
  [/\b(world war|soldiers|holocaust)\b/, "Guerre"],
  [/\b(college students|teenagers|high schools?)\b/, "Young Adult"],
  [/\b(humorous|comic)\b/, "Humour"], [/\b(adventure|pirates|voyages)\b/, "Aventure"],
];
const subjectGenres = (list: string[]) => { const t = list.map(norm); return SUBJECT_GENRES.filter(([re]) => t.some((x) => re.test(x))).map(([, g]) => g); };

/** Genres présents dans au moins un tiers des autres livres d'un auteur (et au moins deux s'il y en a assez). */
function commonGenres(lists: string[][]): string[] {
  const full = lists.filter((l) => l.length);
  const n = new Map<string, number>();
  full.forEach((l) => new Set(l).forEach((g) => n.set(g, (n.get(g) ?? 0) + 1)));
  const min = Math.max(full.length >= 3 ? 2 : 1, full.length / 3);
  return [...n.entries()].filter(([, c]) => c >= min).sort((a, b) => b[1] - a[1]).map(([g]) => g).slice(0, 6);
}

/** `onFail` : appelé si Hardcover refuse ou ne répond pas (à distinguer de « livre introuvable »). */
async function hardcover(title: string, author: string, isbn: string, onFail: (why: string) => void): Promise<Suggestion | null> {
  const token = (process.env.HARDCOVER_API_TOKEN ?? "").replace(/^bearer\s+/i, "");
  if (!token) return null;
  const gql = async (query: string, variables: Record<string, unknown>) => {
    const send = () => fetch("https://api.hardcover.app/v1/graphql", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}`, "user-agent": "Swena/1.0" },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(9000),
      });
    try {
      let r = await send();
      if (r.status === 429) { await new Promise((ok) => setTimeout(ok, 4000)); r = await send(); }
      if (!r.ok) {
        onFail(r.status === 401 || r.status === 403 ? "clé refusée ou expirée" : r.status === 429 ? "trop de demandes, réessaie dans une minute" : `erreur ${r.status}`);
        return null;
      }
      const d = await r.json();
      if (d?.errors?.length) onFail(String(d.errors[0]?.message ?? "erreur").slice(0, 120));
      return d;
    } catch { onFail("pas de réponse"); return null; }
  };
  const cleanTitle = title.replace(/\(.*?\)/g, "").replace(/#\s*\d+/g, "").trim();
  const a1 = author.split(/ et |,|&/)[0].trim();
  const tries = [...(isbn.length >= 10 ? [isbn] : []), `${cleanTitle} ${a1}`.trim(), cleanTitle];
  // Un même livre a souvent plusieurs fiches (l'édition française, vide, et l'originale, bien remplie) :
  // on les garde toutes et on additionne leurs votes, au lieu de s'arrêter à la première.
  const found = new Map<number, Record<string, unknown>>();
  const hasGenres = () => [...found.values()].some((d) => realGenres(normalizeGenres(strings(d.genres)).genre).length > 0);
  const search = async (q: string, n: number) => {
    const d = await gql(`query($q:String!,$n:Int!){ search(query:$q, query_type:"Book", per_page:$n, page:1){ results } }`, { q, n });
    return ((d?.data?.search?.results?.hits ?? []) as { document?: Record<string, unknown> }[]).map((h) => h.document ?? {});
  };
  for (const q of [...new Set(tries)]) {
    if (hasGenres()) break;
    for (const doc of await search(q, 10)) {
      const titles = [doc.title as string, ...((doc.alternative_titles as string[]) ?? [])].filter(Boolean);
      const isbnHit = q === isbn && ((doc.isbns as string[]) ?? []).some((x) => String(x).replace(/\D/g, "") === isbn);
      const sameTitle = UNKNOWN_AUTHOR.test(author) ? titles.some((t) => coreTitle(t) === coreTitle(title)) : titleOk(title, titles);
      if (authorOk(author, (doc.author_names as string[]) ?? []) && (sameTitle || isbnHit)) found.set(Number(doc.id), doc);
    }
  }

  // Toujours pas de vrai genre : ce que l'auteur écrit d'habitude, d'après ses autres livres
  let byAuthor: string[] = [];
  if (!hasGenres() && !UNKNOWN_AUTHOR.test(author)) {
    const names = words(a1);
    const others = (await search(a1, 25)).filter((d) => names.length > 0 && ((d.author_names as string[]) ?? []).some((n) => names.every((w) => norm(n).includes(w))));
    byAuthor = commonGenres(others.map((d) => realGenres(normalizeGenres(strings(d.genres)).genre)));
  }

  const docs = [...found.values()].sort((a, b) => Number(b.users_count ?? 0) - Number(a.users_count ?? 0)).slice(0, 5);
  if (!docs.length) return byAuthor.length ? { source: "Hardcover", title: "", readers: null, hcGenres: [], genre: null, cover: null, byAuthor } : null;
  {
    const doc = docs[0];
    // La recherche ne renvoie que 5 genres : la fiche du livre les a tous, du plus au moins voté
    const im = await gql(`query($ids:[Int!]){ books(where:{id:{_in:$ids}}){ id cached_tags image{ url width height } } }`, { ids: docs.map((d) => Number(d.id)) });
    const pagesOf = ((im?.data?.books ?? []) as { id: number; cached_tags?: unknown; image?: { url?: string; height?: number } }[])
      .sort((a, b) => docs.findIndex((d) => Number(d.id) === a.id) - docs.findIndex((d) => Number(d.id) === b.id));
    const merged = (category: string, fallback: string) => {
      const sum = new Map<string, number>();
      pagesOf.forEach((b) => tagList(b.cached_tags, category).forEach((v) => sum.set(v.name, (sum.get(v.name) ?? 0) + (v.count ?? 1))));
      docs.forEach((d) => strings(d[fallback]).forEach((name) => { if (!sum.has(name)) sum.set(name, 1); }));
      return [...sum.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
    };
    const genreVotes = merged("Genre", "genres");
    const top = Math.max(1, ...genreVotes.map((v) => v.count));
    // Sûrs : les plus votés. À envisager : les autres, les mots-clés et l'ambiance du livre.
    const sure = genreVotes.filter((v, i) => v.count >= top * 0.1 && i < 10).map((v) => v.name);
    const others = [
      ...genreVotes.slice(0, 25).map((v) => v.name).filter((n) => !sure.includes(n)),
      ...merged("Tag", "tags").slice(0, 15).map((v) => v.name),
    ];
    const moods = merged("Mood", "moods").slice(0, 5).map((v) => v.name);
    const genre = sure.length ? normalizeGenres(sure).genre || null : null;
    const known = splitGenres(genre);
    const maybe = [...new Set([
      ...others.flatMap((t) => splitGenres(normalizeGenres([t]).genre)),
      ...moods.flatMap((m) => MOOD_GENRES[m.toLowerCase()] ?? []),
    ])].filter((g) => isRealGenre(g) && !known.includes(g)).slice(0, 10);

    const cover = pagesOf.map((b) => b.image).find((im) => im?.url && (im.height ?? 0) >= 300)?.url ?? null;
    const fs = doc.featured_series as { position?: unknown; name?: unknown; series?: { name?: unknown } } | null | undefined;
    const series = String(fs?.series?.name ?? fs?.name ?? strings(doc.series_names)[0] ?? "").trim();
    const position = Number(fs?.position);
    const pages = Number(doc.pages), year = Number(doc.release_year);
    const summary = String(doc.description ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    return {
      source: "Hardcover", title: String(doc.title ?? cleanTitle), readers: Number(doc.users_count ?? 0), hcGenres: sure, genre, maybe, cover, byAuthor, keywords: others,
      extras: {
        ...(Number.isInteger(pages) && pages > 0 ? { pages } : {}),
        ...(Number.isInteger(year) && year !== 0 ? { year } : {}),
        ...(series ? { series, seriesNumber: fs?.position != null && Number.isFinite(position) ? position : null } : {}),
        // Les résumés Hardcover sont presque toujours en anglais : gardés seulement s'ils sont en français
        ...(summary.length > 80 && looksFrench(summary) ? { summary } : {}),
      },
    };
  }
}

async function openLibrary(title: string, author: string, isbn: string): Promise<Suggestion | null> {
  const cleanTitle = title.replace(/\(.*?\)/g, "").replace(/#\s*\d+/g, "").trim();
  const a1 = author.split(/ et |,|&/)[0].trim();
  type Doc = { title?: string; author_name?: string[]; cover_i?: number; subject?: string[] };
  const ask = async (q: Record<string, string>): Promise<Doc[]> => {
    try {
      const r = await fetch(`https://openlibrary.org/search.json?${new URLSearchParams({ limit: "8", fields: "title,author_name,cover_i,subject,isbn", ...q })}`, { signal: AbortSignal.timeout(7000), headers: { "user-agent": "Swena/1.0" } });
      return r.ok ? ((await r.json()).docs ?? []) : [];
    } catch { return []; }
  };
  const matches = (d: Doc) => titleOk(title, [d.title ?? ""]) && authorOk(author, d.author_name ?? []);
  // Par ISBN, puis par titre et auteur si l'édition trouvée n'a pas de sujets
  const docs = isbn.length >= 10 ? (await ask({ isbn })).slice(0, 1) : [];
  if (!docs.some((d) => d.subject?.length) && !UNKNOWN_AUTHOR.test(author)) docs.push(...(await ask({ title: cleanTitle, author: a1 })).filter(matches));
  const subjects = [...new Set(docs.flatMap((d) => (d.subject ?? []).slice(0, 40)))];
  // Rien d'utile sur ce livre : ce que l'auteur écrit d'habitude
  const known = subjectGenres(subjects).length + realGenres(normalizeGenres(subjects, { web: true }).genre).length;
  let byAuthor: string[] = [];
  if (!known && !UNKNOWN_AUTHOR.test(author)) {
    const names = words(a1);
    const others = (await ask({ author: a1, limit: "25" })).filter((d) => names.length > 0 && (d.author_name ?? []).some((n) => names.every((w) => norm(n).includes(w))));
    byAuthor = commonGenres(others.map((d) => [...new Set([...subjectGenres((d.subject ?? []).slice(0, 40)), ...realGenres(normalizeGenres((d.subject ?? []).slice(0, 40), { web: true }).genre)])]));
  }
  if (!docs.length && !byAuthor.length) return null;
  const coverId = docs.find((d) => d.cover_i)?.cover_i;
  return {
    source: "Open Library", title: docs[0]?.title ?? "", subjects, byAuthor, readers: null, hcGenres: subjects.slice(0, 6),
    genre: subjects.length ? normalizeGenres(subjects, { web: true }).genre || null : null,
    cover: coverId ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg` : null,
  };
}

/**
 * { action: "suggest", title, author, isbn13 } : propose genres et couverture (Hardcover, puis Open Library en secours).
 * { action: "apply", ids, genre?, cover? } : enregistre (seulement les copies qui n'ont pas déjà la donnée).
 *   Avec replace: true, les genres validés remplacent ceux de toutes les copies (livres aux genres incomplets).
 *   fill : pages, année, série, résumé, écrits seulement sur les copies où l'info manque.
 * { action: "skip", key, thin? } : met le livre de côté (il ne revient plus dans la liste).
 */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const { db } = auth;
  const body = (await req.json().catch(() => ({}))) as { action?: string; title?: string; author?: string; isbn13?: string; ids?: number[]; genre?: string; cover?: string; key?: string; replace?: boolean; thin?: boolean; fill?: Extras; reviewed?: boolean; dark?: boolean; before?: Before[]; decision?: string };

  if (body.action === "suggest") {
    const title = (body.title ?? "").trim();
    if (!title) return NextResponse.json({ error: "Titre manquant" }, { status: 400 });
    const author = (body.author ?? "").trim();
    const isbn = (body.isbn13 ?? "").replace(/\D/g, "");
    const ids = cleanIds(body.ids);
    let hardcoverError: string | null = null;
    const hc = await hardcover(title, author, isbn, (why) => { hardcoverError = why; });
    // Open Library complète ce que Hardcover n'a pas donné (genres ou couverture)
    const hcReal = realGenres(hc?.genre).length;
    const ol = !hcReal || !hc?.cover ? await openLibrary(title, author, isbn) : null;
    const useOl = !hcReal && realGenres(ol?.genre).length > 0;
    const genre = (useOl ? ol?.genre : hc?.genre ?? ol?.genre) ?? null;
    // Infos proposées seulement si elles manquent sur au moins une copie du livre
    const extras: Extras = {};
    if (hc?.extras && ids.length) {
      const { data } = await db.from("books").select("pages, published_year, series, summary").in("id", ids);
      const rows = (data ?? []) as { pages: number | null; published_year: number | null; series: string | null; summary: string | null }[];
      if (rows.some((r) => !r.pages)) extras.pages = hc.extras.pages;
      if (rows.some((r) => r.published_year == null)) extras.year = hc.extras.year;
      if (rows.some((r) => blank(r.summary))) extras.summary = hc.extras.summary;
      if (hc.extras.series && rows.some((r) => blank(r.series))) {
        // Une copie a déjà la série (souvent en français) : on reprend la sienne plutôt que celle de Hardcover
        extras.series = rows.find((r) => !blank(r.series))?.series ?? hc.extras.series;
        extras.seriesNumber = hc.extras.seriesNumber;
      }
    }
    const cover = hc?.cover ?? ol?.cover ?? null;

    // Autres pistes, chacune avec sa raison ; un genre n'apparaît qu'une fois
    let siblings: string[] = [], summary = "";
    if (!UNKNOWN_AUTHOR.test(author)) {
      const { data } = await db.from("books").select("id, genre").ilike("author", author.replace(/[%_\\]/g, "\\$&")).limit(300);
      siblings = commonGenres(((data ?? []) as { id: number; genre: string | null }[]).filter((b) => !ids.includes(b.id)).map((b) => realGenres(b.genre)));
    }
    if (ids.length) {
      const { data } = await db.from("books").select("summary").in("id", ids);
      summary = ((data ?? []) as { summary: string | null }[]).map((b) => b.summary ?? "").sort((a, b) => b.length - a.length)[0] ?? "";
    }
    const seen = new Set(splitGenres(genre));
    const hints: Hint[] = [
      { label: "D'après les autres livres de l'auteur", genres: [...siblings, ...(hc?.byAuthor?.length ? hc.byAuthor : ol?.byAuthor ?? [])] },
      { label: "D'après les sujets Open Library", genres: subjectGenres(ol?.subjects ?? []) },
      { label: "D'après le résumé et le titre", genres: textGenres(title, summary) },
      { label: "Moins de votes, ou d'après l'ambiance", genres: [...(hc?.maybe ?? []), ...subjectGenres(hc?.keywords ?? [])] },
    ].map((h) => ({ ...h, genres: [...new Set(h.genres)].filter((g) => !seen.has(g) && !!seen.add(g)) })).filter((h) => h.genres.length);
    return NextResponse.json({
      genre, cover, extras,
      hints,
      genreFrom: useOl ? "Open Library" : hc?.genre ? hc.source : ol?.genre ? ol.source : null,
      coverFrom: hc?.cover ? hc.source : ol?.cover ? ol.source : null,
      readers: hc?.readers ?? null,
      matched: hc?.title || ol?.title || null,
      raw: [...(hc?.hcGenres ?? []), ...(hc?.genre ? [] : ol?.hcGenres ?? [])].slice(0, 10),
      hardcoverOff: !process.env.HARDCOVER_API_TOKEN,
      hardcoverError,
    });
  }

  if (body.action === "apply") {
    const ids = cleanIds(body.ids);
    if (!ids.length) return NextResponse.json({ error: "Aucun livre" }, { status: 400 });
    let updated = 0;
    const before = await snapshot(db, ids);
    const genre = [...new Set((body.genre ?? "").split(",").map((x) => x.trim()).filter((x) => (CANONICAL_GENRES as readonly string[]).includes(x)))].join(", ");
    if (genre) {
      const q = db.from("books").update({ genre }).in("id", ids);
      const { error } = await (body.replace ? q : q.or("genre.is.null,genre.eq."));
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      updated++;
    }
    const f = body.fill ?? {};
    const blanks: [Record<string, string | number | null>, string][] = [];
    if (Number.isInteger(f.pages) && f.pages! > 0 && f.pages! < 20000) blanks.push([{ pages: f.pages! }, "pages.is.null,pages.eq.0"]);
    if (Number.isInteger(f.year) && f.year! > -3000 && f.year! < 2200) blanks.push([{ published_year: f.year! }, "published_year.is.null"]);
    if (typeof f.series === "string" && f.series.trim()) blanks.push([{ series: f.series.trim().slice(0, 200), series_number: Number.isFinite(f.seriesNumber) ? f.seriesNumber! : null }, "series.is.null,series.eq."]);
    if (typeof f.summary === "string" && f.summary.trim()) blanks.push([{ summary: f.summary.trim().slice(0, 5000) }, "summary.is.null,summary.eq."]);
    for (const [patch, onlyIf] of blanks) {
      const { error } = await db.from("books").update(patch).in("id", ids).or(onlyIf);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      updated++;
    }
    if (body.cover) {
      if (!/^https:\/\/(assets\.hardcover\.app|covers\.openlibrary\.org)\//.test(body.cover)) return NextResponse.json({ error: "Source de couverture refusée" }, { status: 400 });
      const { error } = await db.from("books").update({ cover_url: body.cover }).in("id", ids).or("cover_url.is.null,cover_url.eq.");
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      updated++;
    }
    // Relu à la main : ne plus le proposer, même s'il n'a qu'un seul vrai genre
    if (body.reviewed && isKey(body.key)) {
      const { error } = await decide(db, `thin:${body.key}`);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, updated, before });
  }

  // Dark romance ou pas : chaque copie garde ses autres genres
  if (body.action === "dark" && isKey(body.key) && typeof body.dark === "boolean") {
    const before = await snapshot(db, cleanIds(body.ids));
    if (!before.length) return NextResponse.json({ error: "Aucun livre" }, { status: 400 });
    const best = before.map((b) => splitGenres(b.genre as string | null)).sort((a, b) => b.length - a.length)[0];
    for (const b of before) {
      const had = splitGenres(b.genre as string | null);
      // Une copie sans genre reprend ceux de la copie la mieux remplie
      const rest = (had.length ? had : best).filter((g) => g !== "Dark Romance");
      const genre = (body.dark ? [...rest, ...(rest.includes("Romance") ? [] : ["Romance"]), "Dark Romance"] : rest).join(", ");
      if (genre === had.join(", ") || (body.dark && had.includes("Dark Romance") && had.includes("Romance"))) continue;
      const { error } = await db.from("books").update({ genre: genre || null }).eq("id", b.id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    }
    const { error } = await decide(db, `dark:${body.key}`);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, before });
  }

  // Annuler : remet les fiches comme avant et repropose le livre
  if (body.action === "undo" && Array.isArray(body.before)) {
    for (const b of body.before.slice(0, 200)) {
      if (!Number.isInteger(b?.id)) continue;
      const patch = Object.fromEntries(UNDO.filter((k) => k in b).map((k) => [k, b[k] ?? null]));
      const { error } = await db.from("books").update(patch).eq("id", b.id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (isKey(body.decision) && /^(thin|dark):/.test(body.decision)) {
      const { error } = await db.from("admin_hc_decisions").delete().eq("key", body.decision);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === "skip" && isKey(body.key)) {
    const { error } = await decide(db, `${body.thin ? "thin" : "skip"}:${body.key}`);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
}
