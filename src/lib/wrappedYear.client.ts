import { supabase } from "./supabase";
import type { WrappedYearData } from "./wrappedYear";

/** Mon Wrapped de l'année. null : rien lu cette année. Erreur : service indisponible. */
export async function fetchWrappedYear(): Promise<WrappedYearData | null> {
  const { data: { session } } = await supabase.auth.getSession();
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const res = await fetch(`/api/wrapped-year?tz=${encodeURIComponent(tz)}`, { headers: { Authorization: `Bearer ${session?.access_token ?? ""}` } });
  if (!res.ok) throw new Error(`Wrapped indisponible (${res.status})`);
  const data = (await res.json()) as WrappedYearData;
  return data.books || data.manga ? data : null;
}
