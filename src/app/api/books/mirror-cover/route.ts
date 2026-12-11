import { NextRequest, NextResponse } from "next/server";
import { createClient } from "../../../../lib/supabase-server";
import { adminSupabase } from "../../../../lib/push.server";
import { mirrorCover } from "../../../../lib/coverMirror.server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// POST { bookId } : copie la couverture du livre dans notre stockage et met la fiche à jour.
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { bookId } = (await req.json().catch(() => ({}))) as { bookId?: number };
  if (!Number.isInteger(bookId)) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const { data: book } = await adminSupabase.from("books").select("id, user_id, cover_url").eq("id", bookId!).single();
  if (!book || book.user_id !== user.id || !book.cover_url) return NextResponse.json({ cover: null });

  const mirrored = await mirrorCover(book.cover_url);
  if (!mirrored) return NextResponse.json({ cover: null });
  await adminSupabase.from("books").update({ cover_url: mirrored }).eq("id", book.id);
  return NextResponse.json({ cover: mirrored });
}
