import { supabase } from "./supabase";

/**
 * Relire un livre déjà lu : la lecture précédente (dates de début et de fin) est archivée
 * dans book_read_sessions, puis le livre repasse « en cours » à la page 0, commencé aujourd'hui.
 * La note, la review, les citations et l'historique des sessions de lecture sont conservés.
 */
export async function startReread(bookId: number, userId: string): Promise<boolean> {
  const { data: book, error } = await supabase
    .from("books")
    .select("id, date_started, date_read, status")
    .eq("id", bookId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !book) return false;
  const b = book as { id: number; date_started: string | null; date_read: string | null; status: string };

  // Archive la lecture terminée (si elle a une date de fin) pour la garder dans l'historique
  if (b.date_read) {
    const { error: e1 } = await supabase
      .from("book_read_sessions")
      .insert({ book_id: b.id, user_id: userId, date_started: b.date_started, date_read: b.date_read });
    if (e1) return false;
  }

  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const { error: e2 } = await supabase
    .from("books")
    .update({ status: "reading", progress: 0, date_started: today, date_read: null })
    .eq("id", b.id)
    .eq("user_id", userId);
  return !e2;
}
