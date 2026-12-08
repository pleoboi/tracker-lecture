import { supabase } from "./supabase";
import { tomeLabel } from "./series";

export type SagaBook = { id: number; title: string; author: string; cover_url: string | null; series_number: number | null };

const norm = (s: string) => (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const surnames = (a: string) => norm(a).split(" ").filter((w) => w.length > 2);
const sameAuthor = (a: string, b: string) => {
  const wa = surnames(a), wb = surnames(b);
  return !wa.length || !wb.length || wa.some((w) => wb.includes(w));
};

/** Tous les tomes d'une saga présents sur Swena, une seule fiche par livre, dans l'ordre. */
export async function fetchSaga(series: string, author: string, myId?: string): Promise<SagaBook[]> {
  const { data } = await supabase
    .from("books")
    .select("id, title, author, cover_url, series_number, user_id")
    .eq("series", series)
    .limit(400);
  const byKey = new Map<string, SagaBook & { mine: boolean }>();
  for (const b of (data ?? []) as (SagaBook & { user_id: string | null })[]) {
    if (!sameAuthor(author, b.author)) continue;
    const key = b.series_number != null ? `n${Number(b.series_number)}` : norm(b.title);
    const cur = byKey.get(key);
    const mine = b.user_id === myId;
    // on garde la fiche avec couverture, de préférence la sienne
    if (!cur || (!cur.cover_url && b.cover_url) || (mine && !cur.mine && (b.cover_url || !cur.cover_url))) {
      byKey.set(key, { id: b.id, title: b.title, author: b.author, cover_url: b.cover_url, series_number: b.series_number, mine });
    }
  }
  return [...byKey.values()].sort((a, b) => (a.series_number ?? 999) - (b.series_number ?? 999) || a.title.localeCompare(b.title));
}

export { tomeLabel };
