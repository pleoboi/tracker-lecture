import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export const maxDuration = 30;

const MAX_BOOKS = 800;

// ── Extraction depuis XML (CDATA ou texte brut) ───────────────────────────────
// Entités XML/HTML → caractères (sinon « L&apos;appel de l&apos;ange » finit tel quel en base)
function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

function extractTag(xml: string, tag: string): string {
  const cdataRe = new RegExp(`<${tag}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]>`, "i");
  const cdataM  = xml.match(cdataRe);
  if (cdataM) return decodeEntities(cdataM[1].trim());
  const plainRe = new RegExp(`<${tag}[^>]*>([^<]*)</${tag}>`, "i");
  const plainM  = xml.match(plainRe);
  return decodeEntities(plainM?.[1]?.trim() ?? "");
}

// ── Parsing date RSS (RFC 2822) → YYYY-MM-DD ─────────────────────────────────
function parseRssDate(s: string): string | null {
  if (!s) return null;
  try {
    const d = new Date(s);
    if (isNaN(d.getTime())) return null;
    return d.toISOString().slice(0, 10);
  } catch {
    return null;
  }
}

// ── Extraction de l'ID Goodreads depuis une URL ou un ID brut ────────────────
function extractUserId(input: string): string | null {
  const m = input.match(/(\d{5,})/);
  return m?.[1] ?? null;
}

// ── Améliore une URL de couverture Goodreads → taille maximale ───────────────
function upgradeGoodreadsCover(url: string | null): string | null {
  if (!url || url.includes("nophoto")) return null;
  // Format classique : ...TIMESTAMPm/ID.jpg → ...TIMESTAMPl/ID.jpg
  let u = url.replace(/(\d{4,})m\/(\d+\.jpg)/, "$1l/$2");
  // Format Amazon-CDN : _SX98_ / _SY160_ → _SX500_
  u = u.replace(/_S[XY]\d+_/g, "_SX500_");
  return u;
}

