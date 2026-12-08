import { NextRequest, NextResponse } from "next/server";
import { adminSupabase } from "../../../../lib/push.server";

export const dynamic = "force-dynamic";

/**
 * Notes d'une série sur d'autres sites : AniList (score sur 100) et MyAnimeList (via Jikan, sur 10).
 * ?anilistId=… ou, à défaut, ?title=… (la série est alors cherchée sur AniList).
 */
type Out = {
  anilist: { score: number; popularity: number | null } | null;
  mal: { score: number; votes: number | null } | null;
};
const cache = new Map<number, { at: number; out: Out }>();
const TTL = 12 * 3600 * 1000;
/** Les notes sont aussi gardées en base (table manga_scores_cache) : affichage immédiat, rafraîchies au plus une fois par semaine. */
const DB_TTL = 7 * 24 * 3600 * 1000;

async function getJson<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(8000) });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

async function anilist<T>(query: string, variables: Record<string, unknown>): Promise<T | null> {
  const d = await getJson<{ data?: T }>("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  return d?.data ?? null;
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  let id = parseInt(sp.get("anilistId") ?? "", 10) || 0;
  const title = (sp.get("title") ?? "").trim();
  if (!id && title) {
    const d = await anilist<{ Page: { media: { id: number }[] } }>(
      "query ($s: String) { Page(perPage: 1) { media(search: $s, type: MANGA, sort: SEARCH_MATCH) { id } } }", { s: title });
    id = d?.Page.media[0]?.id ?? 0;
  }
  const empty: Out = { anilist: null, mal: null };
  if (!id) return NextResponse.json(empty);

  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < TTL) return NextResponse.json(hit.out);

  try {
    const { data: row } = await adminSupabase.from("manga_scores_cache").select("*").eq("anilist_id", id).maybeSingle();
    if (row && Date.now() - new Date(row.updated_at as string).getTime() < DB_TTL) {
      const fromDb: Out = {
        anilist: row.anilist_score ? { score: row.anilist_score as number, popularity: (row.anilist_popularity as number | null) ?? null } : null,
        mal: row.mal_score ? { score: Number(row.mal_score), votes: (row.mal_votes as number | null) ?? null } : null,
      };
      cache.set(id, { at: Date.now(), out: fromDb });
      return NextResponse.json(fromDb);
    }
  } catch { /* table absente : on passe par AniList */ }

  const d = await anilist<{ Media: { averageScore: number | null; meanScore: number | null; popularity: number | null; idMal: number | null } }>(
    "query ($id: Int) { Media(id: $id, type: MANGA) { averageScore meanScore popularity idMal } }", { id });
  const m = d?.Media;
  const out: Out = { anilist: null, mal: null };
  const score = m?.averageScore || m?.meanScore || 0;
  if (m && score > 0) out.anilist = { score, popularity: m.popularity ?? null };
  if (m?.idMal) {
    const j = await getJson<{ data?: { score: number | null; scored_by: number | null } }>(`https://api.jikan.moe/v4/manga/${m.idMal}`, { headers: { "User-Agent": "Swena/1.0" } });
    if (j?.data?.score) out.mal = { score: j.data.score, votes: j.data.scored_by ?? null };
  }
  if (out.anilist || out.mal) {
    cache.set(id, { at: Date.now(), out });
    try {
      await adminSupabase.from("manga_scores_cache").upsert({
        anilist_id: id,
        anilist_score: out.anilist?.score ?? null,
        anilist_popularity: out.anilist?.popularity ?? null,
        mal_score: out.mal?.score ?? null,
        mal_votes: out.mal?.votes ?? null,
        updated_at: new Date().toISOString(),
      });
    } catch { /* ignore */ }
  }
  return NextResponse.json(out);
}
