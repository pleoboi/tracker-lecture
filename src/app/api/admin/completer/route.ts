import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireAdmin, fetchAllRows } from "../../../../lib/adminAuth.server";
import { CANONICAL_GENRES, normalizeGenres, isRealGenre } from "../../../../lib/genres";
import { coreTitle, authorWords } from "../../../../lib/bookMatch";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Row = { id: number; title: string; author: string | null; isbn13: string | null; genre: string | null; cover_url: string | null };
const blank = (s: string | null | undefined) => !s || !s.trim();
const groupKey = (b: Pick<Row, "title" | "author">) => `${coreTitle(b.title)}|${authorWords(b.author)[0] ?? ""}`;

const splitGenres = (s: string | null | undefined) => (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);

/**
 * Livres (regroupés : même livre chez plusieurs membres) à compléter, hors ceux mis de côté :
 * - sans genre ou sans couverture sur au moins une copie ;
 * - `thin` : au plus un vrai genre (Roman, Fiction et Non-Fiction n'en sont pas), donc sans doute incomplet.
 */
async function missing(db: SupabaseClient) {
  const rows = await fetchAllRows<Row>((a, b) => db.from("books").select("id, title, author, isbn13, genre, cover_url").order("id").range(a, b));
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const k = groupKey(r);
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(r);
  }
  const { data: skipped } = await db.from("admin_hc_decisions").select("key").eq("decision", "skipped");
  const skip = new Set(((skipped ?? []) as { key: string }[]).map((s) => s.key));
  const items = [];
  for (const [key, g] of groups) {
    const missingGenre = g.some((b) => blank(b.genre));
    const missingCover = g.every((b) => blank(b.cover_url));
    // Genres déjà connus : ceux de la copie la mieux remplie
    const current = g.map((b) => splitGenres(b.genre)).sort((a, b) => b.length - a.length)[0];
    const real = current.filter(isRealGenre).length;
    const thin = !missingGenre && real <= 1;
    const isSkipped = (missingGenre || missingCover ? skip.has(`skip:${key}`) : skip.has(`thin:${key}`));
    if ((!missingGenre && !missingCover && !thin) || isSkipped) continue;
    const first = g.find((b) => !blank(b.isbn13)) ?? g[0];
    items.push({ key, ids: g.map((b) => b.id), title: first.title, author: first.author ?? "", isbn13: first.isbn13 ?? "", missingGenre, missingCover, thin, current: current.join(", "), real, copies: g.length });
  }
  items.sort((a, b) => a.real - b.real || b.copies - a.copies || a.title.localeCompare(b.title, "fr"));
  return items;
}

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const items = await missing(auth.db);
  if (req.nextUrl.searchParams.get("count")) return NextResponse.json({ count: items.filter((i) => i.missingGenre || i.missingCover).length });
  return NextResponse.json({ items });
}

const cleanIds = (ids: unknown) => (Array.isArray(ids) ? ids.map(Number).filter((n) => Number.isInteger(n) && n > 0) : []);

