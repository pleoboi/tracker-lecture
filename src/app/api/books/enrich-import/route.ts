import { NextRequest, NextResponse } from "next/server";
import { stripHtml, isFrench, pickBookExtract } from "../../../../lib/googleBooks";
import { normalizeGenres } from "../../../../lib/genres";
import { sameAuthor, coreTitle, titleSimilarity } from "../../../../lib/bookMatch";
import { wikidataSeries } from "../../../../lib/wikidataSeries";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Complète, pour l'import Goodreads, les livres qu'aucun autre membre n'a déjà importés :
 * titre français, résumé, genres, année, pages, couverture.
 * Chemin : ISBN Goodreads → œuvre Open Library → édition française de cette œuvre → Google Books,
 * puis Wikipédia pour le résumé, et Open Library pour les sujets et la couverture.
 */

type Row = { title: string; author: string | null; isbn13: string | null; workId: string | null; pages: number; series?: string | null };
type Out = {
  title: string | null;
  summary: string | null;
  genre: string | null;
  year: number | null;
  pages: number | null;
  cover: string | null;
  workId: string | null;
  series: string | null;
  /** Saga trouvée pour un livre qui n'en avait pas (le nom d'origine reste prioritaire). */
  foundSeries?: { name: string; number: number | null } | null;
};

const GB_KEY = process.env.GOOGLE_BOOKS_API_KEY;
const UA = { "User-Agent": "Swena/1.0 (import de bibliotheque)" };
const POCHE = ["978207", "9782253", "9782266", "9782290", "9782757", "9782264", "9782081"];

/** GET JSON avec deux nouvelles tentatives (lenteur, limite de requêtes) : mieux vaut attendre que perdre une fiche. */
async function getJson<T>(url: string, ms = 9000): Promise<T | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms) });
      if (res.ok) return (await res.json()) as T;
      if (res.status !== 429 && res.status < 500) return null;
    } catch { /* délai dépassé : on retente */ }
    await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
  }
  return null;
}

type OLEdition = { title?: string; subtitle?: string; isbn_13?: string[]; languages?: { key: string }[]; number_of_pages?: number; publish_date?: string };
type OLWork = { description?: string | { value?: string }; subjects?: string[]; first_publish_date?: string };

/** Identifiant d'œuvre Open Library : par ISBN, sinon par titre + auteur. */
async function findWorkId(row: Row): Promise<string | null> {
  if (row.workId) return row.workId;
  if (row.isbn13) {
    const d = await getJson<{ works?: { key: string }[] }>(`https://openlibrary.org/isbn/${row.isbn13}.json`);
    const k = d?.works?.[0]?.key;
    if (k) return k.replace("/works/", "");
  }
  const surname = (row.author || "").split(/\s+/).filter(Boolean).pop() || "";
  const q = new URLSearchParams({ title: row.title.replace(/\(.*?\)/g, "").trim(), limit: "3", fields: "key,title,author_name" });
  if (surname) q.set("author", surname);
  const d = await getJson<{ docs?: { key?: string; title?: string; author_name?: string[] }[] }>(`https://openlibrary.org/search.json?${q}`);
  for (const doc of d?.docs ?? []) {
    if (!doc.key) continue;
    if (coreTitle(doc.title ?? "") !== coreTitle(row.title)) continue;
    if (!sameAuthor(row.author, (doc.author_name ?? []).join(" "))) continue;
    return doc.key.replace("/works/", "");
  }
  return null;
}

/** Édition française d'une œuvre (titre et ISBN), si Open Library en connaît une. */
async function frenchEdition(workId: string): Promise<{ title: string; isbn: string; pages: number | null } | null> {
  const d = await getJson<{ entries?: OLEdition[] }>(`https://openlibrary.org/works/${workId}/editions.json?limit=100`, 8000);
  const fr = (d?.entries ?? []).filter((e) => e.languages?.some((l) => l.key === "/languages/fre") && e.isbn_13?.length && e.title && !/audio|cd|mp3|coffret|lecture facile|abrégé/i.test(e.title));
  if (!fr.length) return null;
  const pick = fr.find((e) => POCHE.some((p) => e.isbn_13![0].startsWith(p))) ?? fr[0];
  return { title: pick.title!, isbn: pick.isbn_13![0], pages: pick.number_of_pages ?? null };
}

type GBVolume = {
  volumeInfo?: {
    title?: string;
    authors?: string[];
    description?: string;
    language?: string;
    categories?: string[];
    pageCount?: number;
    publishedDate?: string;
    imageLinks?: { extraLarge?: string; large?: string; medium?: string; thumbnail?: string; smallThumbnail?: string };
  };
};

async function googleBooks(q: string, lang?: string): Promise<GBVolume[]> {
  const p = new URLSearchParams({ q, maxResults: "6", printType: "books" });
  if (lang) p.set("langRestrict", lang);
  if (GB_KEY) p.set("key", GB_KEY);
  const d = await getJson<{ items?: GBVolume[] }>(`https://www.googleapis.com/books/v1/volumes?${p}`);
  return d?.items ?? [];
}

