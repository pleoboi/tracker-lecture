import type { SupabaseClient } from "@supabase/supabase-js";
import { BADGE_DEFS, BADGE_CUTOFF_DATE, getStatValue, type UserBadgeStats } from "./badges";
import { evaluateMangaBadges, type MangaBadgeInput } from "./mangaBadges";
import { fetchAllRows } from "./adminAuth.server";

export type BadgeProgress = {
  id: string;
  name: string;
  description: string;
  group: "Livres" | "Manga";
  value: number;
  target: number;
  unit: string;
  /** Badge déjà attribué en base. */
  owned: boolean;
  /** Objectif atteint d'après les données (même règle que l'attribution automatique). */
  reached: boolean;
};

/**
 * Progression de chaque badge chiffré d'un membre, calculée côté serveur avec les mêmes règles
 * que l'attribution automatique (api/badges/check pour les livres, evaluateMangaBadges pour le manga).
 * Les badges spéciaux (horaires, événements, genres précis…) n'ont pas de compteur : ils ne sont pas listés.
 */
export async function badgeProgress(db: SupabaseClient, userId: string): Promise<BadgeProgress[]> {
  const [logs, mangas, mlogs, owned] = await Promise.all([
    fetchAllRows<{ book_id: string; date: string; pages_read: number | null }>((a, b) =>
      db.from("reading_logs").select("book_id, date, pages_read").eq("user_id", userId).gte("date", BADGE_CUTOFF_DATE).range(a, b)),
    fetchAllRows<MangaBadgeInput["mangas"][number]>((a, b) => db.from("mangas").select("*").eq("user_id", userId).range(a, b)),
    fetchAllRows<MangaBadgeInput["logs"][number]>((a, b) => db.from("manga_logs").select("*").eq("user_id", userId).order("id").range(a, b)),
    fetchAllRows<{ badge_id: string }>((a, b) => db.from("user_badges").select("badge_id").eq("user_id", userId).range(a, b)),
  ]);
  const have = new Set(owned.map((r) => r.badge_id));

  // ── Livres : mêmes statistiques que la vérification automatique ──
  const ids = [...new Set(logs.map((r) => r.book_id))];
  const books: { genre: string | null; status: string; notes: string | null }[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db.from("books").select("genre, status, notes").eq("user_id", userId).in("id", ids.slice(i, i + 200));
    books.push(...((data ?? []) as typeof books));
  }
  const dates = [...new Set(logs.map((r) => r.date))].sort();
  let maxStreak = dates.length ? 1 : 0, streak = 1;
  for (let i = 1; i < dates.length; i++) {
    const d = Math.round((Date.parse(dates[i]) - Date.parse(dates[i - 1])) / 86_400_000);
    if (d === 1) { streak++; maxStreak = Math.max(maxStreak, streak); } else if (d > 1) streak = 1;
  }
  const genres = new Set<string>();
  for (const b of books) if (b.genre && b.status === "completed") b.genre.split(/[,;]+/).forEach((g) => g.trim() && genres.add(g.trim()));
  const stats: UserBadgeStats = {
    booksCompleted: books.filter((b) => b.status === "completed").length,
    uniqueGenres: genres.size,
    sessionsCount: logs.length,
    reviewsCount: books.filter((b) => b.notes?.trim()).length,
    totalPages: logs.reduce((s, r) => s + (r.pages_read ?? 0), 0),
    maxStreak,
    monthlySessionCount: 0,
    monthlyBooksCount: 0,
  };
  const UNIT: Record<string, string> = { volume: "livres", genre: "genres", sessions: "sessions", review: "avis", pages: "pages", streak: "jours" };
  const out: BadgeProgress[] = [];
  for (const d of BADGE_DEFS) {
    if (d.isSpecial) continue;
    const v = getStatValue(d, stats);
    if (v < 0) continue;
    out.push({ id: d.id, name: d.name, description: d.description, group: "Livres", value: v, target: d.targetValue, unit: UNIT[d.type] ?? "", owned: have.has(d.id), reached: v >= d.targetValue });
  }

  // ── Manga ──
  if (mangas.length) {
    const states = evaluateMangaBadges({ mangas, logs: mlogs }, new Date().toISOString().slice(0, 10));
    for (const s of states) {
      out.push({ id: s.def.id, name: s.def.name, description: s.def.description, group: "Manga", value: s.value, target: s.target, unit: s.unit, owned: have.has(s.def.id), reached: s.unlocked });
    }
  }
  return out;
}