// ── Recherche de propositions ─────────────────────────────────────────────────
const norm = (t: string) => (t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const words = (a: string) => norm(a).split(" ").filter((w) => w.length > 2);

type Extras = { pages?: number; year?: number; series?: string; seriesNumber?: number | null; summary?: string };
type Suggestion = { maybe?: string[]; extras?: Extras; source: "Hardcover" | "Open Library"; title: string; readers: number | null; hcGenres: string[]; genre: string | null; cover: string | null };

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
function authorOk(book: string, cand: string[]) {
  const ln = words(book);
  return !ln.length || ln.some((w) => norm(cand.join(" ")).includes(w));
}

/** `onFail` : appelé si Hardcover refuse ou ne répond pas (à distinguer de « livre introuvable »). */
async function hardcover(title: string, author: string, isbn: string, onFail: (why: string) => void): Promise<Suggestion | null> {
  const token = (process.env.HARDCOVER_API_TOKEN ?? "").replace(/^bearer\s+/i, "");
  if (!token) return null;
  const gql = async (query: string, variables: Record<string, unknown>) => {
    try {
      const r = await fetch("https://api.hardcover.app/v1/graphql", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}`, "user-agent": "Swena/1.0" },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(9000),
      });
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
  for (const q of tries) {
    const d = await gql(`query($q:String!){ search(query:$q, query_type:"Book", per_page:5, page:1){ results } }`, { q });
    const hits = ((d?.data?.search?.results?.hits ?? []) as { document?: Record<string, unknown> }[]).map((h) => h.document ?? {});
    const ok = hits.filter((doc) => {
      const titles = [doc.title as string, ...((doc.alternative_titles as string[]) ?? [])].filter(Boolean);
      const isbnHit = q === isbn && ((doc.isbns as string[]) ?? []).some((x) => String(x).replace(/\D/g, "") === isbn);
      return authorOk(author, (doc.author_names as string[]) ?? []) && (titleOk(title, titles) || isbnHit);
    });
    const doc = ok[0];
    if (!doc) continue;
    // La recherche ne renvoie que 5 genres : la fiche du livre les a tous, du plus au moins voté
    const im = await gql(`query($ids:[Int!]){ books(where:{id:{_in:$ids}}){ id cached_tags image{ url width height } } }`, { ids: [Number(doc.id)] });
    const full = im?.data?.books?.[0];
    const votes = tagList(full?.cached_tags, "Genre");
    const genreVotes = votes.length ? votes : strings(doc.genres).map((name) => ({ name, count: null }));
    const top = Math.max(1, ...genreVotes.map((v) => v.count ?? 0));
    // Sûrs : les plus votés. À envisager : les autres, les mots-clés et l'ambiance du livre.
    const sure = genreVotes.filter((v, i) => (v.count === null ? i < 6 : v.count >= top * 0.1 && i < 10)).map((v) => v.name);
    const others = [
      ...genreVotes.slice(0, 25).map((v) => v.name).filter((n) => !sure.includes(n)),
      ...strings(doc.tags),
      ...tagList(full?.cached_tags, "Tag").slice(0, 15).map((v) => v.name),
    ];
    const moods = [...strings(doc.moods), ...tagList(full?.cached_tags, "Mood").slice(0, 5).map((v) => v.name)];
    const genre = sure.length ? normalizeGenres(sure).genre || null : null;
    const known = splitGenres(genre);
    const maybe = [...new Set([
      ...others.flatMap((t) => splitGenres(normalizeGenres([t]).genre)),
      ...moods.flatMap((m) => MOOD_GENRES[m.toLowerCase()] ?? []),
    ])].filter((g) => isRealGenre(g) && !known.includes(g)).slice(0, 10);

    const img = full?.image;
    const cover = img?.url && (img.height ?? 0) >= 300 ? (img.url as string) : null;
    const fs = doc.featured_series as { position?: unknown; name?: unknown; series?: { name?: unknown } } | null | undefined;
    const series = String(fs?.series?.name ?? fs?.name ?? strings(doc.series_names)[0] ?? "").trim();
    const position = Number(fs?.position);
    const pages = Number(doc.pages), year = Number(doc.release_year);
    const summary = String(doc.description ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    return {
      source: "Hardcover", title: String(doc.title ?? cleanTitle), readers: Number(doc.users_count ?? 0), hcGenres: sure, genre, maybe, cover,
      extras: {
        ...(Number.isInteger(pages) && pages > 0 ? { pages } : {}),
        ...(Number.isInteger(year) && year !== 0 ? { year } : {}),
        ...(series ? { series, seriesNumber: fs?.position != null && Number.isFinite(position) ? position : null } : {}),
        // Les résumés Hardcover sont presque toujours en anglais : gardés seulement s'ils sont en français
        ...(summary.length > 80 && looksFrench(summary) ? { summary } : {}),
      },
    };
  }
  return null;
}

async function openLibrary(title: string, author: string, isbn: string): Promise<Suggestion | null> {
  const cleanTitle = title.replace(/\(.*?\)/g, "").replace(/#\s*\d+/g, "").trim();
  const params = new URLSearchParams({ limit: "5", fields: "title,author_name,cover_i,subject,isbn" });
  if (isbn.length >= 10) params.set("isbn", isbn); else { params.set("title", cleanTitle); if (author) params.set("author", author.split(/ et |,|&/)[0].trim()); }
  try {
    const r = await fetch(`https://openlibrary.org/search.json?${params}`, { signal: AbortSignal.timeout(9000), headers: { "user-agent": "Swena/1.0" } });
    if (!r.ok) return null;
    const docs = ((await r.json()).docs ?? []) as { title?: string; author_name?: string[]; cover_i?: number; subject?: string[] }[];
    const doc = docs.find((d) => titleOk(title, [d.title ?? ""]) && authorOk(author, d.author_name ?? [])) ?? (isbn.length >= 10 ? docs[0] : undefined);
    if (!doc) return null;
    const subjects = (doc.subject ?? []).slice(0, 25);
    const n = subjects.length ? normalizeGenres(subjects).genre || null : null;
    return { source: "Open Library", title: doc.title ?? cleanTitle, readers: null, hcGenres: subjects.slice(0, 6), genre: n, cover: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg` : null };
  } catch { return null; }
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
  const body = (await req.json().catch(() => ({}))) as { action?: string; title?: string; author?: string; isbn13?: string; ids?: number[]; genre?: string; cover?: string; key?: string; replace?: boolean; thin?: boolean; fill?: Extras };

  if (body.action === "suggest") {
    const title = (body.title ?? "").trim();
    if (!title) return NextResponse.json({ error: "Titre manquant" }, { status: 400 });
    const author = (body.author ?? "").trim();
    const isbn = (body.isbn13 ?? "").replace(/\D/g, "");
    let hardcoverError: string | null = null;
    const hc = await hardcover(title, author, isbn, (why) => { hardcoverError = why; });
    // Open Library complète ce que Hardcover n'a pas donné (genres ou couverture)
    const ol = !hc || !hc.genre || !hc.cover ? await openLibrary(title, author, isbn) : null;
    const genre = hc?.genre ?? ol?.genre ?? null;
    // Infos proposées seulement si elles manquent sur au moins une copie du livre
    const extras: Extras = {};
    const ids = cleanIds(body.ids);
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
    return NextResponse.json({
      genre, cover, extras,
      maybe: hc?.maybe ?? [],
      genreFrom: hc?.genre ? hc.source : ol?.genre ? ol.source : null,
      coverFrom: hc?.cover ? hc.source : ol?.cover ? ol.source : null,
      readers: hc?.readers ?? null,
      matched: hc?.title ?? ol?.title ?? null,
      raw: [...(hc?.hcGenres ?? []), ...(hc?.genre ? [] : ol?.hcGenres ?? [])].slice(0, 10),
      hardcoverOff: !process.env.HARDCOVER_API_TOKEN,
      hardcoverError,
    });
  }

  if (body.action === "apply") {
    const ids = cleanIds(body.ids);
    if (!ids.length) return NextResponse.json({ error: "Aucun livre" }, { status: 400 });
    let updated = 0;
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
    return NextResponse.json({ ok: true, updated });
  }

  if (body.action === "skip" && body.key) {
    const { error } = await db.from("admin_hc_decisions").upsert({ key: `${body.thin ? "thin" : "skip"}:${body.key}`, decision: "skipped", updated_at: new Date().toISOString() }, { onConflict: "key" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
}
