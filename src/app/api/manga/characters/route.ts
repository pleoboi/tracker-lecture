import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Personnages d'un manga depuis AniList (les plus aimés d'abord), pour choisir ses favoris.
 * ?mediaId=… ou, à défaut, ?title=… (on cherche alors la série par son titre).
 */
type Character = { id: number; name: string; native: string | null; image: string | null; favourites: number };
const cache = new Map<number, { at: number; characters: Character[] }>();
const TTL = 6 * 3600 * 1000;

async function anilist<T>(query: string, variables: Record<string, unknown>): Promise<T | null> {
  try {
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    return ((await res.json()) as { data?: T }).data ?? null;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  let mediaId = parseInt(sp.get("mediaId") ?? "", 10) || 0;
  const title = (sp.get("title") ?? "").trim();

  if (!mediaId && title) {
    const d = await anilist<{ Page: { media: { id: number }[] } }>(
      "query ($s: String) { Page(perPage: 1) { media(search: $s, type: MANGA, sort: SEARCH_MATCH) { id } } }",
      { s: title },
    );
    mediaId = d?.Page.media[0]?.id ?? 0;
  }
  if (!mediaId) return NextResponse.json({ mediaId: null, characters: [] });

  // Recherche par nom dans toute la série (les personnages peu populaires ne sont pas dans les 50 premiers)
  const q = (sp.get("q") ?? "").trim().toLowerCase();
  if (q) {
    type R = { Media: { characters: { pageInfo: { hasNextPage: boolean }; nodes: { id: number; favourites: number; name: { full: string; native: string | null }; image: { large: string | null; medium: string | null } }[] } } };
    const QS = `query ($id: Int, $p: Int) { Media(id: $id, type: MANGA) { characters(page: $p, perPage: 25, sort: [FAVOURITES_DESC]) { pageInfo { hasNextPage } nodes { id favourites name { full native } image { large medium } } } } }`;
    const found: Character[] = [];
    let more = true;
    for (let start = 1; start <= 60 && more && found.length < 8; start += 4) {
      const pages = await Promise.all([0, 1, 2, 3].map((k) => anilist<R>(QS, { id: mediaId, p: start + k })));
      for (const d of pages) {
        const c = d?.Media.characters;
        if (!c) { more = false; continue; }
        for (const n of c.nodes) {
          if (n.name.full.toLowerCase().includes(q) || (n.name.native ?? "").toLowerCase().includes(q)) {
            found.push({ id: n.id, name: n.name.full, native: n.name.native, image: n.image.large || n.image.medium, favourites: n.favourites });
          }
        }
        if (!c.pageInfo.hasNextPage) more = false;
      }
    }
    return NextResponse.json({ mediaId, characters: found });
  }

  const hit = cache.get(mediaId);
  if (hit && Date.now() - hit.at < TTL) return NextResponse.json({ mediaId, characters: hit.characters });

  const Q = `query ($id: Int, $p: Int) { Media(id: $id, type: MANGA) { characters(page: $p, perPage: 25, sort: [FAVOURITES_DESC]) { pageInfo { hasNextPage } nodes { id favourites name { full native } image { large medium } } } } }`;
  type Resp = { Media: { characters: { pageInfo: { hasNextPage: boolean }; nodes: { id: number; favourites: number; name: { full: string; native: string | null }; image: { large: string | null; medium: string | null } }[] } } };
  const characters: Character[] = [];
  for (let p = 1; p <= 2; p++) {
    const d = await anilist<Resp>(Q, { id: mediaId, p });
    const c = d?.Media.characters;
    if (!c) break;
    for (const n of c.nodes) characters.push({ id: n.id, name: n.name.full, native: n.name.native, image: n.image.large || n.image.medium, favourites: n.favourites });
    if (!c.pageInfo.hasNextPage) break;
  }
  if (characters.length) cache.set(mediaId, { at: Date.now(), characters });
  return NextResponse.json({ mediaId, characters });
}
