import { createClient, type User } from "@supabase/supabase-js";
import { demographicLabel, volumeEvents, type Manga, type MangaLog } from "./manga";
import type { Book, ReadingLog } from "./types";
import { WRAPPED_YEAR, type WrappedYearData } from "./wrappedYear";

export const wrappedDb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

const FROM = `${WRAPPED_YEAR}-01-01`;
const TO = `${WRAPPED_YEAR}-12-31`;
const LAUNCH = `${WRAPPED_YEAR}-07-01`;
/** Étiquettes trop larges pour dire quelque chose de tes goûts. */
const NOT_A_GENRE = new Set(["fiction", "non-fiction", "nonfiction", "roman", "romans", "essai", "essais", "nouvelle", "nouvelles", "classique", "littérature contemporaine", "littérature", "jeunesse", "young adult", "manga", "comics", "bd / roman graphique"]);

/** Genres manga d'AniList, en français. */
const MANGA_GENRES: Record<string, string> = {
  Adventure: "Aventure", Comedy: "Comédie", Drama: "Drame", Horror: "Horreur", "Mahou Shoujo": "Magical girl", Music: "Musique", Mystery: "Mystère",
  Psychological: "Psychologique", "Sci-Fi": "Science-fiction", "Slice of Life": "Tranche de vie", Sports: "Sport", Supernatural: "Surnaturel",
};

/** Supabase coupe à 1000 lignes : on lit page par page. */
async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const inYear = (d?: string | null) => !!d && d.slice(0, 10) >= FROM && d.slice(0, 10) <= TO;
const sum = <T,>(l: T[], f: (x: T) => number) => l.reduce((s, x) => s + f(x), 0);
const add = <K,>(m: Map<K, number>, k: K, n: number) => m.set(k, (m.get(k) ?? 0) + n);
const desc = <K,>(m: Map<K, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]);

function bestStreak(days: string[]): { days: number; month: number } | null {
  let best = { days: 0, end: "" };
  let run = 0;
  let prev = "";
  for (const d of [...days].sort()) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    if (run > best.days) best = { days: run, end: d };
    prev = d;
  }
  return best.days > 1 ? { days: best.days, month: Number(best.end.slice(5, 7)) } : null;
}

