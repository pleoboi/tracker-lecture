import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, fetchAllRows, listAuthUsers } from "../../../../lib/adminAuth.server";
import { BADGE_DEFS } from "../../../../lib/badges";
import { MANGA_BADGE_DEFS } from "../../../../lib/mangaBadges";
import { sendPushToUser } from "../../../../lib/push.server";
import { badgeProgress } from "../../../../lib/badgeProgress.server";
import { rhythm } from "../../../../lib/adminStats";

export const dynamic = "force-dynamic";

const badgeName = (id: string) => BADGE_DEFS.find((b) => b.id === id)?.name ?? MANGA_BADGE_DEFS.find((b) => b.id === id)?.name ?? id;

/** Liste des membres (sans ?id) ou fiche détaillée d'un membre (?id=...). */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const { db } = auth;
  const id = req.nextUrl.searchParams.get("id");

  if (!id) {
    const [authUsers, profiles, books, rlogs, mlogs, badges] = await Promise.all([
      listAuthUsers(db),
      fetchAllRows<{ id: string; display_name: string | null; avatar_url: string | null; is_private: boolean | null }>((a, b) => db.from("user_profiles").select("id, display_name, avatar_url, is_private").range(a, b)),
      fetchAllRows<{ user_id: string; status: string; date_read: string | null }>((a, b) => db.from("books").select("user_id, status, date_read").range(a, b)),
      fetchAllRows<{ user_id: string; created_at: string }>((a, b) => db.from("reading_logs").select("user_id, created_at").range(a, b)),
      fetchAllRows<{ user_id: string; created_at: string }>((a, b) => db.from("manga_logs").select("user_id, created_at").range(a, b)),
      fetchAllRows<{ user_id: string }>((a, b) => db.from("user_badges").select("user_id").range(a, b)),
    ]);
    const prof = new Map(profiles.map((p) => [p.id, p]));
    const count = <T extends { user_id: string }>(rows: T[], pred: (r: T) => boolean = () => true) => {
      const m = new Map<string, number>();
      for (const r of rows) if (pred(r)) m.set(r.user_id, (m.get(r.user_id) ?? 0) + 1);
      return m;
    };
    const nBooks = count(books), nRead = count(books, (b) => b.status === "completed"), year = String(new Date().getFullYear()), nYear = count(books, (b) => b.status === "completed" && (b.date_read ?? "").startsWith(year)), nSess = count(rlogs), nManga = count(mlogs), nBadges = count(badges);
    const last = new Map<string, string>();
    for (const r of [...rlogs, ...mlogs]) if ((last.get(r.user_id) ?? "") < r.created_at) last.set(r.user_id, r.created_at);

    const users = authUsers.map((u) => ({
      id: u.id,
      name: prof.get(u.id)?.display_name || "Sans nom",
      avatar: prof.get(u.id)?.avatar_url ?? null,
      isPrivate: !!prof.get(u.id)?.is_private,
      createdAt: u.created_at,
      lastSignIn: u.last_sign_in_at ?? null,
      lastActivity: last.get(u.id) ?? null,
      books: nBooks.get(u.id) ?? 0,
      read: nRead.get(u.id) ?? 0,
      readYear: nYear.get(u.id) ?? 0,
      sessions: nSess.get(u.id) ?? 0,
      mangaLogs: nManga.get(u.id) ?? 0,
      badges: nBadges.get(u.id) ?? 0,
    }));
    users.sort((a, b) => (b.lastActivity ?? "").localeCompare(a.lastActivity ?? ""));
    return NextResponse.json({ users });
  }

  const [{ data: u }, { data: p }, books, rlogs, mangas, mlogs, { data: badges }, { count: followers }, { count: following }, { count: quotes }] = await Promise.all([
    db.auth.admin.getUserById(id),
    db.from("user_profiles").select("display_name, avatar_url, bio, is_private, created_at").eq("id", id).maybeSingle(),
    fetchAllRows<{ title: string; author: string; status: string; genre: string | null; date_read: string | null; pages: number | null }>((a, b) => db.from("books").select("title, author, status, genre, date_read, pages").eq("user_id", id).range(a, b)),
    fetchAllRows<{ created_at: string; pages_read: number | null }>((a, b) => db.from("reading_logs").select("created_at, pages_read").eq("user_id", id).range(a, b)),
    fetchAllRows<{ title: string; status: string; current_chapter: number | null }>((a, b) => db.from("mangas").select("title, status, current_chapter").eq("user_id", id).range(a, b)),
    fetchAllRows<{ created_at: string; amount: number | null }>((a, b) => db.from("manga_logs").select("created_at, amount").eq("user_id", id).range(a, b)),
    db.from("user_badges").select("badge_id, unlocked_at").eq("user_id", id).order("unlocked_at", { ascending: false }),
    db.from("user_follows").select("id", { count: "exact", head: true }).eq("following_id", id),
    db.from("user_follows").select("id", { count: "exact", head: true }).eq("follower_id", id),
    db.from("book_quotes").select("id", { count: "exact", head: true }).eq("user_id", id),
  ]);

  const progress = await badgeProgress(db, id);

  // Activité des 12 dernières semaines (sessions livres + logs manga)
  const weeks = Array.from({ length: 12 }, (_, i) => ({ start: Date.now() - (12 - i) * 7 * 86_400_000, n: 0 }));
  for (const r of [...rlogs, ...mlogs]) {
    const t = Date.parse(r.created_at);
    const w = weeks.findIndex((wk) => t >= wk.start && t < wk.start + 7 * 86_400_000);
    if (w >= 0) weeks[w].n++;
  }

  return NextResponse.json({
    user: {
      id,
      name: (p as { display_name?: string } | null)?.display_name || "Sans nom",
      avatar: (p as { avatar_url?: string } | null)?.avatar_url ?? null,
      bio: (p as { bio?: string } | null)?.bio ?? null,
      isPrivate: !!(p as { is_private?: boolean } | null)?.is_private,
      email: u.user?.email ?? null,
      provider: u.user?.app_metadata?.provider ?? null,
      createdAt: u.user?.created_at ?? null,
      lastSignIn: u.user?.last_sign_in_at ?? null,
    },
    stats: {
      books: books.length,
      read: books.filter((b) => b.status === "completed").length,
      readYear: books.filter((b) => b.status === "completed" && (b.date_read ?? "").startsWith(String(new Date().getFullYear()))).length,
      reading: books.filter((b) => b.status === "reading").length,
      sessions: rlogs.length,
      pages: rlogs.reduce((s, r) => s + Math.max(0, r.pages_read ?? 0), 0),
      mangas: mangas.length,
      mangaLogs: mlogs.length,
      chapters: mlogs.reduce((s, r) => s + Math.max(0, r.amount ?? 0), 0),
      followers: followers ?? 0,
      following: following ?? 0,
      quotes: quotes ?? 0,
    },
    weeks: weeks.map((w) => ({ start: new Date(w.start).toISOString().slice(0, 10), n: w.n })),
    reading: books.filter((b) => b.status === "reading").slice(0, 8).map((b) => ({ title: b.title, author: b.author })),
    noGenre: books.filter((b) => !b.genre?.trim()).map((b) => b.title).slice(0, 20),
    rhythm: rhythm([...rlogs, ...mlogs].map((r) => r.created_at)),
    progress: progress.filter((p) => !p.owned),
    badges: ((badges ?? []) as { badge_id: string; unlocked_at: string }[]).map((b) => ({ id: b.badge_id, name: badgeName(b.badge_id), at: b.unlocked_at })),
  });
}

