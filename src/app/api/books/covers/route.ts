import { NextResponse } from "next/server";
import { coverScore, type CoverCandidate } from "../../../../lib/coverMatch";

export const dynamic = "force-dynamic";

function httpsCover(url: string | undefined, zoom = 1): string | null {
  if (!url) return null;
  return url
    .replace(/^http:/, "https:")
    .replace(/&edge=curl/, "")
    .replace(/&zoom=\d+/, `&zoom=${zoom}`);
}

/** Ignore les images trop légères (« image non disponible »). */
async function realImages(urls: string[]): Promise<string[]> {
  const ok = await Promise.all(urls.map(async (u) => {
    try {
      const head = await fetch(u, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(4000) });
      if (head.status === 404) return false;
      const len = parseInt(head.headers.get("content-length") || "0", 10);
      return len > 4000 || len === 0; // 0 = taille inconnue, on garde
    } catch { return true; }
  }));
  return urls.filter((_, i) => ok[i]);
}

async function json(url: string): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(url, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(7000) });
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

/**
 * `covers` : couvertures du livre demandé (bon titre, bon auteur, bon tome), les plus sûres d'abord.
 * `others` : le reste, proposé seulement si on demande à voir plus de résultats.
 */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const title = params.get("title")?.trim() || "";
  const rawAuthor = params.get("author")?.trim() || "";
  const author = /^auteur inconnu$/i.test(rawAuthor) ? "" : rawAuthor;
  const isbn = (params.get("isbn") ?? "").replace(/[^0-9Xx]/g, "");
  const tome = Number(params.get("tome")) || null;
  if (!title) return NextResponse.json({ covers: [], others: [] });

  const key = process.env.GOOGLE_BOOKS_API_KEY;
  const surname = author.split(/[,&;]/)[0].trim().split(/\s+/).filter(Boolean).pop() || "";
  const found = new Map<string, number>();
  const add = (url: string | null, score: number) => { if (url) found.set(url, Math.max(found.get(url) ?? 0, score)); };
  const score = (c: CoverCandidate) => coverScore({ title, author, tome }, c);

  type GoogleItem = { volumeInfo?: { title?: string; subtitle?: string; authors?: string[]; imageLinks?: Record<string, string> } };
  const google = async (q: string, trusted = false) => {
    const p = new URLSearchParams({ q, maxResults: "20", printType: "books" });
    if (key) p.set("key", key);
    const data = await json(`https://www.googleapis.com/books/v1/volumes?${p}`);
    for (const it of (data?.items ?? []) as GoogleItem[]) {
      const v = it.volumeInfo ?? {}, l = v.imageLinks ?? {};
      const url = httpsCover(l.large || l.medium, 2) || httpsCover(l.thumbnail || l.smallThumbnail, 1);
      add(url, trusted ? 3 : score({ title: v.title ?? "", subtitle: v.subtitle, authors: v.authors ?? [] }));
    }
  };
  // Apple Books : images haute résolution
  const apple = async () => {
    const data = await json(`https://itunes.apple.com/search?term=${encodeURIComponent([title, author].filter(Boolean).join(" "))}&entity=ebook&limit=15&country=FR`);
    for (const x of (data?.results ?? []) as { artworkUrl100?: string; trackName?: string; artistName?: string }[]) {
      add(x.artworkUrl100?.replace(/\/\d+x\d+bb\.(jpg|png)$/, "/1000x1000bb.$1") ?? null, score({ title: x.trackName ?? "", authors: x.artistName ? [x.artistName] : [] }));
    }
  };
  const openLibrary = async () => {
    const data = await json(`https://openlibrary.org/search.json?q=${encodeURIComponent([title, surname].filter(Boolean).join(" "))}&limit=15&fields=title,author_name,cover_i`);
    for (const d of (data?.docs ?? []) as { title?: string; author_name?: string[]; cover_i?: number }[]) {
      if (d.cover_i) add(`https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg`, score({ title: d.title ?? "", authors: d.author_name ?? [] }));
    }
  };

  // L'ISBN désigne exactement cette édition : sa couverture passe en premier
  if (isbn.length === 10 || isbn.length === 13) add(`https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`, 3);
  await Promise.all([
    isbn.length >= 10 ? google(`isbn:${isbn}`, true) : null,
    apple(),
    surname ? google(`intitle:"${title}" inauthor:"${surname}"`) : null,
    google(`intitle:"${title}"`),
    google(`${title} ${surname}`.trim()),
    openLibrary(),
  ]);

  const ranked = [...found].sort((a, b) => b[1] - a[1]);
  const [covers, others] = await Promise.all([
    realImages(ranked.filter(([, s]) => s > 0).map(([u]) => u).slice(0, 24)),
    realImages(ranked.filter(([, s]) => s === 0).map(([u]) => u).slice(0, 18)),
  ]);
  return NextResponse.json({ covers, others });
}
