import { supabase } from "./supabase";

export type ChampionLogRow = { user_id: string; pages_read: number; date: string };

const PAGE_SIZE = 1000;

// Supabase/PostgREST plafonne les réponses à 1000 lignes par défaut : au-delà,
// un simple .select() tronque silencieusement les lignes les plus récentes.
// On pagine donc avec .range() pour récupérer l'historique complet.
export async function fetchAllReadingLogsForChampionDays(): Promise<ChampionLogRow[]> {
  const rows: ChampionLogRow[] = [];
  let from = 0;
  while (true) {
    const { data, error } = await supabase
      .from("reading_logs")
      .select("user_id, pages_read, date")
      .eq("estimated", false) // les jours estimés (pages étalées) ne comptent pas pour le champion
      .range(from, from + PAGE_SIZE - 1);
    if (error || !data) break;
    rows.push(...(data as ChampionLogRow[]));
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return rows;
}

export function computeChampionDays(rows: ChampionLogRow[], userId: string): number {
  const dateMap = new Map<string, Map<string, number>>();
  rows.forEach(({ date, user_id, pages_read }) => {
    if (!dateMap.has(date)) dateMap.set(date, new Map());
    const m = dateMap.get(date)!;
    m.set(user_id, (m.get(user_id) || 0) + pages_read);
  });
  let count = 0;
  for (const userMap of dateMap.values()) {
    const maxPages = Math.max(...userMap.values());
    if (maxPages > 0 && (userMap.get(userId) || 0) >= maxPages) count++;
  }
  return count;
}

/** Nombre de jours « champion du jour » de chaque membre (même règle que computeChampionDays). */
export function computeChampionRanking(rows: ChampionLogRow[]): Map<string, number> {
  const dateMap = new Map<string, Map<string, number>>();
  rows.forEach(({ date, user_id, pages_read }) => {
    if (!dateMap.has(date)) dateMap.set(date, new Map());
    const m = dateMap.get(date)!;
    m.set(user_id, (m.get(user_id) || 0) + pages_read);
  });
  const wins = new Map<string, number>();
  for (const userMap of dateMap.values()) {
    const maxPages = Math.max(...userMap.values());
    if (maxPages <= 0) continue;
    for (const [uid, pages] of userMap) if (pages >= maxPages) wins.set(uid, (wins.get(uid) ?? 0) + 1);
  }
  return wins;
}
