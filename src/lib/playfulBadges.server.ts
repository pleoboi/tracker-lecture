import type { SupabaseClient } from "@supabase/supabase-js";
import { PLAYFUL_SINCE } from "./badges";
import { workKey, norm } from "./explore";

/**
 * Badges surprise, à plusieurs, du champion du jour, et quelques défis sur les livres.
 * Rien n'est rétroactif : seules comptent les lectures faites ET notées à partir de PLAYFUL_SINCE.
 * Un livre « terminé » doit avoir une lecture notée depuis cette date (un import ou une vieille lecture ajoutée ne suffit pas).
 */
export type PLog = { user_id: string; book_id: number; date: string; created_at: string; pages_read: number | null; end_page: number | null; estimated: boolean | null };
export type PBook = { id: number; user_id: string; title: string; author: string | null; genre: string | null; pages: number | null; rating: number | null; status: string; published_year: number | null; date_started: string | null; date_read: string | null; import_source: string | null };
export type PlayfulInput = {
  userId: string;
  since: string;
  today: string;
  /** Mes sessions et mes livres (tous). */
  logs: PLog[];
  books: PBook[];
  /** Livres déjà terminés une première fois, puis relus. */
  rereadIds: Set<number>;
  /** Amis (abonnement dans les deux sens) : leurs sessions depuis la sortie et leurs livres. */
  friendLogs: PLog[];
  friendBooks: PBook[];
  /** Livres que j'ai recommandés depuis la sortie, et les livres terminés par ceux qui les ont reçus. */
  recos: { to: string; title: string; at: string }[];
  recoBooks: PBook[];
  /** Sessions de tous ceux que je vois dans le champion du jour, moi compris. */
  clubLogs: PLog[];
};

