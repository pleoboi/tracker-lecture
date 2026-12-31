import { NextRequest, NextResponse } from "next/server";
import { createClient } from "../../../../lib/supabase-server";
import { adminSupabase } from "../../../../lib/push.server";
import { normalizeGenres } from "../../../../lib/genres";
import { findGenres, specificGenres as specific } from "../../../../lib/findGenres.server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const split = (s: string | null | undefined) => (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);

/**
 * POST { bookId } : juste après l'ajout d'un livre, complète ses genres tout seul.
 * Sources : le même livre chez les autres membres, Hardcover, Open Library, puis le résumé.
 * On n'écrit que si le livre y gagne des genres précis (jamais de genre retiré).
 */
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { bookId } = (await req.json().catch(() => ({}))) as { bookId?: number };
  if (!Number.isInteger(bookId)) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const { data: book } = await adminSupabase.from("books").select("id, user_id, title, author, isbn13, genre, summary, published_year").eq("id", bookId!).single();
  if (!book || book.user_id !== user.id) return NextResponse.json({ genre: null });
  const current = split(book.genre);
  if (specific(current).length >= 2) return NextResponse.json({ genre: book.genre, changed: false });

  const found = await findGenres({ title: book.title, author: book.author ?? "", isbn: book.isbn13, summary: book.summary, year: book.published_year, exceptId: book.id });
  if (!found.length) return NextResponse.json({ genre: book.genre, changed: false });

  const merged = split(normalizeGenres([...current, ...found]).genre);
  if (specific(merged).length <= specific(current).length) return NextResponse.json({ genre: book.genre, changed: false });
  const genre = merged.join(", ");
  await adminSupabase.from("books").update({ genre }).eq("id", book.id);
  return NextResponse.json({ genre, changed: true });
}
