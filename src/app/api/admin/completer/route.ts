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

// ── Recherche de propositions ─────────────────────────────────────────────────
const norm = (t: string) => (t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const words = (a: string) => norm(a).split(" ").filter((w) => w.length > 2);

type Suggestion = { source: "Hardcover" | "Open Library"; title: string; readers: number | null; hcGenres: string[]; genre: string | null; cover: string | null };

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
    const hcGenres = [...new Set(((doc.genres as string[]) ?? []).flatMap((g) => String(g).split(/[;/]/)).map((g) => g.replace(/["[\]]/g, "").trim())
      .filter((g) => g && !/^(general|fiction|did-not-finish|dnf|to-read|owned|favorites?)$/i.test(g)))].slice(0, 6);
    let cover: string | null = null;
    const im = await gql(`query($ids:[Int!]){ books(where:{id:{_in:$ids}}){ id image{ url width height } } }`, { ids: [Number(doc.id)] });
    const img = im?.data?.books?.[0]?.image;
    if (img?.url && (img.height ?? 0) >= 300) cover = img.url as string;
    return {
      source: "Hardcover", title: String(doc.title ?? cleanTitle), readers: Number(doc.users_count ?? 0), hcGenres,
      genre: hcGenres.length ? normalizeGenres(hcGenres).genre || null : null, cover,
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
 * { action: "skip", key, thin? } : met le livre de côté (il ne revient plus dans la liste).
 */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const { db } = auth;
  const body = (await req.json().catch(() => ({}))) as { action?: string; title?: string; author?: string; isbn13?: string; ids?: number[]; genre?: string; cover?: string; key?: string; replace?: boolean; thin?: boolean };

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
    const cover = hc?.cover ?? ol?.cover ?? null;
    return NextResponse.json({
      genre, cover,
      genreFrom: hc?.genre ? hc.source : ol?.genre ? ol.source : null,
      coverFrom: hc?.cover ? hc.source : ol?.cover ? ol.source : null,
      readers: hc?.readers ?? null,
      matched: hc?.title ?? ol?.title ?? null,
      raw: [...(hc?.hcGenres ?? []), ...(hc?.genre ? [] : ol?.hcGenres ?? [])].slice(0, 6),
      hardcoverOff: !process.env.HARDCOVER_API_TOKEN,
      hardcoverError,
    });
  }

  if (body.action === "apply") {
    const ids = (body.ids ?? []).filter((n) => Number.isInteger(n));
    if (!ids.length) return NextResponse.json({ error: "Aucun livre" }, { status: 400 });
    let updated = 0;
    const genre = [...new Set((body.genre ?? "").split(",").map((x) => x.trim()).filter((x) => (CANONICAL_GENRES as readonly string[]).includes(x)))].join(", ");
    if (genre) {
      const q = db.from("books").update({ genre }).in("id", ids);
      const { error } = await (body.replace ? q : q.or("genre.is.null,genre.eq."));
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