const parisParts = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
const paris = (iso: string) => {
  const p = Object.fromEntries(parisParts.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
};
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const shift = (d: string, n: number) => new Date(Date.parse(d) + n * 86_400_000).toISOString().slice(0, 10);
const titleKey = (t: string) => workKey(t, null);

const COLORS: string[][] = [
  ["rouge", "rouges", "red"], ["bleu", "bleue", "bleus", "bleues", "blue"], ["vert", "verte", "verts", "vertes", "green"],
  ["jaune", "jaunes", "yellow"], ["noir", "noire", "noirs", "noires", "black"], ["blanc", "blanche", "blancs", "blanches", "white"],
  ["rose", "roses", "pink"], ["orange", "oranges"], ["violet", "violette", "violets", "violettes", "pourpre", "purple"],
  ["gris", "grise", "grises", "grey", "gray"], ["dore", "doree", "dores", "dorees", "golden"],
];
/** Assez de livres avec chacun une couleur différente (un titre à deux couleurs ne compte qu'une fois). */
function colorCount(titles: string[]): number {
  const options = titles.map((t) => { const w = new Set(norm(t).split(" ")); return COLORS.flatMap((c, i) => (c.some((x) => w.has(x)) ? [i] : [])); });
  const owner = new Map<number, number>();
  const place = (k: number, seen: Set<number>): boolean => options[k].some((c) => {
    if (seen.has(c)) return false;
    seen.add(c);
    const cur = owner.get(c);
    if (cur === undefined || place(cur, seen)) { owner.set(c, k); return true; }
    return false;
  });
  return options.filter((_, k) => place(k, new Set())).length;
}

const hasGenre = (b: PBook | undefined, words: string[]) => !!b?.genre && words.some((w) => norm(b.genre!).includes(w));

/** Les badges gagnés, d'après ces données (aucun accès à la base : se teste seul). */
export function evaluatePlayful(d: PlayfulInput): Set<string> {
  const won = new Set<string>();
  const fresh = (l: PLog) => l.date >= d.since && l.date <= d.today && paris(l.created_at).date >= d.since;
  const logs = d.logs.filter(fresh);
  if (!logs.length && !d.recos.length) return won;
  const byId = new Map(d.books.map((b) => [Number(b.id), b]));
  const readIds = new Set(logs.map((l) => Number(l.book_id)));
  const done = d.books.filter((b) => b.status === "completed" && !!b.date_read && b.date_read >= d.since && b.date_read <= d.today && b.import_source !== "goodreads" && readIds.has(Number(b.id)));

  // ── Secrets ── (une lecture étalée sur plusieurs jours crée plusieurs lignes : seule la dernière page notée compte)
  const saved = new Map<string, number>();
  for (const l of logs) { const k = `${l.created_at}|${l.book_id}`; if ((l.pages_read ?? 0) > 0) saved.set(k, Math.max(saved.get(k) ?? 0, l.end_page ?? 0)); }
  const stops = [...saved.values()];
  if (stops.includes(394)) won.add("secret-page394");
  if (stops.some((p) => p === 100 || p === 200 || p === 300)) won.add("secret-round");
  const evenings = new Map<string, number>();
  for (const k of saved.keys()) {
    const { date, hour } = paris(k.split("|")[0]);
    if (hour >= 22 || hour < 4) { const e = hour < 4 ? shift(date, -1) : date; if (e >= d.since) evenings.set(e, (evenings.get(e) ?? 0) + 1); }
  }
  if ([...evenings.values()].some((n) => n >= 2)) won.add("secret-onemore");
  if (colorCount(done.map((b) => b.title)) >= 5) won.add("secret-rainbow");

  // ── À plusieurs ──
  const key = (b: PBook) => workKey(b.title, b.author);
  const friendById = new Map(d.friendBooks.map((b) => [Number(b.id), b]));
  const friendDays = new Set(d.friendLogs.filter((l) => fresh(l) && (l.pages_read ?? 0) > 0).flatMap((l) => { const b = friendById.get(Number(l.book_id)); return b ? [`${l.date}|${key(b)}`] : []; }));
  if (logs.some((l) => { const b = byId.get(Number(l.book_id)); return !!b && (l.pages_read ?? 0) > 0 && friendDays.has(`${l.date}|${key(b)}`); })) won.add("duo-telepathy");

  if (d.recos.some((r) => d.recoBooks.some((b) => b.user_id === r.to && b.status === "completed" && !!b.date_read && b.date_read >= paris(r.at).date && b.date_read >= d.since && titleKey(b.title) === titleKey(r.title)))) won.add("duo-advice");

  const mine = new Map(done.filter((b) => (b.rating ?? 0) > 0).map((b) => [key(b), b.rating!]));
  const same = new Map<string, Set<string>>();
  for (const b of d.friendBooks) {
    const r = mine.get(key(b));
    if (r === undefined || b.status !== "completed" || !((b.rating ?? 0) > 0)) continue;
    const gap = Math.abs(r - b.rating!);
    if (gap >= 3 - 1e-6) won.add("duo-disagree");
    if (gap <= 0.2 + 1e-6) (same.get(b.user_id) ?? same.set(b.user_id, new Set()).get(b.user_id)!).add(key(b));
  }
  if ([...same.values()].some((s) => s.size >= 5)) won.add("duo-soulmates");

  // ── Champion du jour : uniquement des journées terminées ──
  const byDay = new Map<string, PLog[]>();
  for (const l of d.clubLogs) if (!l.estimated && l.date >= d.since && l.date < d.today && (l.pages_read ?? 0) > 0) (byDay.get(l.date) ?? byDay.set(l.date, []).get(l.date)!).push(l);
  let seconds = 0;
  for (const [day, list] of byDay) {
    const sum = (ls: PLog[]) => { const m = new Map<string, number>(); for (const l of ls) m.set(l.user_id, (m.get(l.user_id) ?? 0) + (l.pages_read ?? 0)); return m; };
    const split = (m: Map<string, number>) => ({ me: m.get(d.userId) ?? 0, best: Math.max(0, ...[...m].filter(([u]) => u !== d.userId).map(([, n]) => n)), ahead: [...m].filter(([u, n]) => u !== d.userId && n > (m.get(d.userId) ?? 0)).length });
    const end = split(sum(list));
    if (!end.me || !end.best) continue; // il faut être au moins deux à avoir lu
    if (end.ahead === 1) seconds++;
    if (end.me <= end.best) continue;
    if (end.me - end.best < 5) won.add("champion-photofinish");
    // Hold-up : à 22 h quelqu'un d'autre était devant, et mes pages de la soirée, notées le jour même, ont tout changé
    const before = split(sum(list.filter((l) => { const t = paris(l.created_at); return t.date < day || (t.date === day && t.hour < 22); })));
    const lateMine = list.some((l) => { const t = paris(l.created_at); return l.user_id === d.userId && t.date === day && t.hour >= 22; });
    if (lateMine && before.best > before.me) won.add("champion-heist");
  }
  if (seconds >= 5) won.add("champion-second");

  // ── Livres ──
  const first = new Map<number, string>();
  for (const l of d.logs) { const id = Number(l.book_id); if (!first.has(id) || l.date < first.get(id)!) first.set(id, l.date); }
  for (const b of done) {
    const start = b.date_started ?? first.get(Number(b.id));
    if (b.date_started && (b.pages ?? 0) >= 300) { const n = days(b.date_started, b.date_read!); if (n >= 0 && n <= 2) won.add("book-pageturner"); }
    if (start && days(start, b.date_read!) >= 182) won.add("book-revived");
    if (d.rereadIds.has(Number(b.id))) won.add("book-reread");
  }
  if (new Set(done.filter((b) => b.published_year).map((b) => Math.floor(b.published_year! / 10))).size >= 5) won.add("book-timetravel");

  // ── Collector ──
  for (const l of logs) {
    if (!((l.pages_read ?? 0) > 0)) continue;
    const b = byId.get(Number(l.book_id)), md = l.date.slice(5);
    if (md === "04-01" && (((b?.pages ?? 0) > 0 && b!.pages! < 100) || hasGenre(b, ["humour"]))) won.add("event-apr1");
    if (md === "04-23") won.add("event-apr23");
    if (md === "06-21") won.add("event-jun21");
    if (md.endsWith("-13") && new Date(l.date).getUTCDay() === 5 && hasGenre(b, ["thriller", "horreur"])) won.add("event-fri13");
  }
  return won;
}

/** Toutes les lignes, par paquets de 1 000 (limite de Supabase). */
async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw error;
    out.push(...((data ?? []) as T[]));
    if (((data ?? []) as T[]).length < 1000) return out;
  }
}

