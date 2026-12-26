import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, fetchAllRows } from "../../../../lib/adminAuth.server";
import { CANONICAL_GENRES } from "../../../../lib/genres";

export const dynamic = "force-dynamic";

type Row = { id: number; title: string; author: string | null; genre: string | null; cover_url: string | null; user_id: string; isbn13: string | null };

/**
 * Couverture probablement de mauvaise qualité, d'après son adresse : miniatures Google Books,
 * petites tailles Open Library ou Amazon, lien non sécurisé.
 */
function weakCoverReason(url: string): string | null {
  const u = url.toLowerCase();
  if (u.startsWith("http://")) return "Lien non sécurisé";
  if (u.includes("books.google") && (/[?&]zoom=(0|1)\b/.test(u) || u.includes("edge=curl"))) return "Miniature Google Books";
  if (u.includes("covers.openlibrary.org") && /-s\.jpg/.test(u)) return "Petite image Open Library";
  const amz = u.match(/\._(?:sx|sy|ss|ac_ux|ac_uy)(\d+)_/);
  if (amz && Number(amz[1]) < 250) return "Petite image Amazon";
  return null;
}

/** Livres du catalogue regroupés par titre + auteur (une ligne par livre, toutes ses copies). */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const { db } = auth;

  const rows = await fetchAllRows<Row>((a, b) => db.from("books").select("id, title, author, genre, cover_url, user_id, isbn13").order("title").range(a, b));
  const groups = new Map<string, { key: string; title: string; author: string; ids: number[]; members: Set<string>; genre: string; covers: Set<string>; bare: number; isbn: string | null }>();
  for (const r of rows) {
    const key = `${r.title.toLowerCase().trim()}|${(r.author ?? "").toLowerCase().trim()}`;
    const g = groups.get(key) ?? { key, title: r.title, author: r.author ?? "", ids: [], members: new Set<string>(), genre: "", covers: new Set<string>(), bare: 0, isbn: null };
    g.ids.push(r.id);
    g.members.add(r.user_id);
    if (!g.genre && r.genre?.trim()) g.genre = r.genre.trim();
    if (r.cover_url?.trim()) g.covers.add(r.cover_url.trim());
    else g.bare++;
    if (!g.isbn && r.isbn13) g.isbn = r.isbn13;
    groups.set(key, g);
  }

  const books = [...groups.values()].map((g) => {
    const cover = [...g.covers][0] ?? null;
    return {
      key: g.key,
      title: g.title,
      author: g.author,
      ids: g.ids,
      members: g.members.size,
      genre: g.genre,
      cover,
      // Copies sans couverture alors qu'une autre copie en a une
      missingOnSome: g.covers.size > 0 && g.bare > 0,
      weak: cover ? weakCoverReason(cover) : null,
      isbn: g.isbn,
    };
  });

  return NextResponse.json({ books });
}

/** Corrige un livre sur toutes ses copies : genre et/ou couverture. */
export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ("error" in auth) return auth.error;
  const { db } = auth;
  const body = (await req.json().catch(() => ({}))) as { ids?: (number | string)[]; genre?: string; cover_url?: string | null };
  // books.id est un nombre (bigint) : n'accepter que du texte rejetait toutes les corrections
  const ids = (body.ids ?? []).map(Number).filter((x) => Number.isInteger(x) && x > 0);
  if (!ids.length) return NextResponse.json({ error: "Aucun livre" }, { status: 400 });

  const patch: Record<string, string | null> = {};
  if (typeof body.genre === "string") {
    // Choix fait à la main : appliqué tel quel (genres connus seulement, sans doublon). Pas de
    // normalizeGenres ici : il rajoutait « Fiction » / « Roman » que l'admin venait de retirer.
    const g = [...new Set(body.genre.split(",").map((x) => x.trim()).filter((x) => (CANONICAL_GENRES as readonly string[]).includes(x)))].join(", ");
    if (!g) return NextResponse.json({ error: "Genre vide" }, { status: 400 });
    patch.genre = g;
  }
  if (body.cover_url !== undefined) {
    const c = body.cover_url?.trim() || null;
    if (c && !/^https:\/\//i.test(c)) return NextResponse.json({ error: "La couverture doit être un lien https" }, { status: 400 });
    patch.cover_url = c;
  }
  if (!Object.keys(patch).length) return NextResponse.json({ error: "Rien à modifier" }, { status: 400 });

  // On relit les lignes modifiées : zéro ligne = rien d'enregistré, à signaler plutôt qu'à passer sous silence
  const { data, error } = await db.from("books").update(patch).in("id", ids).select("id");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data?.length) return NextResponse.json({ error: "Aucun livre modifié" }, { status: 404 });
  return NextResponse.json({ ok: true, updated: data.length, ...patch });
}
