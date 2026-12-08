import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Les mangas les mieux notés sur AniList (assez populaires pour que la note compte), pour donner des idées de lecture. */
export type TopManga = {
  id: number;
  title: string;
  cover: string | null;
  score: number; // sur 100
  genres: string[];
  chapters: number | null;
  volumes: number | null;
  status: string | null;
  format: string | null;
  year: number | null;
};

let cache: { at: number; items: TopManga[] } | null = null;
const TTL = 24 * 3600 * 1000;

const QUERY = `query ($page: Int) {
  Page(page: $page, perPage: 25) {
    media(type: MANGA, sort: SCORE_DESC, popularity_greater: 60000, countryOfOrigin: JP, isAdult: false, format_in: [MANGA, ONE_SHOT]) {
      id title { romaji english } coverImage { large } averageScore genres chapters volumes status format startDate { year }
    }
  }
}`;

type Media = {
  id: number; title: { romaji: string | null; english: string | null }; coverImage: { large: string | null };
  averageScore: number | null; genres: string[]; chapters: number | null; volumes: number | null; status: string | null; format: string | null; startDate: { year: number | null };
};

export async function GET() {
  if (cache && Date.now() - cache.at < TTL) return NextResponse.json({ items: cache.items });
  const items: TopManga[] = [];
  for (const page of [1, 2]) {
    try {
      const res = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query: QUERY, variables: { page } }),
        signal: AbortSignal.timeout(9000),
        next: { revalidate: 86400 },
      });
      if (!res.ok) continue;
      const d = (await res.json()) as { data?: { Page: { media: Media[] } } };
      for (const m of d.data?.Page.media ?? []) {
        if (!m.averageScore) continue;
        items.push({
          id: m.id,
          title: m.title.romaji || m.title.english || "Sans titre",
          cover: m.coverImage.large,
          score: m.averageScore,
          genres: m.genres ?? [],
          chapters: m.chapters,
          volumes: m.volumes,
          status: m.status,
          format: m.format,
          year: m.startDate?.year ?? null,
        });
      }
    } catch { /* on garde ce qu'on a */ }
  }
  if (items.length) cache = { at: Date.now(), items };
  return NextResponse.json({ items: items.length ? items : cache?.items ?? [] });
}
