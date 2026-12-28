import { NextRequest, NextResponse } from "next/server";
import { createClient } from "../../../../lib/supabase-server";
import { adminSupabase } from "../../../../lib/push.server";
import { normalizeGenres } from "../../../../lib/genres";
import { coreTitle, sameAuthor } from "../../../../lib/bookMatch";
import { hardcover, openLibrary } from "../../../../lib/bookSources.server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const GENERIC = new Set(["Roman", "Fiction", "Non-Fiction"]);
const split = (s: string | null | undefined) => (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const specific = (g: string[]) => g.filter((x) => !GENERIC.has(x));

/**
 * POST { bookId } : juste après l'ajout d'un livre, complète ses genres tout seul.
 * 1. Le même livre chez d'autres membres a déjà des genres plus complets : on les reprend.
 * 2. Sinon Hardcover (puis Open Library) : genres ajoutés à ceux déjà présents.
 * On n'écrit que si le livre y gagne des genres précis (jamais de genre retiré).
 */
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { bookId } = (await req.json().catch(() => ({}))) as { bookId?: number };
  if (!Number.isInteger(bookId)) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const { data: book } = await adminSupabase.from("books").select("id, user_id, title, author, isbn13, genre").eq("id", bookId!).single();
  if (!book || book.user_id !== user.id) return NextResponse.json({ genre: null });
  const current = split(book.genre);
  if (specific(current).length >= 2) return NextResponse.json({ genre: book.genre, changed: false });

  // 1. Le même livre chez les autres membres
  const core = coreTitle(book.title);
  const { data: others } = await adminSupabase.from("books").select("title, author, genre").neq("id", book.id).ilike("title", `%${book.title.replace(/[%_]/g, "").slice(0, 40)}%`).limit(40);
  const best = ((others ?? []) as { title: string; author: string | null; genre: string | null }[])
    .filter((o) => coreTitle(o.title) === core && sameAuthor(o.author, book.author))
    .map((o) => split(o.genre))
    .sort((a, b) => specific(b).length - specific(a).length)[0];
  let found: string[] = best && specific(best).length > specific(current).length ? best : [];

  // 2. Hardcover, puis Open Library
  if (!found.length) {
    const hc = await hardcover(book.title, book.author ?? "", book.isbn13 ?? "");
    const ol = !hc?.genre ? await openLibrary(book.title, book.author ?? "", book.isbn13 ?? "") : null;
    found = split(hc?.genre ?? ol?.genre);
  }
  if (!found.length) return NextResponse.json({ genre: book.genre, changed: false });

  const merged = split(normalizeGenres([...current, ...found]).genre);
  if (specific(merged).length <= specific(current).length) return NextResponse.json({ genre: book.genre, changed: false });
  const genre = merged.join(", ");
  await adminSupabase.from("books").update({ genre }).eq("id", book.id);
  return NextResponse.json({ genre, changed: true });
}
