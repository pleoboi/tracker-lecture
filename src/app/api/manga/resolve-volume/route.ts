import { NextResponse } from "next/server";
import { createClient } from "../../../../lib/supabase-server";
import { adminSupabase } from "../../../../lib/push.server";
import { findLogCover, resolveMangadexId } from "../../../../lib/mangaReleases.server";

export const maxDuration = 60;

// Retrouve le tome en cours des séries lues par chapitres quand il n'est pas renseigné
// (série ajoutée directement au chapitre 5, par exemple) : c'est le tome qui contient le chapitre atteint.
export async function POST() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: rows } = await adminSupabase
    .from("mangas")
    .select("id, title, anilist_id, mangadex_id, current_chapter, current_volume")
    .eq("user_id", user.id)
    .eq("status", "reading")
    .gt("current_chapter", 0)
    .eq("current_volume", 0)
    .limit(10);

  let fixed = 0;
  await Promise.all(
    (rows ?? []).map(async (m) => {
      let mdId: string | null = m.mangadex_id;
      if (!mdId) {
        mdId = await resolveMangadexId(m.title, m.anilist_id);
        if (mdId) await adminSupabase.from("mangas").update({ mangadex_id: mdId }).eq("id", m.id);
      }
      if (!mdId) return;
      const { volume } = await findLogCover(mdId, "chapter", m.current_chapter, m.title).catch(() => ({ volume: null as number | null }));
      if (volume == null || volume <= 0) return;
      // Seulement si la progression n'a pas bougé entre-temps
      const { error } = await adminSupabase.from("mangas").update({ current_volume: volume }).eq("id", m.id).eq("current_chapter", m.current_chapter);
      if (!error) fixed++;
    })
  );
  return NextResponse.json({ checked: rows?.length ?? 0, fixed });
}
