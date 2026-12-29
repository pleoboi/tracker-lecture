import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

/**
 * Notes données par un membre au fil de sa lecture (la courbe de la fiche livre).
 * La table n'est lisible que par son auteur : on passe donc par le serveur, qui vérifie
 * que le profil n'est pas privé (ou que les deux membres se suivent) et retire les notes des sessions privées.
 */
export async function GET(req: NextRequest) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const bookId = Number(req.nextUrl.searchParams.get("livre"));
  if (!token) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!Number.isSafeInteger(bookId) || bookId <= 0) return NextResponse.json({ error: "Livre invalide" }, { status: 400 });
  const { data: { user } } = await db.auth.getUser(token);
  if (!user) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  const { data: book } = await db.from("books").select("user_id").eq("id", bookId).maybeSingle();
  const owner = (book as { user_id: string } | null)?.user_id;
  if (!owner) return NextResponse.json({ ratings: [] });

  if (owner !== user.id) {
    const { data: prof, error } = await db.from("user_profiles").select("is_private").eq("id", owner).maybeSingle();
    if (error) return NextResponse.json({ error: "Lecture impossible" }, { status: 500 });
    if ((prof as { is_private: boolean | null } | null)?.is_private) {
      const [a, b] = await Promise.all([
        db.from("user_follows").select("*", { count: "exact", head: true }).eq("follower_id", user.id).eq("following_id", owner),
        db.from("user_follows").select("*", { count: "exact", head: true }).eq("follower_id", owner).eq("following_id", user.id),
      ]);
      if (!a.count || !b.count) return NextResponse.json({ ratings: [] });
    }
  }

  const [{ data: rows, error: rErr }, { data: priv, error: pErr }] = await Promise.all([
    db.from("book_ratings_history").select("page_at, rating").eq("book_id", bookId).eq("user_id", owner).not("page_at", "is", null).order("page_at", { ascending: true }),
    db.from("reading_logs").select("end_page").eq("book_id", bookId).eq("user_id", owner).eq("session_private", true),
  ]);
  if (rErr || pErr) return NextResponse.json({ error: "Lecture impossible" }, { status: 500 });
  const hidden = owner === user.id ? new Set<number>() : new Set(((priv ?? []) as { end_page: number }[]).map((p) => p.end_page));
  const ratings = ((rows ?? []) as { page_at: number; rating: number }[]).filter((r) => !hidden.has(r.page_at));
  return NextResponse.json({ ratings }, { headers: { "Cache-Control": "private, no-store" } });
}
