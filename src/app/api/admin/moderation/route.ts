import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireAdmin, fetchAllRows } from "../../../../lib/adminAuth.server";
import { findFlags, type Flag } from "../../../../lib/moderation";

export const dynamic = "force-dynamic";

/**
 * Textes publiés par les membres (hors messages privés) : soit la table est supprimée ligne par ligne,
 * soit seul le champ texte est vidé (notes d'une session, avis d'un livre…).
 */
const TEXT_SOURCES = {
  quote: { table: "book_quotes", col: "body", date: "created_at", label: "Citation", mode: "row", ctx: "book_title" },
  club: { table: "book_club_messages", col: "content", date: "created_at", label: "Message de club", mode: "row", ctx: null },
  session_comment: { table: "session_comments", col: "content", date: "created_at", label: "Commentaire de session", mode: "row", ctx: null },
  review_comment: { table: "review_comments", col: "content", date: "created_at", label: "Commentaire d'avis", mode: "row", ctx: null },
  session_note: { table: "reading_logs", col: "session_notes", date: "created_at", label: "Note de session", mode: "field", ctx: null },
  review: { table: "books", col: "notes", date: "created_at", label: "Avis sur un livre", mode: "field", ctx: "title" },
  manga_log_note: { table: "manga_logs", col: "notes", date: "created_at", label: "Note de log manga", mode: "field", ctx: null },
  manga_review: { table: "mangas", col: "notes", date: "created_at", label: "Avis sur un manga", mode: "field", ctx: "title" },
} as const;

const PHOTO_SOURCES = {
  session_photo: { table: "reading_logs", col: "session_photo_url", date: "created_at", label: "Photo de session" },
  panel: { table: "manga_logs", col: "panel_url", date: "created_at", label: "Planche manga" },
  avatar: { table: "user_profiles", col: "avatar_url", date: "created_at", label: "Photo de profil" },
  banner: { table: "user_profiles", col: "banner_url", date: "created_at", label: "Bannière" },
  manga_avatar: { table: "user_profiles", col: "manga_avatar_url", date: "created_at", label: "Photo de profil manga" },
  manga_banner: { table: "user_profiles", col: "manga_banner_url", date: "created_at", label: "Bannière manga" },
  club_cover: { table: "book_clubs", col: "cover_url", date: "created_at", label: "Couverture de club" },
} as const;

type TextKey = keyof typeof TEXT_SOURCES;
type PhotoKey = keyof typeof PHOTO_SOURCES;
type AnyRow = Record<string, unknown> & { id: string | number; created_at: string };

const stripHtml = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

async function names(db: SupabaseClient, ids: string[]) {
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return new Map<string, string>();
  const { data } = await db.from("user_profiles").select("id, display_name").in("id", uniq);
  return new Map(((data ?? []) as { id: string; display_name: string | null }[]).map((p) => [p.id, p.display_name || "Membre"]));
}

