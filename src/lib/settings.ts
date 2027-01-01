import { supabase } from "./supabase";

export interface Goals {
  reading_pages_year: number | null;
  reading_books_year: number | null;
}

export const DEFAULT_GOALS: Goals = {
  reading_pages_year: null,
  reading_books_year: null,
};

export async function loadGoals(userId: string): Promise<Goals> {
  const { data } = await supabase
    .from("user_goals")
    .select("reading_pages_year, reading_books_year")
    .eq("user_id", userId)
    .single();
  if (!data) return DEFAULT_GOALS;
  return {
    reading_pages_year: (data as Goals).reading_pages_year ?? null,
    reading_books_year: (data as Goals).reading_books_year ?? null,
  };
}

export async function updateGoal(
  key: keyof Goals,
  value: number | null,
  userId: string
): Promise<void> {
  await supabase
    .from("user_goals")
    .upsert({ user_id: userId, [key]: value, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
}

/** Date du dernier choix d'objectifs (null : jamais). Lève une erreur si la lecture échoue. */
export async function loadGoalsState(userId: string): Promise<{ updatedAt: string | null }> {
  const { data, error } = await supabase.from("user_goals").select("updated_at").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return { updatedAt: (data as { updated_at: string | null } | null)?.updated_at ?? null };
}

/** Enregistre les deux objectifs. Renvoie false en cas d'échec. */
export async function saveGoals(goals: Goals, userId: string): Promise<boolean> {
  const { error } = await supabase
    .from("user_goals")
    .upsert({ user_id: userId, ...goals, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  return !error;
}