/** Pourcentages entiers dont la somme fait 100. */
function shares(values: number[]): number[] {
  const total = sum(values, (v) => v);
  if (!total) return values.map(() => 0);
  const raw = values.map((v) => (v / total) * 100);
  const out = raw.map(Math.floor);
  const order = raw.map((r, i) => [r - out[i], i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0, left = 100 - sum(out, (v) => v); k < left; k++) out[order[k % order.length][1]]++;
  return out;
}

function booksPart(books: Book[], logs: ReadingLog[], extraReads: { book_id: number; date_read: string | null }[], everyone: Map<string, number>, userId: string, tz: string): WrappedYearData["books"] {
  const byId = new Map(books.map((b) => [b.id, b]));
  const year = logs.filter((l) => inYear(l.date));
  const pages = sum(year, (l) => l.pages_read || 0);

  const lastLog = new Map<number, string>();
  for (const l of logs) if ((lastLog.get(l.book_id) ?? "") < l.date) lastLog.set(l.book_id, l.date);
  const rereads = new Set(extraReads.filter((r) => inYear(r.date_read)).map((r) => r.book_id));
  const finished = books.filter((b) => (b.status === "completed" && inYear(b.date_read ?? lastLog.get(b.id))) || rereads.has(b.id));
  if (!pages && !finished.length) return null;

  const perBook = new Map<number, number>();
  const perDay = new Map<string, number>();
  const perMonth = new Map<number, number>();
  for (const l of year) {
    const n = l.pages_read || 0;
    if (n <= 0) continue;
    add(perBook, l.book_id, n);
    add(perDay, l.date, n);
    add(perMonth, Number(l.date.slice(5, 7)), n);
  }
  // Sans aucune page notée (import), ce sont les pages des livres terminés qui pèsent
  const weights = perBook.size ? perBook : new Map(finished.map((b) => [b.id, b.pages || 1]));

  // Grille : depuis le lancement, ou depuis la première lecture notée si elle est plus ancienne
  const first = [...perDay.keys()].sort()[0] ?? LAUNCH;
  const start = first < LAUNCH ? `${first.slice(0, 7)}-01` : LAUNCH;
  const values = [...perDay.values()].sort((a, b) => a - b);
  const q = (p: number) => values[Math.floor(values.length * p)] ?? 0;
  let levels = "";
  for (let d = start; d <= TO; d = addDays(d, 1)) {
    const v = perDay.get(d) ?? 0;
    levels += v <= 0 ? "0" : v >= q(0.67) ? "3" : v >= q(0.34) ? "2" : "1";
  }
  const months = Array.from({ length: 13 - Number(start.slice(5, 7)) }, (_, i) => Number(start.slice(5, 7)) + i)
    .map((month) => ({ month, pages: perMonth.get(month) ?? 0 }));

  // Heure d'enregistrement (les jours répartis automatiquement ne comptent pas)
  const noted = year.filter((l) => l.created_at && !(l as { estimated?: boolean }).estimated);
  const counts = Array(24).fill(0) as number[];
  const hour = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: tz });
  for (const l of noted) counts[Number(hour.format(new Date(l.created_at!)))]++;

  const perGenre = new Map<string, number>();
  for (const [id, w] of weights) for (const g of new Set((byId.get(id)?.genre ?? "").split(",").map((x) => x.trim()))) if (g && !NOT_A_GENRE.has(g.toLowerCase())) add(perGenre, g, w);
  const genres = desc(perGenre);
  const mainGenres = genres.slice(0, 5);
  const pct = shares(mainGenres.map((g) => g[1]));

  const seen = new Set<string>();
  const rated = finished
    .filter((b) => (b.rating ?? 0) > 0)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (perBook.get(b.id) ?? 0) - (perBook.get(a.id) ?? 0) || (b.date_read ?? "").localeCompare(a.date_read ?? ""))
    .filter((b) => { const k = b.title.toLowerCase(); return seen.has(k) ? false : (seen.add(k), true); });
  const brief = (b: Book) => ({ title: b.title, author: b.author ?? "", cover: b.cover_url ?? null, rating: b.rating ?? 0 });
  const mostRead = byId.get(desc(weights)[0]?.[0] ?? -1);
  const best = rated[0] ?? mostRead ?? finished[0];

  const perAuthor = new Map<string, Book[]>();
  const touched = [...new Set([...weights.keys(), ...finished.map((b) => b.id)])].map((id) => byId.get(id)).filter((b): b is Book => !!b);
  for (const b of touched) {
    const a = (b.author ?? "").split(",")[0].trim();
    if (a && !/^(inconnu|auteur inconnu|unknown)$/i.test(a)) perAuthor.set(a, [...(perAuthor.get(a) ?? []), b]);
  }
  const authorPages = (l: Book[]) => sum(l, (b) => perBook.get(b.id) ?? 0);
  const author = [...perAuthor.entries()].filter(([, l]) => l.length > 1).sort((a, b) => b[1].length - a[1].length || authorPages(b[1]) - authorPages(a[1]))[0];

  const active = [...everyone.values()].filter((p) => p > 0);
  const mine = everyone.get(userId) ?? 0;
  const coverOrder = [...finished.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)), ...touched].filter((b, i, l) => b.cover_url && l.findIndex((x) => x.cover_url === b.cover_url) === i);

  return {
    pages,
    finished: finished.length,
    covers: coverOrder.slice(0, 12).map((b) => ({ title: b.title, cover: b.cover_url ?? null })),
    rank: mine > 0 && active.length > 1 ? active.filter((p) => p > mine).length + 1 : null,
    readers: active.length,
    hours: noted.length >= 5 ? { counts, peak: counts.indexOf(Math.max(...counts)), evening: Math.round((sum(counts.slice(20), (v) => v) / noted.length) * 100) } : null,
    days: perDay.size,
    streak: bestStreak([...perDay.keys()]),
    heat: { start, levels },
    months,
    genres: mainGenres.map(([name], i) => ({ name, pct: pct[i] })),
    genreCount: genres.length,
    top: rated.slice(0, 5).map(brief),
    best: best ? { ...brief(best), days: new Set(year.filter((l) => l.book_id === best.id && l.pages_read > 0).map((l) => l.date)).size } : null,
    author: author ? { name: author[0], count: author[1].length, pages: authorPages(author[1]), covers: author[1].filter((b) => b.cover_url).slice(0, 5).map((b) => ({ title: b.title, cover: b.cover_url ?? null })) } : null,
  };
}

type Fav = { name: string; image_url: string | null; manga_title: string | null; position: number | null; profile_position: number | null; id: number };

