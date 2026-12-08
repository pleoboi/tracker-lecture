import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** « Si tu as aimé… » côté AniList : les séries les plus recommandées par les lecteurs de cette série. */
export type SimilarManga = { id: number; title: string; cover: string | null; score: number | null; votes: number };
const cache = new Map<number, { at: number; items: SimilarManga[] }>();
const TTL = 24 * 3600 * 1000;

const QUERY = `query ($id: Int) {
  Media(id: $id, type: MANGA) {
    recommendations(sort: RATING_DESC, perPage: 12) {
      nodes { rating mediaRecommendation { id type title { romaji english } coverImage { large } averageScore } }
    }
  }
}`;

export async function GET(req: NextRequest) {
  const id = parseInt(req.nextUrl.searchParams.get("anilistId") ?? "", 10) || 0;
  if (!id) return NextResponse.json({ items: [] });
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < TTL) return NextResponse.json({ items: hit.items });
  try {
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query: QUERY, variables: { id } }),
      signal: AbortSignal.timeout(9000),
      next: { revalidate: 86400 },
    });
    if (!res.ok) return NextResponse.json({ items: [] });
    type Node = { rating: number | null; mediaRecommendation: { id: number; type: string; title: { romaji: string | null; english: string | null }; coverImage: { large: string | null }; averageScore: number | null } | null };
    const d = (await res.json()) as { data?: { Media: { recommendations: { nodes: Node[] } } } };
    const items: SimilarManga[] = (d.data?.Media.recommendations.nodes ?? [])
      .filter((n) => n.mediaRecommendation && n.mediaRecommendation.type === "MANGA" && (n.rating ?? 0) > 0)
      .map((n) => ({
        id: n.mediaRecommendation!.id,
        title: n.mediaRecommendation!.title.romaji || n.mediaRecommendation!.title.english || "Sans titre",
        cover: n.mediaRecommendation!.coverImage.large,
        score: n.mediaRecommendation!.averageScore,
        votes: n.rating ?? 0,
      }))
      .slice(0, 10);
    cache.set(id, { at: Date.now(), items });
    return NextResponse.json({ items });
  } catch {
    return NextResponse.json({ items: [] });
  }
}
