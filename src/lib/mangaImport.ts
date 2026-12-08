import { searchAniList, type AniListResult } from "./manga";
import { supabase } from "./supabase";

/**
 * Import Goodreads : repère les mangas parmi les livres et les range dans la partie Manga.
 * Un manga est reconnu quand sa série existe sur AniList (format manga, pas roman), avec un titre
 * quasi identique et soit un auteur commun, soit une étagère Goodreads « manga ». Le plus grand tome
 * lu devient la progression de la série (« tome 32 » → tome 32).
 */

export type MangaRow = {
  /** Nom de la série (sans « Tome 32 ») et numéro du tome. */
  name: string;
  author: string;
  volume: number | null;
  status: string; // completed | reading | to-read
  rating: number;
  date_read: string | null;
  date_started: string | null;
  shelfHint: boolean;
};

export const MANGA_SHELF_RE = /manga|manhwa|manhua|webtoon|graphic|comic|\bbd\b/i;

const norm = (s: string) => (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const words = (s: string) => norm(s).split(" ").filter((w) => w.length > 2);
const dice = (a: string, b: string) => {
  const wa = norm(a).split(" ").filter(Boolean), wb = new Set(norm(b).split(" ").filter(Boolean));
  if (!wa.length || !wb.size) return 0;
  if (norm(a) === norm(b)) return 1;
  return (2 * wa.filter((w) => wb.has(w)).length) / (wa.length + wb.size);
};

const cache = new Map<string, AniListResult | null>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** La série AniList qui correspond à ce nom et cet auteur, ou null (ce n'est pas un manga). */
export async function matchManga(name: string, author: string, shelfHint: boolean): Promise<AniListResult | null> {
  const key = norm(name) + "|" + norm(author);
  if (cache.has(key)) return cache.get(key)!;
  let found: AniListResult | null = null;
  try {
    let results: AniListResult[] = [];
    for (let i = 0; i < 3 && !results.length; i++) {
      try { results = await searchAniList(name); break; } catch { await sleep(1500 * (i + 1)); }
    }
    const aw = words(author);
    for (const r of results) {
      if (/NOVEL/i.test(r.format ?? "")) continue; // les light novels restent des livres
      const titles = [r.title, r.title_english, r.title_native].filter(Boolean) as string[];
      const sim = Math.max(...titles.map((t) => dice(t, name)));
      if (sim < 0.85) continue;
      const rw = words(r.author ?? "");
      const sameAuthor = aw.length > 0 && rw.length > 0 && aw.some((w) => rw.some((x) => x === w || x.includes(w) || w.includes(x)));
      if (sameAuthor || (shelfHint && sim >= 0.9)) { found = r; break; }
    }
  } catch { /* AniList indisponible : ce livre reste un livre */ }
  cache.set(key, found);
  await sleep(700); // AniList limite le débit
  return found;
}

export type MangaImportResult = { added: { title: string; volume: number }[]; updated: { title: string; volume: number }[] };

/** Range les lignes d'une même série en une seule fiche manga, au plus haut tome lu. */
export async function importMangaSeries(
  userId: string,
  groups: Map<number, { anilist: AniListResult; rows: MangaRow[] }>,
): Promise<MangaImportResult> {
  const out: MangaImportResult = { added: [], updated: [] };
  if (!groups.size) return out;
  const { data: existing } = await supabase.from("mangas").select("id, anilist_id, current_volume, status").eq("user_id", userId);
  const mine = new Map<number, { id: number; current_volume: number; status: string }>();
  for (const m of (existing ?? []) as { id: number; anilist_id: number | null; current_volume: number; status: string }[]) if (m.anilist_id) mine.set(m.anilist_id, m);

  for (const [anilistId, { anilist: a, rows }] of groups) {
    const read = rows.filter((r) => r.status !== "to-read");
    const maxVol = Math.max(0, ...read.map((r) => r.volume ?? 0));
    const rated = rows.map((r) => r.rating).filter((n) => n > 0);
    const rating = rated.length ? Math.round((rated.reduce((s, n) => s + n, 0) / rated.length) * 2) / 2 : null;
    const finishedSeries = a.publication_status === "FINISHED" && !!a.total_volumes && maxVol >= a.total_volumes;
    const status = !read.length ? "to-read" : rows.some((r) => r.status === "reading") || !finishedSeries ? "reading" : "completed";
    const dates = read.map((r) => r.date_started).filter(Boolean).sort() as string[];
    const finished = read.map((r) => r.date_read).filter(Boolean).sort() as string[];
    const prev = mine.get(anilistId);
    if (prev) {
      // Série déjà suivie : on avance seulement le tome, jamais en arrière
      if (maxVol > (prev.current_volume ?? 0)) {
        await supabase.from("mangas").update({ current_volume: maxVol }).eq("id", prev.id);
        out.updated.push({ title: a.title, volume: maxVol });
      }
      continue;
    }
    const { data: created, error } = await supabase.from("mangas").insert({
      user_id: userId,
      title: a.title,
      title_native: a.title_native,
      author: a.author,
      cover_url: a.cover_url,
      anilist_id: anilistId,
      format: a.format,
      publication_status: a.publication_status,
      total_chapters: a.total_chapters,
      total_volumes: a.total_volumes,
      genres: a.genres?.length ? a.genres : null,
      published_year: a.published_year,
      ...(a.demographic ? { demographic: a.demographic } : {}),
      status,
      current_chapter: status === "completed" ? a.total_chapters ?? 0 : 0,
      current_volume: status === "completed" ? a.total_volumes ?? maxVol : maxVol,
      rating,
      date_started: status === "to-read" ? null : dates[0] ?? null,
      date_finished: status === "completed" ? finished[finished.length - 1] ?? null : null,
    }).select("id, title, anilist_id").single();
    if (error || !created) continue;
    out.added.push({ title: a.title, volume: maxVol });
    // Descriptif en arrière-plan : la série est déjà ajoutée
    fetch(`/api/manga/enrich?${new URLSearchParams({ title: a.title, anilistId: String(anilistId) })}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j?.summary && supabase.from("mangas").update({ summary: j.summary, summary_source: j.source, summary_url: j.url }).eq("id", created.id))
      .catch(() => {});
  }
  return out;
}