function mangaPart(mangas: Manga[], logs: MangaLog[], favs: Fav[]): WrappedYearData["manga"] {
  const byId = new Map(mangas.map((m) => [m.id, m]));
  const year = logs.filter((l) => inYear(l.date) && byId.has(l.manga_id));
  if (!year.length) return null;
  const vols = volumeEvents(mangas, logs).filter((e) => inYear(e.date) && byId.has(e.manga_id));
  const chapters = new Map<number, number>();
  const volumes = new Map<number, number>();
  const perDay = new Map<string, number>();
  for (const l of year) if (l.unit === "chapter") { add(chapters, l.manga_id, l.amount); add(perDay, l.date, l.amount); }
  for (const e of vols) add(volumes, e.manga_id, e.delta);

  const ids = [...new Set(year.map((l) => l.manga_id))];
  // Un tome pèse environ 10 chapitres ; une série notée en chapitres ne compte pas ses tomes en double
  const weight = (id: number) => chapters.get(id) || (volumes.get(id) ?? 0) * 10;
  const ranked = ids.map((id) => byId.get(id)!).sort((a, b) => weight(b.id) - weight(a.id));

  const demo = new Map<string, number>();
  const genre = new Map<string, number>();
  for (const m of ranked) {
    if (m.demographic && m.demographic !== "autre") add(demo, m.demographic, weight(m.id));
    for (const g of m.genres ?? []) add(genre, g, weight(m.id));
  }
  const demos = desc(demo).filter((d) => d[1] > 0).slice(0, 4);
  const pct = shares(demos.map((d) => d[1]));

  // Au-delà de 200 chapitres, c'est un rattrapage saisi d'un coup, pas une journée de lecture
  const top = desc(perDay).find((d) => d[1] <= 200);
  const rated = ranked.filter((m) => (m.rating ?? 0) > 0);
  const order = (f: Fav) => f.profile_position ?? 1000 + (f.position ?? 99);

  return {
    chapters: sum([...chapters.values()], (v) => v),
    volumes: sum([...volumes.values()], (v) => v),
    series: ids.length,
    finished: mangas.filter((m) => m.status === "completed" && inYear(m.date_finished)).length,
    days: new Set(year.map((l) => l.date)).size,
    top: ranked.slice(0, 5).map((m) => ({ title: m.title, cover: m.cover_url ?? null, chapters: chapters.get(m.id) ?? 0, volumes: volumes.get(m.id) ?? 0 })),
    demographics: demos.map(([d], i) => ({ label: demographicLabel(d as Manga["demographic"]), pct: pct[i], cover: ranked.find((m) => m.demographic === d)?.cover_url ?? null })),
    genres: desc(genre).slice(0, 3).map((g) => MANGA_GENRES[g[0]] ?? g[0]),
    record: top && top[1] > 1 ? { date: top[0], amount: top[1], around: Array.from({ length: 14 }, (_, i) => addDays(top[0], i - 7)).map((date) => ({ date, amount: Math.min(perDay.get(date) ?? 0, top[1]) })) } : null,
    characters: [...favs].sort((a, b) => order(a) - order(b) || a.id - b.id).slice(0, 5).map((f) => ({ name: f.name, image: f.image_url, series: f.manga_title ?? "" })),
    favorites: [...rated].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).slice(0, 3).map((m) => ({ title: m.title, cover: m.cover_url ?? null, rating: m.rating ?? 0 })),
    average: rated.length ? sum(rated, (m) => m.rating ?? 0) / rated.length : null,
  };
}

/** Le Wrapped d'un membre, avec ses vrais chiffres. Des autres lecteurs, on ne garde que la place dans le classement. */
export async function buildWrappedYear(user: User, tz: string): Promise<WrappedYearData> {
  const mine = <T,>(table: string, cols = "*") => all<T>((a, b) => wrappedDb.from(table).select(cols).eq("user_id", user.id).order("id").range(a, b));
  const [profile, before, books, logs, extra, yearLogs, mangas, mangaLogs, favs] = await Promise.all([
    wrappedDb.from("user_profiles").select("display_name, avatar_url, manga_avatar_url").eq("id", user.id).maybeSingle(),
    wrappedDb.from("user_profiles").select("id", { count: "exact", head: true }).lt("created_at", user.created_at).neq("id", user.id),
    mine<Book>("books"),
    mine<ReadingLog>("reading_logs"),
    mine<{ book_id: number; date_read: string | null }>("book_read_sessions", "id, book_id, date_read"),
    all<{ user_id: string; pages_read: number }>((a, b) => wrappedDb.from("reading_logs").select("id, user_id, pages_read").gte("date", FROM).lte("date", TO).order("id").range(a, b)),
    mine<Manga>("mangas"),
    mine<MangaLog>("manga_logs"),
    mine<Fav>("manga_favorite_characters", "id, name, image_url, manga_title, position, profile_position"),
  ]);
  const everyone = new Map<string, number>();
  for (const l of yearLogs) add(everyone, l.user_id, l.pages_read || 0);
  const p = profile.data as { display_name: string | null; avatar_url: string | null; manga_avatar_url: string | null } | null;

  return {
    year: WRAPPED_YEAR,
    name: (p?.display_name ?? "").trim() || "Toi",
    avatar: p?.avatar_url ?? null,
    mangaAvatar: p?.manga_avatar_url ?? null,
    joined: { date: user.created_at.slice(0, 10), rank: (before.count ?? 0) + 1, early: user.created_at.slice(0, 10) < LAUNCH },
    books: booksPart(books, logs, extra, everyone, user.id, tz),
    manga: mangaPart(mangas, mangaLogs, favs),
  };
}