// ── Fetch d'une page RSS Goodreads ───────────────────────────────────────────
async function fetchRssPage(userId: string, page: number, shelf = "read", key = ""): Promise<string | null> {
  const url = `https://www.goodreads.com/review/list_rss/${userId}?${key ? `key=${encodeURIComponent(key)}&` : ""}shelf=${shelf}&per_page=200&page=${page}`;
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Accept": "application/rss+xml, application/xml, text/xml, */*",
      },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

interface ParsedBook {
  title: string;
  author: string;
  isbn13: string | null;
  pages: number;
  rating: number;
  status: string;
  date_read: string | null;
  date_started: string | null;
  notes: string | null;
  cover_url: string | null;
  summary: string | null;
  published_year: number | null;
  genre: string | null;
}

function parseItems(xml: string, shelfName = "read"): ParsedBook[] {
  const rawItems = xml.split(/<item>/i).slice(1).map((s) => {
    const end = s.indexOf("</item>");
    return end !== -1 ? s.slice(0, end) : s;
  });

  return rawItems.map((item): ParsedBook => {
    const bookSec = item.match(/<book[^>]*>([\s\S]*?)<\/book>/i)?.[1] ?? "";

    // Titre complet, avec la saga entre parenthèses : l'écran d'import en tire la saga et le tome
    const title =
      extractTag(bookSec, "title") ||
      extractTag(item, "title") ||
      extractTag(bookSec, "title_without_series");

    const author =
      extractTag(item, "author_name") ||
      extractTag(bookSec, "author_name");

    const isbn13Raw =
      extractTag(item, "isbn13") ||
      extractTag(bookSec, "isbn13") ||
      extractTag(item, "isbn") ||
      extractTag(bookSec, "isbn");
    const isbn13 = isbn13Raw.replace(/[^0-9]/g, "").slice(-13) || null;
    const validIsbn = isbn13 && isbn13.length >= 10 ? isbn13 : null;

    const pagesRaw = extractTag(bookSec, "num_pages") || extractTag(item, "num_pages");
    const pages = Math.max(0, parseInt(pagesRaw, 10) || 0);
    const userRating = parseInt(extractTag(item, "user_rating"), 10) || 0;
    const dateRead = parseRssDate(extractTag(item, "user_read_at"));
    const status = shelfName === "to-read" ? "to-read" : shelfName === "currently-reading" ? "reading" : "completed";
    const review = extractTag(item, "user_review").trim() || null;
    const added = parseRssDate(extractTag(item, "user_date_added") || extractTag(item, "user_date_created"));

    const rawCover =
      extractTag(item, "book_large_image_url") ||
      extractTag(item, "book_image_url") ||
      null;

    const summary = extractTag(item, "book_description")?.slice(0, 2500) || null;
    const pubYearRaw = extractTag(bookSec, "published");

    return {
      title: title || "(Titre inconnu)",
      author: author || "Auteur inconnu",
      isbn13: validIsbn,
      pages,
      rating: Math.min(5, Math.max(0, userRating)),
      status,
      date_read: dateRead,
      date_started: added,
      notes: review,
      cover_url: upgradeGoodreadsCover(rawCover),
      summary,
      published_year: parseInt(pubYearRaw, 10) || null,
      genre: null,
    };
  }).filter((b) => b.title !== "(Titre inconnu)" || b.author !== "Auteur inconnu");
}

export async function POST(req: NextRequest) {
  const { url } = (await req.json()) as { url?: string };
  if (!url?.trim()) {
    return NextResponse.json({ error: "URL manquante" }, { status: 400 });
  }

  // Goodreads ne sert plus le flux RSS sans la clé personnelle contenue dans le lien RSS du profil
  const rssKey = url.match(/[?&]key=([A-Za-z0-9_-]+)/)?.[1] ?? "";
  const goodreadsUserId = extractUserId(url.trim());
  if (!goodreadsUserId) {
    return NextResponse.json(
      { error: "Identifiant Goodreads introuvable dans l'URL fournie." },
      { status: 400 }
    );
  }

  // ── 1. Trois étagères (lus, en cours, à lire), pages de 200, jusqu'à MAX_BOOKS livres ─────
  let reached = false;
  let readUnreachable = false;
  // Les trois étagères en parallèle (chacune page par page) pour rester dans le temps imparti
  const perShelf = await Promise.all(
    ["read", "currently-reading", "to-read"].map(async (shelf) => {
      const books: ParsedBook[] = [];
      for (let page = 1; page <= 3; page++) {
        const xml = await fetchRssPage(goodreadsUserId, page, shelf, rssKey);
        if (!xml) {
          if (shelf === "read" && page === 1) readUnreachable = true;
          break;
        }
        reached = true;
        const items = parseItems(xml, shelf);
        books.push(...items);
        if (items.length < 200) break;
      }
      return books;
    })
  );
  if (readUnreachable) {
    return NextResponse.json(
      { error: rssKey ? "Goodreads est inaccessible avec ce lien RSS. Réessaie dans un instant, ou utilise le fichier CSV." : "Goodreads n'ouvre plus la liste avec la seule adresse du profil. Colle le lien RSS de ta page « Mes livres » (en bas de la page, lien RSS), ou utilise le fichier CSV." },
      { status: 502 }
    );
  }
  let allBooks: ParsedBook[] = perShelf.flat();

  if (!reached || !allBooks.length) {
    return NextResponse.json(
      { error: "Aucun livre trouvé. Assurez-vous que votre profil Goodreads est public et contient des livres." },
      { status: 200 }
    );
  }

  if (allBooks.length > MAX_BOOKS) allBooks = allBooks.slice(0, MAX_BOOKS);

  // L'enrichissement (fiche déjà connue d'un autre membre, sinon Open Library / Google Books)
  // est fait par l'écran d'import, par petits lots, pour ne pas dépasser le temps imparti.
  const books = allBooks;

  return NextResponse.json({ books, userId: goodreadsUserId, count: books.length });
}
