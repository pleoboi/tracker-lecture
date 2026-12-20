import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "../../../../lib/adminAuth.server";

export const dynamic = "force-dynamic";


export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const { db } = auth;
  const { query } = (await req.json()) as { query?: string };

  // 600 était en dessous du nombre réel de livres en base (951 et ça grandit) —
  // les livres qui triaient après le 600e par titre n'apparaissaient jamais,
  // récemment importés ou non.
  let dbQuery = db
    .from("books")
    .select("id, title, author, isbn13, cover_url, status, user_id, import_source")
    .order("title")
    .limit(5000);

  if (query?.trim()) {
    dbQuery = dbQuery.ilike("title", `%${query.trim()}%`);
  }

  const { data, error } = await dbQuery;

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Enrichir avec le display_name de l'utilisateur
  const userIds = [...new Set((data ?? []).map((b: { user_id: string }) => b.user_id))];
  const { data: profiles } = await db
    .from("user_profiles")
    .select("id, display_name")
    .in("id", userIds);

  const nameMap = new Map((profiles ?? []).map((p: { id: string; display_name: string }) => [p.id, p.display_name]));

  const books = (data ?? []).map((b: { id: string; title: string; author: string; isbn13: string | null; cover_url: string | null; status: string; user_id: string; import_source: string | null }) => ({
    ...b,
    member_name: nameMap.get(b.user_id) ?? "Inconnu",
  }));

  return NextResponse.json({ books });
}