/** Décerne un badge à la main (badge oublié), avec notification au membre. */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const { db } = auth;
  const { userId, badgeId, notify, catchUp } = (await req.json().catch(() => ({}))) as { userId?: string; badgeId?: string; notify?: boolean; catchUp?: boolean };

  // Rattrapage : attribue tous les badges dont l'objectif est atteint mais qui n'ont pas été débloqués
  if (userId && catchUp) {
    const due = (await badgeProgress(db, userId)).filter((p) => p.reached && !p.owned);
    if (!due.length) return NextResponse.json({ ok: true, awarded: [] });
    const { error } = await db.from("user_badges").upsert(due.map((p) => ({ user_id: userId, badge_id: p.id })), { onConflict: "user_id,badge_id", ignoreDuplicates: true });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const body = due.length === 1 ? `Nouveau badge débloqué : ${due[0].name}` : `${due.length} nouveaux badges débloqués !`;
    await sendPushToUser(userId, { title: "Swena", body, url: `/membre/${userId}` }, "badges").catch(() => {});
    return NextResponse.json({ ok: true, awarded: due.map((p) => p.name) });
  }

  const known = BADGE_DEFS.some((b) => b.id === badgeId) || MANGA_BADGE_DEFS.some((b) => b.id === badgeId);
  if (!userId || !badgeId || !known) return NextResponse.json({ error: "Badge inconnu" }, { status: 400 });
  const { error } = await db.from("user_badges").upsert({ user_id: userId, badge_id: badgeId }, { onConflict: "user_id,badge_id", ignoreDuplicates: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (notify !== false) {
    await sendPushToUser(userId, { title: "Swena", body: `Nouveau badge débloqué : ${badgeName(badgeId)}`, url: `/membre/${userId}` }, "badges").catch(() => {});
  }
  return NextResponse.json({ ok: true });
}

/** Retire un badge attribué par erreur. */
export async function DELETE(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const { db } = auth;
  const { userId, badgeId } = (await req.json().catch(() => ({}))) as { userId?: string; badgeId?: string };
  if (!userId || !badgeId) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  const { error } = await db.from("user_badges").delete().eq("user_id", userId).eq("badge_id", badgeId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
