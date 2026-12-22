import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "../../../../lib/adminAuth.server";

export const dynamic = "force-dynamic";

type Row = { id: number; user_id: string; kind: string; message: string; page: string | null; user_agent: string | null; images: string[] | null; status: string | null; created_at: string };

/** Suggestions, idées et bugs envoyés par les membres, du plus récent au plus ancien (captures signées pour l'affichage). */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const { db } = auth;

  const { data, error } = await db
    .from("user_feedback")
    .select("id, user_id, kind, message, page, user_agent, images, status, created_at")
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const rows = (data ?? []) as Row[];
  const closed = (s: string | null) => s === "done" || s === "discarded";
  const open = rows.filter((r) => !closed(r.status)).length;
  if (req.nextUrl.searchParams.get("count")) return NextResponse.json({ open });

  const ids = [...new Set(rows.map((r) => r.user_id))];
  const { data: profs } = ids.length ? await db.from("user_profiles").select("id, display_name, avatar_url").in("id", ids) : { data: [] };
  const people = new Map(((profs ?? []) as { id: string; display_name: string | null; avatar_url: string | null }[]).map((p) => [p.id, p]));

  const items = await Promise.all(rows.map(async (r) => {
    const urls: string[] = [];
    for (const path of r.images ?? []) {
      if (/^https?:\/\//.test(path)) { urls.push(path); continue; }
      const { data: signed } = await db.storage.from("feedback").createSignedUrl(path, 3600);
      if (signed?.signedUrl) urls.push(signed.signedUrl);
    }
    const p = people.get(r.user_id);
    return { id: r.id, kind: r.kind, message: r.message, page: r.page, device: r.user_agent, status: r.status === "done" ? "done" : r.status === "discarded" ? "discarded" : "new", createdAt: r.created_at, user: p?.display_name || "Membre", avatar: p?.avatar_url ?? null, images: urls };
  }));
  return NextResponse.json({ items, open });
}

/** Marquer une suggestion comme traitée, la jeter (récupérable), ou la rouvrir. */
export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const { db } = auth;
  const { id, status } = (await req.json().catch(() => ({}))) as { id?: number; status?: string };
  if (id == null || !status || !["new", "done", "discarded"].includes(status)) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  const { error } = await db.from("user_feedback").update({ status }).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