const httpsCover = (u?: string) => (u ? u.replace(/^http:/, "https:").replace(/&edge=curl/, "").replace(/&zoom=\d+/, "&zoom=1") : null);

async function openLibraryCover(isbn: string | null): Promise<string | null> {
  if (!isbn) return null;
  const url = `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`;
  try {
    const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(5000), redirect: "follow" });
    return res.ok ? url.replace("?default=false", "") : null;
  } catch {
    return null;
  }
}

type WikiPage = { title?: string; extract?: string; index?: number; langlinks?: { lang?: string; title?: string; "*"?: string }[] };

/** Résumé Wikipédia FR : seulement si la page porte bien le titre du livre (jamais un autre livre). */
async function wikipediaSummary(title: string, author: string | null): Promise<string | null> {
  const d = await getJson<{ query?: { pages?: Record<string, WikiPage> } }>(
    `https://fr.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(`${title} ${author ?? ""} roman livre`)}&gsrlimit=5&prop=extracts&exintro&explaintext&format=json`,
  );
  const pages = Object.values(d?.query?.pages ?? {}).filter((p) => titleSimilarity((p.title ?? "").replace(/(.*?)/g, ""), title) >= 0.7);
  return pickBookExtract(pages, author ?? "");
}

/**
 * Traduction d'un livre non traduit dans Open Library : l'article Wikipédia anglais du livre
 * renvoie vers son article français, dont le titre est le titre français et le début le résumé.
 */
async function frenchViaWikipedia(title: string, author: string | null): Promise<{ title: string; summary: string | null } | null> {
  const full = title.replace(/(.*?)/g, "").trim();
  // Variantes : titre complet, puis sans sous-titre (« The Hobbit, or There and Back Again » → « The Hobbit »)
  const short = full.split(/s*[:,]s*|s+ors+/i)[0].trim();
  const variants = [...new Set([full, short])].filter((v) => v.length > 1);
  for (const base of variants) {
    const r = await frenchViaWikipediaOne(base, author);
    if (r) return r;
  }
  return null;
}

async function frenchViaWikipediaOne(base: string, author: string | null): Promise<{ title: string; summary: string | null } | null> {
  const d = await getJson<{ query?: { pages?: Record<string, WikiPage> } }>(
    `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(`${base} ${author ?? ""} novel book`)}&gsrlimit=4&prop=langlinks&lllang=fr&lllimit=4&format=json`,
  );
  const pages = Object.values(d?.query?.pages ?? {}).sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
  for (const p of pages) {
    if (titleSimilarity((p.title ?? "").replace(/(.*?)/g, ""), base) < 0.8) continue;
    const frTitle = (p.langlinks?.[0]?.["*"] ?? p.langlinks?.[0]?.title ?? "").replace(/s*(.*?)s*$/, "").trim();
    if (!frTitle) continue;
    const e = await getJson<{ query?: { pages?: Record<string, WikiPage> } }>(
      `https://fr.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(p.langlinks![0]["*"] ?? p.langlinks![0].title ?? "")}&prop=extracts&exintro&explaintext&format=json`,
    );
    const ex = Object.values(e?.query?.pages ?? {})[0]?.extract?.trim() ?? "";
    return { title: frTitle, summary: ex.length > 60 ? ex : null };
  }
  return null;
}

