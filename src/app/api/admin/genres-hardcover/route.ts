import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, fetchAllRows } from "../../../../lib/adminAuth.server";
import { CANONICAL_GENRES } from "../../../../lib/genres";
import proposals from "./proposals.json";

export const dynamic = "force-dynamic";

/** Proposition de genres (genres actuels + votes Hardcover), générée par scripts/books-hardcover.mjs. */
type Proposal = { key: string; title: string; author: string; ids: number[]; before: string; proposed: string | null; hcTitle: string; hcGenres: string[]; readers: number; hcCover: string | null; coverWhy: "missing" | "weak" | "other" | null };
const LIST = proposals as unknown as Proposal[];
const split = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
/** Mêmes genres, quel que soit l'ordre. */
const same = (a: string, b: string) => { const x = split(a), y = split(b); return x.length === y.length && x.every((g) => y.includes(g)); };

/** Propositions avec le genre actuel en base : à valider, ou déjà appliquées. */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const { db } = auth;
  const rows = await fetchAllRows<{ id: number; genre: string | null; cover_url: string | null }>((a, b) => db.from("books").select("id, genre, cover_url").order("id").range(a, b));
  const byId = new Map(rows.map((r) => [r.id, r]));
  // Livres gardés tels quels (« Garder l'actuel », ou choix identique aux genres actuels) :
  // enregistrés en base pour que la décision suive sur tous les appareils.
  const kept = await fetchAllRows<{ key: string }>((a, b) => db.from("admin_hc_decisions").select("key").eq("decision", "kept").order("key").range(a, b));
  const keptSet = new Set(kept.map((k) => k.key));
  const items = LIST.map((p) => {
    const live = p.ids.map((id) => byId.get(id)).filter((r): r is NonNullable<typeof r> => !!r);
    const current = live.map((r) => r.genre ?? "").find((g) => g.trim()) ?? "";
    return {
      ...p,
      ids: live.map((r) => r.id),
      current,
      cover: live.map((r) => r.cover_url).find(Boolean) ?? null,
      // Traité : genres proposés appliqués, ou genres modifiés à la main depuis la proposition
      applied: !!p.proposed && live.length > 0 && (live.every((r) => same(r.genre ?? "", p.proposed!)) || (current !== "" && !same(current, p.before))),
      kept: keptSet.has(p.key),
      coverApplied: !!p.hcCover && live.length > 0 && live.every((r) => r.cover_url === p.hcCover),
    };
  }).filter((p) => p.ids.length);
  return NextResponse.json({ items });
}

/**
 * Applique les propositions validées : { items: [{ key, genre? }] } pour les genres
 * (genre = proposition modifiée à la main), { covers: [key] } pour les couvertures Hardcover.
 */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const { db } = auth;
  const body = (await req.json().catch(() => ({}))) as { items?: { key: string; genre?: string }[]; covers?: string[]; keep?: string[]; unkeep?: string[] };
  if (body.keep?.length) {
    const { error } = await db.from("admin_hc_decisions").upsert(
      body.keep.map((key) => ({ key, decision: "kept", updated_at: new Date().toISOString() })),
      { onConflict: "key" },
    );
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (body.unkeep?.length) {
    const { error } = await db.from("admin_hc_decisions").delete().in("key", body.unkeep);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  const byKey = new Map(LIST.map((p) => [p.key, p]));
  // Regroupe par genre final pour limiter le nombre de requêtes
  const byGenre = new Map<string, number[]>();
  for (const it of body.items ?? []) {
    const p = byKey.get(it.key);
    if (!p) continue;
    // Choix fait à la main : appliqué tel quel (genres connus seulement), sans rien rajouter
    const g = typeof it.genre === "string"
      ? [...new Set(it.genre.split(",").map((x) => x.trim()).filter((x) => (CANONICAL_GENRES as readonly string[]).includes(x)))].join(", ")
      : (p.proposed ?? "").trim();
    if (!g) continue;
    byGenre.set(g, [...(byGenre.get(g) ?? []), ...p.ids]);
  }
  let updated = 0;
  for (const [genre, ids] of byGenre) {
    for (let i = 0; i < ids.length; i += 200) {
      const { error } = await db.from("books").update({ genre }).in("id", ids.slice(i, i + 200));
      if (error) return NextResponse.json({ error: error.message, updated }, { status: 500 });
      updated += ids.slice(i, i + 200).length;
    }
  }
  for (const key of body.covers ?? []) {
    const p = byKey.get(key);
    if (!p?.hcCover || !/^https:\/\/assets\.hardcover\.app\//.test(p.hcCover)) continue;
    const { error } = await db.from("books").update({ cover_url: p.hcCover }).in("id", p.ids);
    if (error) return NextResponse.json({ error: error.message, updated }, { status: 500 });
    updated += p.ids.length;
  }
  return NextResponse.json({ ok: true, updated });
}