const userCol = (table: string) => (table === "user_profiles" ? "id" : table === "book_clubs" ? "created_by" : "user_id");

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const { db } = auth;
  const kind = req.nextUrl.searchParams.get("kind") ?? "texts";

  if (kind === "feedback") {
    const { data } = await db.from("user_feedback").select("id, user_id, kind, message, page, images, status, created_at").order("created_at", { ascending: false }).limit(200);
    const rows = (data ?? []) as { user_id: string }[];
    const nm = await names(db, rows.map((r) => r.user_id));
    return NextResponse.json({ items: rows.map((r) => ({ ...r, user: nm.get(r.user_id) ?? "Membre" })) });
  }

  if (kind === "photos") {
    const items: { source: PhotoKey; label: string; id: string | number; url: string; userId: string; at: string; spoiler?: boolean }[] = [];
    await Promise.all((Object.keys(PHOTO_SOURCES) as PhotoKey[]).map(async (k) => {
      const s = PHOTO_SOURCES[k];
      const uc = userCol(s.table);
      const extra = k === "panel" ? ", panel_spoiler" : "";
      const rows = await fetchAllRows<AnyRow>((a, b) => db.from(s.table).select(`id, ${s.col}, ${s.date}, ${uc}${extra}`).not(s.col, "is", null).neq(s.col, "").order(s.date, { ascending: false }).range(a, b));
      for (const r of rows) items.push({ source: k, label: s.label, id: r.id, url: String(r[s.col]), userId: String(r[uc] ?? ""), at: String(r[s.date] ?? ""), ...(k === "panel" ? { spoiler: !!r.panel_spoiler } : {}) });
    }));
    items.sort((a, b) => b.at.localeCompare(a.at));
    const nm = await names(db, items.map((i) => i.userId));
    return NextResponse.json({ items: items.slice(0, 400).map((i) => ({ ...i, user: nm.get(i.userId) ?? "Membre" })) });
  }

  // Textes : tout ce qui est publié, avec les termes problématiques repérés
  const items: { source: TextKey; label: string; id: string | number; text: string; userId: string; at: string; context: string | null; flags: Flag[] }[] = [];
  await Promise.all((Object.keys(TEXT_SOURCES) as TextKey[]).map(async (k) => {
    const s = TEXT_SOURCES[k];
    const cols = `id, ${s.col}, ${s.date}, user_id${s.ctx ? `, ${s.ctx}` : ""}`;
    const rows = await fetchAllRows<AnyRow>((a, b) => db.from(s.table).select(cols).not(s.col, "is", null).neq(s.col, "").order(s.date, { ascending: false }).range(a, b));
    for (const r of rows) {
      const text = stripHtml(String(r[s.col] ?? ""));
      if (!text) continue;
      items.push({ source: k, label: s.label, id: r.id, text, userId: String(r.user_id ?? ""), at: String(r[s.date] ?? ""), context: s.ctx ? String(r[s.ctx] ?? "") || null : null, flags: findFlags(text) });
    }
  }));
  items.sort((a, b) => (b.flags.length ? 1 : 0) - (a.flags.length ? 1 : 0) || b.at.localeCompare(a.at));
  const flagged = items.filter((i) => i.flags.length);
  const recent = items.filter((i) => !i.flags.length).slice(0, 150);
  const nm = await names(db, [...flagged, ...recent].map((i) => i.userId));
  const withName = (i: (typeof items)[number]) => ({ ...i, user: nm.get(i.userId) ?? "Membre" });
  return NextResponse.json({ flagged: flagged.map(withName), recent: recent.map(withName) });
}

/** Retire un fichier de Supabase Storage s'il vient de notre projet. */
async function removeStored(db: SupabaseClient, url: string) {
  const m = url.match(/\/storage\/v1\/object\/public\/([^/]+)\/([^?#]+)/);
  if (!m || !url.startsWith(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "--")) return;
  await db.storage.from(m[1]).remove([decodeURIComponent(m[2])]);
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const { db } = auth;
  const { source, id } = (await req.json().catch(() => ({}))) as { source?: string; id?: string | number };
  if (!source || id === undefined || id === null) return NextResponse.json({ error: "Élément manquant" }, { status: 400 });

  if (source in TEXT_SOURCES) {
    const s = TEXT_SOURCES[source as TextKey];
    const q = s.mode === "row" ? db.from(s.table).delete().eq("id", id) : db.from(s.table).update({ [s.col]: null }).eq("id", id);
    const { error } = await q;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (source in PHOTO_SOURCES) {
    const s = PHOTO_SOURCES[source as PhotoKey];
    const { data } = await db.from(s.table).select(s.col).eq("id", id).maybeSingle();
    const url = (data as Record<string, string | null> | null)?.[s.col] ?? null;
    const patch: Record<string, unknown> = { [s.col]: null };
    if (source === "panel") patch.panel_spoiler = false;
    const { error } = await db.from(s.table).update(patch).eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (url) await removeStored(db, url).catch(() => {});
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Source inconnue" }, { status: 400 });
}

/** Retours des membres : marquer comme traité (ou rouvrir). */
export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const { db } = auth;
  const { id, status } = (await req.json().catch(() => ({}))) as { id?: string; status?: string };
  if (!id || !status || !["new", "done"].includes(status)) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  const { error } = await db.from("user_feedback").update({ status }).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