async function resolveOne(row: Row): Promise<Out> {
  const out: Out = { title: null, summary: null, genre: null, year: null, pages: null, cover: null, workId: null, series: null };
  const workId = await findWorkId(row);
  out.workId = workId;

  let [fr, work] = await Promise.all([
    workId ? frenchEdition(workId) : Promise.resolve(null),
    workId ? getJson<OLWork>(`https://openlibrary.org/works/${workId}.json`) : Promise.resolve(null),
  ]);
  // Open Library a parfois deux fiches « œuvre » pour un même livre, dont une vide : on essaie celle de l'ISBN
  if (row.isbn13 && !work?.subjects?.length) {
    const d = await getJson<{ works?: { key: string }[] }>(`https://openlibrary.org/isbn/${row.isbn13}.json`);
    const alt = d?.works?.[0]?.key?.replace("/works/", "");
    if (alt && alt !== workId) {
      const [fr2, work2] = await Promise.all([fr ? Promise.resolve(fr) : frenchEdition(alt), getJson<OLWork>(`https://openlibrary.org/works/${alt}.json`)]);
      if (work2?.subjects?.length) { work = work2; fr = fr2; }
    }
  }

  // Candidats Google Books : édition française d'abord, puis l'ISBN d'origine, puis titre + auteur
  const surname = (row.author || "").split(/\s+/).filter(Boolean).pop() || "";
  const baseTitle = row.title.replace(/\(.*?\)/g, "").trim();
  const volumes: GBVolume[] = [];
  const exact: GBVolume[] = []; // volumes trouvés par ISBN : les plus fiables
  const queries: [string, string | undefined][] = [];
  if (fr) queries.push([`isbn:${fr.isbn}`, undefined]);
  if (row.isbn13) queries.push([`isbn:${row.isbn13}`, undefined]);
  queries.push([`intitle:"${fr?.title ?? baseTitle}"${surname ? ` inauthor:"${surname}"` : ""}`, "fr"]);
  queries.push([`intitle:"${baseTitle}"${surname ? ` inauthor:"${surname}"` : ""}`, undefined]);
  for (const [q, lang] of queries) {
    const items = await googleBooks(q, lang);
    // Un ISBN est exact ; un résultat par titre doit correspondre au livre (titre ET auteur),
    // sinon on mélangerait les catégories et le résumé d'un autre livre du même auteur
    const ok = q.startsWith("isbn:")
      ? items
      : items.filter((it) => {
          const t = it.volumeInfo?.title ?? "";
          const close = Math.max(titleSimilarity(t, baseTitle), fr ? titleSimilarity(t, fr.title) : 0) >= 0.85;
          return close && sameAuthor(row.author, (it.volumeInfo?.authors ?? []).join(" "));
        });
    volumes.push(...ok);
    if (q.startsWith("isbn:")) exact.push(...ok);
    const frHit = volumes.some((v) => v.volumeInfo?.description && (v.volumeInfo.language === "fr" || isFrench(stripHtml(v.volumeInfo.description))));
    if (frHit && volumes.some((v) => v.volumeInfo?.imageLinks) && volumes.some((v) => v.volumeInfo?.categories?.length)) break;
  }

  // Résumé : français en priorité (Google, puis Wikipédia), sinon une description anglaise
  const descs = volumes.map((v) => (v.volumeInfo?.description ? stripHtml(v.volumeInfo.description) : "")).filter((t) => t.length > 60);
  let summary = descs.find((t) => isFrench(t)) ?? null;
  // Livre sans édition française connue d'Open Library : traduction via Wikipédia (titre et résumé)
  let translated: { title: string; summary: string | null } | null = null;
  if (!isFrench(baseTitle)) translated = await frenchViaWikipedia(baseTitle, row.author);
  if (!summary && translated?.summary) summary = translated.summary;
  if (!summary) summary = await wikipediaSummary(translated?.title ?? fr?.title ?? baseTitle, row.author);
  if (!summary) {
    const ol = typeof work?.description === "string" ? work.description : work?.description?.value;
    summary = descs[0] ?? (ol && ol.trim().length > 60 ? stripHtml(ol) : null);
  }
  out.summary = summary ? summary.slice(0, 2500) : null;

  // Genres : catégories Google + sujets Open Library, ramenés à la liste des genres de Swena
  // On part des sources sûres (Google par ISBN + sujets de l'œuvre) ; les recherches par titre,
  // plus bruitées (un « Fiction » isolé sur un résumé du livre), ne servent qu'en complément.
  const catsOf = (vs: GBVolume[]) => vs.flatMap((v) => (v.volumeInfo?.categories ?? []).flatMap((c) => c.split(/\s*\/\s*/)));
  const subjects = (work?.subjects ?? []).slice(0, 25);
  let g = normalizeGenres([...new Set([...catsOf(exact), ...subjects])], { web: true });
  if (!g.genre || !g.fiction) g = normalizeGenres([...new Set([...catsOf(exact), ...subjects, ...catsOf(volumes)])], { web: true });
  out.genre = g.genre || null;

  // Année de première parution, pages, titre français, couverture
  const y = parseInt(work?.first_publish_date ?? "", 10) || (volumes.map((v) => parseInt(v.volumeInfo?.publishedDate ?? "", 10)).find((n) => n > 0) ?? null);
  out.year = y || null;
  out.pages = row.pages > 0 ? null : (fr?.pages ?? volumes.find((v) => v.volumeInfo?.pageCount)?.volumeInfo?.pageCount ?? null);
  // Titre de l'article Wikipédia français en priorité (titre canonique), sinon l'édition française d'Open Library
  out.title = translated?.title ?? fr?.title ?? null;
  // Nom français de la saga (« The Lord of the Rings » → « Le Seigneur des anneaux »), sinon le nom d'origine reste
  if (!row.series) {
    const ws = await wikidataSeries(row.title, row.author).catch(() => null);
    if (ws) out.foundSeries = { name: ws.series, number: ws.number };
  }
  if (row.series && !isFrench(row.series)) {
    const fs = await frenchViaWikipediaOne(row.series, row.author);
    out.series = fs?.title ?? null;
  }

  const img = volumes.map((v) => v.volumeInfo?.imageLinks).find((l) => l && (l.extraLarge || l.large || l.medium || l.thumbnail));
  out.cover = httpsCover(img?.extraLarge || img?.large || img?.medium || img?.thumbnail)
    ?? (await openLibraryCover(fr?.isbn ?? row.isbn13));
  return out;
}

export async function POST(req: NextRequest) {
  const { rows } = (await req.json()) as { rows?: Row[] };
  const list = (rows ?? []).slice(0, 12);
  if (!list.length) return NextResponse.json({ results: [] });
  const results = await Promise.all(
    list.map((r) =>
      resolveOne(r).catch((): Out => ({ title: null, summary: null, genre: null, year: null, pages: null, cover: null, workId: null, series: null })),
    ),
  );
  return NextResponse.json({ results });
}
