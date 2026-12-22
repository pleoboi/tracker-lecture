import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, fetchAllRows, listAuthUsers } from "../../../../lib/adminAuth.server";
import { rhythm } from "../../../../lib/adminStats";

export const dynamic = "force-dynamic";

const DAY = 86_400_000;

const dayKey = (iso: string) => iso.slice(0, 10);

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const { db } = auth;

  const now = Date.now();
  const d30 = new Date(now - 30 * DAY).toISOString();
  const d7 = now - 7 * DAY;

  const [users, rlogs, mlogs, quotes, quiz, books, mangasCount, feedback, r90, m90] = await Promise.all([
    listAuthUsers(db),
    fetchAllRows<{ user_id: string; created_at: string; pages_read: number | null; book_id: string }>((a, b) =>
      db.from("reading_logs").select("user_id, created_at, pages_read, book_id").gte("created_at", d30).range(a, b)),
    fetchAllRows<{ user_id: string; created_at: string; amount: number | null; manga_id: number }>((a, b) =>
      db.from("manga_logs").select("user_id, created_at, amount, manga_id").gte("created_at", d30).range(a, b)),
    db.from("book_quotes").select("id", { count: "exact", head: true }).gte("created_at", d30),
    db.from("book_quiz_answers").select("id", { count: "exact", head: true }).gte("answered_at", d30),
    fetchAllRows<{ id: string; title: string; author: string; genre: string | null; cover_url: string | null }>((a, b) =>
      db.from("books").select("id, title, author, genre, cover_url").range(a, b)),
    db.from("mangas").select("id", { count: "exact", head: true }),
    db.from("user_feedback").select("id, status"),
    fetchAllRows<{ created_at: string }>((a, b) => db.from("reading_logs").select("created_at").range(a, b)),
    fetchAllRows<{ created_at: string }>((a, b) => db.from("manga_logs").select("created_at").range(a, b)),
  ]);

  // Activité par jour (30 jours) : membres actifs distincts
  const days: { day: string; active: number; sessions: number; mangaLogs: number }[] = [];
  const activeByDay = new Map<string, Set<string>>();
  const sessionsByDay = new Map<string, number>();
  const mangaByDay = new Map<string, number>();
  for (const r of rlogs) {
    const k = dayKey(r.created_at);
    (activeByDay.get(k) ?? activeByDay.set(k, new Set()).get(k)!).add(r.user_id);
    sessionsByDay.set(k, (sessionsByDay.get(k) ?? 0) + 1);
  }
  for (const r of mlogs) {
    const k = dayKey(r.created_at);
    (activeByDay.get(k) ?? activeByDay.set(k, new Set()).get(k)!).add(r.user_id);
    mangaByDay.set(k, (mangaByDay.get(k) ?? 0) + 1);
  }
  for (let i = 29; i >= 0; i--) {
    const k = dayKey(new Date(now - i * DAY).toISOString());
    days.push({ day: k, active: activeByDay.get(k)?.size ?? 0, sessions: sessionsByDay.get(k) ?? 0, mangaLogs: mangaByDay.get(k) ?? 0 });
  }

  const active30 = new Set([...rlogs, ...mlogs].map((r) => r.user_id));
  const active7 = new Set([...rlogs, ...mlogs].filter((r) => Date.parse(r.created_at) >= d7).map((r) => r.user_id));

  // Livres les plus lus sur 30 jours (nombre de lecteurs distincts)
  const bookById = new Map(books.map((b) => [b.id, b]));
  const readers = new Map<string, { title: string; author: string; cover: string | null; users: Set<string>; sessions: number }>();
  for (const r of rlogs) {
    const b = bookById.get(r.book_id);
    if (!b) continue;
    const key = `${b.title.toLowerCase().trim()}|${(b.author ?? "").toLowerCase().trim()}`;
    const e = readers.get(key) ?? { title: b.title, author: b.author, cover: b.cover_url, users: new Set<string>(), sessions: 0 };
    e.users.add(r.user_id);
    e.sessions++;
    if (!e.cover && b.cover_url) e.cover = b.cover_url;
    readers.set(key, e);
  }
  const topBooks = [...readers.values()]
    .sort((a, b) => b.users.size - a.users.size || b.sessions - a.sessions)
    .slice(0, 6)
    .map((e) => ({ title: e.title, author: e.author, cover: e.cover, readers: e.users.size, sessions: e.sessions }));

  const fb = (feedback.data ?? []) as { status: string | null }[];

  return NextResponse.json({
    users: {
      total: users.length,
      new7: users.filter((u) => Date.parse(u.created_at) >= d7).length,
      new30: users.filter((u) => Date.parse(u.created_at) >= now - 30 * DAY).length,
      active7: active7.size,
      active30: active30.size,
      signedIn7: users.filter((u) => u.last_sign_in_at && Date.parse(u.last_sign_in_at) >= d7).length,
    },
    activity30: {
      sessions: rlogs.length,
      pages: rlogs.reduce((s, r) => s + Math.max(0, r.pages_read ?? 0), 0),
      mangaLogs: mlogs.length,
      chapters: mlogs.reduce((s, r) => s + Math.max(0, r.amount ?? 0), 0),
      quotes: quotes.count ?? 0,
      quizAnswers: quiz.count ?? 0,
    },
    days,
    rhythm: { books: rhythm(r90.map((r) => r.created_at)), manga: rhythm(m90.map((r) => r.created_at)) },
    topBooks,
    catalogue: {
      books: books.length,
      mangas: mangasCount.count ?? 0,
      noGenre: books.filter((b) => !b.genre?.trim()).length,
      noCover: books.filter((b) => !b.cover_url?.trim()).length,
    },
    feedbackOpen: fb.filter((f) => !f.status || !["done", "discarded", "closed", "resolved", "traite", "traité"].includes(f.status)).length,
  });
}
