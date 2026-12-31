import { supabase } from "./supabase";

export type Liker = { id: string; name: string; avatar: string | null };

/** Nom et photo de ces membres. */
export async function fetchProfiles(ids: string[]): Promise<Map<string, Liker>> {
  if (!ids.length) return new Map();
  const { data, error } = await supabase.from("user_profiles").select("id, display_name, avatar_url").in("id", [...new Set(ids)]);
  if (error) throw error;
  return new Map(((data ?? []) as { id: string; display_name: string | null; avatar_url: string | null }[]).map((p) => [p.id, { id: p.id, name: p.display_name || "Membre", avatar: p.avatar_url }]));
}

/** Membres qui ont aimé une citation ou une activité de lecture, du plus récent au plus ancien. */
export async function fetchLikers(kind: "quote" | "session", id: number | string): Promise<Liker[]> {
  let ids: string[];
  if (kind === "quote") {
    const { data, error } = await supabase.from("quote_likes").select("user_id").eq("quote_id", id).order("created_at", { ascending: false });
    if (error) throw error;
    ids = ((data ?? []) as { user_id: string }[]).map((l) => l.user_id);
  } else {
    const { data, error } = await supabase.from("session_likes").select("liker_id").eq("log_id", String(id)).order("created_at", { ascending: false });
    if (error) throw error;
    ids = ((data ?? []) as { liker_id: string }[]).map((l) => l.liker_id);
  }
  const people = await fetchProfiles(ids);
  return ids.map((uid) => people.get(uid) ?? { id: uid, name: "Membre", avatar: null });
}
