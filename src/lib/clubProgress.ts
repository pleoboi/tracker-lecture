import { supabase } from "./supabase";

// Avancée de chaque membre dans le livre du club (« J'ai lu le chapitre 3 »).
// Elle débloque les salons des chapitres lus, pour éviter les spoilers.
// Table book_club_progress ; tant qu'elle n'existe pas en base, l'avancée est
// gardée sur l'appareil (localStorage) pour que le bouton fonctionne quand même.

const lsKey = (clubBookId: string, userId: string) => `club_progress_${clubBookId}_${userId}`;

function localGet(clubBookId: string, userId: string): number {
  if (typeof window === "undefined") return 0;
  return Number(localStorage.getItem(lsKey(clubBookId, userId)) ?? 0) || 0;
}

/** Avancée de tous les membres pour un livre (user_id → chapitres lus). */
export async function loadClubProgress(clubBookId: string, userId: string): Promise<Map<string, number>> {
  const { data, error } = await supabase
    .from("book_club_progress")
    .select("user_id, chapters_read")
    .eq("club_book_id", clubBookId);
  const map = new Map<string, number>();
  if (!error) for (const r of (data ?? []) as { user_id: string; chapters_read: number }[]) map.set(r.user_id, r.chapters_read);
  // Repli local (table absente) ou avancée locale plus récente que la base.
  const local = localGet(clubBookId, userId);
  if (local > (map.get(userId) ?? 0)) map.set(userId, local);
  return map;
}

export async function saveMyProgress(clubId: string, clubBookId: string, userId: string, chapters: number): Promise<void> {
  const n = Math.max(0, Math.floor(chapters));
  if (typeof window !== "undefined") localStorage.setItem(lsKey(clubBookId, userId), String(n));
  await supabase
    .from("book_club_progress")
    .upsert(
      { club_book_id: clubBookId, club_id: clubId, user_id: userId, chapters_read: n, updated_at: new Date().toISOString() },
      { onConflict: "club_book_id,user_id" },
    );
}

/** Un salon de chapitre est ouvert quand on a lu ce chapitre. Les autres salons sont toujours ouverts. */
export function roomUnlocked(room: { type: string; chapter_number: number | null }, chaptersRead: number): boolean {
  return room.type !== "chapter" || room.chapter_number == null || room.chapter_number <= chaptersRead;
}

/**
 * Salons de chapitre encore verrouillés pour moi, sur un ensemble de clubs (pour ne pas
 * compter leurs messages comme non lus : on ne peut pas les ouvrir).
 */
export async function lockedRoomIds(clubIds: string[], userId: string): Promise<Set<string>> {
  const locked = new Set<string>();
  if (!clubIds.length) return locked;
  const [{ data: books }, { data: rooms }] = await Promise.all([
    supabase.from("book_club_books").select("id, club_id, total_chapters").in("club_id", clubIds).eq("is_current", true),
    supabase.from("book_club_rooms").select("id, club_id, type, chapter_number").in("club_id", clubIds).eq("type", "chapter"),
  ]);
  const current = ((books ?? []) as { id: string; club_id: string; total_chapters: number | null }[]).filter((b) => b.total_chapters);
  if (!current.length) return locked;
  const { data: prog, error } = await supabase
    .from("book_club_progress")
    .select("club_book_id, chapters_read")
    .eq("user_id", userId)
    .in("club_book_id", current.map((b) => b.id));
  const read = new Map<string, number>();
  if (!error) for (const p of (prog ?? []) as { club_book_id: string; chapters_read: number }[]) read.set(p.club_book_id, p.chapters_read);
  const byClub = new Map(current.map((b) => [b.club_id, Math.max(read.get(b.id) ?? 0, localGet(b.id, userId))]));
  for (const r of (rooms ?? []) as { id: string; club_id: string; type: string; chapter_number: number | null }[]) {
    const n = byClub.get(r.club_id);
    if (n != null && !roomUnlocked(r, n)) locked.add(r.id);
  }
  return locked;
}