const LOG = "user_id, book_id, date, created_at, pages_read, end_page, estimated";
const BOOK = "id, user_id, title, author, genre, pages, rating, status, published_year, date_started, date_read, import_source";

export async function playfulBadges(db: SupabaseClient, userId: string, since = PLAYFUL_SINCE): Promise<Set<string>> {
  const today = paris(new Date().toISOString()).date;
  if (today < since) return new Set();
  const [logs, books, reread, out, inc, priv, recoRows, notifRows] = await Promise.all([
    all<PLog>((a, b) => db.from("reading_logs").select(LOG).eq("user_id", userId).order("id").range(a, b)),
    all<PBook>((a, b) => db.from("books").select(BOOK).eq("user_id", userId).order("id").range(a, b)),
    all<{ book_id: number }>((a, b) => db.from("book_read_sessions").select("book_id").eq("user_id", userId).order("id").range(a, b)),
    db.from("user_follows").select("following_id").eq("follower_id", userId),
    db.from("user_follows").select("follower_id").eq("following_id", userId),
    db.from("user_profiles").select("id").eq("is_private", true),
    db.from("book_recommendations").select("to_user_id, book_title, created_at").eq("from_user_id", userId).gte("created_at", since),
    db.from("notifications").select("user_id, book_title, created_at").eq("from_user_id", userId).eq("type", "book_recommendation").gte("created_at", since),
  ]);
  const followers = new Set((inc.data ?? []).map((r) => r.follower_id as string));
  const friends = (out.data ?? []).map((r) => r.following_id as string).filter((id) => id !== userId && followers.has(id));
  const recos = [
    ...(recoRows.data ?? []).map((r) => ({ to: r.to_user_id as string, title: r.book_title as string, at: r.created_at as string })),
    ...(notifRows.data ?? []).map((r) => ({ to: r.user_id as string, title: (r.book_title ?? "") as string, at: r.created_at as string })),
  ].filter((r) => r.title && r.to !== userId);
  const to = [...new Set(recos.map((r) => r.to))];
  const [friendLogs, friendBooks, recoBooks, club] = await Promise.all([
    friends.length ? all<PLog>((a, b) => db.from("reading_logs").select(LOG).in("user_id", friends).gte("date", since).order("id").range(a, b)) : [],
    friends.length ? all<PBook>((a, b) => db.from("books").select(BOOK).in("user_id", friends).in("status", ["reading", "completed", "paused"]).order("id").range(a, b)) : [],
    to.length ? all<PBook>((a, b) => db.from("books").select(BOOK).in("user_id", to).eq("status", "completed").gte("date_read", since).order("id").range(a, b)) : [],
    all<PLog>((a, b) => db.from("reading_logs").select(LOG).eq("estimated", false).gte("date", since).order("id").range(a, b)),
  ]);
  // Même règle que le champion affiché : un compte privé ne joue qu'avec ses amis
  const privates = new Set((priv.data ?? []).map((r) => r.id as string)), circle = new Set([...friends, userId]);
  const visible = (id: string) => circle.has(id) || (!privates.has(userId) && !privates.has(id));
  return evaluatePlayful({ userId, since, today, logs, books, rereadIds: new Set(reread.map((r) => Number(r.book_id))), friendLogs, friendBooks, recos, recoBooks, clubLogs: club.filter((l) => visible(l.user_id)) });
}
