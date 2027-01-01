import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

type Rating = { page_at: number; rating: number };
const MAX_BOOKS = 60;

/**
 * Notes données par des membres au fil de leur lecture (la courbe de la fiche livre).
 * `?livre=12` : une seule fiche, renvoie { ratings }. `?livres=12,34` : plusieurs, renvoie { byBook }.
 * La table n'est lisible que par son auteur : on passe donc par le serveur, qui vérifie
 * que le profil n'est pas privé (ou que les deux membres se suivent) et retire les notes des sessions privées.
 */
export async function GET(req: NextRequest) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const many = req.nextUrl.searchParams.get("livres");
  const ids = [...new Set((many ?? req.nextUrl.searchParams.get("livre") ?? "").split(",").map(Number))];
  if (!token) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!ids.length || ids.length > MAX_BOOKS || ids.some((n) => !Number.isSafeInteger(n) || n <= 0)) return NextResponse.json({ error: "Livre invalide" }, { status: 400 });
  const { data: { user } } = await db.auth.getUser(token);
  if (!user) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const fail = () => NextResponse.json({ error: "Lecture impossible" }, { status: 500 });

  const { data: books, error: bErr } = await db.from("books").select("id, user_id").in("id", ids);
  if (bErr) return fail();
  const owner = new Map(((books ?? []) as { id: number; user_id: string }[]).map((b) => [b.id, b.user_id]));
  const others = [...new Set(owner.values())].filter((u) => u !== user.id);

  const hiddenOwners = new Set<string>();
  if (others.length) {
    const { data: profs, error } = await db.from("user_profiles").select("id, is_private").in("id", others);
    if (error) return fail();
    const priv = ((profs ?? []) as { id: string; is_private: boolean | null }[]).filter((p) => p.is_private).map((p) => p.id);
    if (priv.length) {
      const [a, b] = await Promise.all([
        db.from("user_follows").select("following_id").eq("follower_id", user.id).in("following_id", priv),
        db.from("user_follows").select("follower_id").eq("following_id", user.id).in("follower_id", priv),
      ]);
      const iFollow = new Set(((a.data ?? []) as { following_id: string }[]).map((r) => r.following_id));
      const followMe = new Set(((b.data ?? []) as { follower_id: string }[]).map((r) => r.follower_id));
      priv.forEach((p) => { if (!iFollow.has(p) || !followMe.has(p)) hiddenOwners.add(p); });
    }
  }

  const visible = [...owner].filter(([, u]) => !hiddenOwners.has(u)).map(([id]) => id);
  const byBook: Record<number, Rating[]> = {};
  if (visible.length) {
    const [{ data: rows, error: rErr }, { data: priv, error: pErr }] = await Promise.all([
      db.from("book_ratings_history").select("book_id, user_id, page_at, rating").in("book_id", visible).not("page_at", "is", null).order("page_at", { ascending: true }),
      db.from("reading_logs").select("book_id, end_page").in("book_id", visible).eq("session_private", true),
    ]);
    if (rErr || pErr) return fail();
    const hidden = new Set(((priv ?? []) as { book_id: number; end_page: number }[]).map((p) => `${p.book_id}:${p.end_page}`));
    for (const r of (rows ?? []) as (Rating & { book_id: number; user_id: string })[]) {
      const u = owner.get(r.book_id);
      if (r.user_id !== u || (u !== user.id && hidden.has(`${r.book_id}:${r.page_at}`))) continue;
      (byBook[r.book_id] ??= []).push({ page_at: r.page_at, rating: r.rating });
    }
  }
  const headers = { "Cache-Control": "private, no-store" };
  return many ? NextResponse.json({ byBook }, { headers }) : NextResponse.json({ ratings: byBook[ids[0]] ?? [] }, { headers });
}
