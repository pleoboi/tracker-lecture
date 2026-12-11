import { supabase } from "./supabase";

/**
 * Après l'ajout d'un livre : cherche s'il fait partie d'une saga et, si oui, renseigne la saga et le tome.
 * Sans saga trouvée, les champs restent vides. Silencieux : ne bloque ni ne fait jamais échouer l'ajout.
 */
export async function tagBookSeries(bookId: number, title: string, author?: string | null): Promise<void> {
  // Même moment, même silence : on garde aussi une copie de la couverture dans notre stockage
  fetch("/api/books/mirror-cover", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookId }) }).catch(() => null);
  try {
    const res = await fetch("/api/books/series", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, author: author ?? null }),
    });
    if (!res.ok) return;
    const d = (await res.json()) as { series?: string | null; number?: number | null };
    if (!d.series) return;
    await supabase.from("books").update({ series: d.series, series_number: d.number ?? null }).eq("id", bookId).is("series", null);
  } catch { /* sans conséquence */ }
}
