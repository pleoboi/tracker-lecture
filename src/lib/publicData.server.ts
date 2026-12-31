// Données publiques de Swena (visiteurs sans compte), lues côté serveur avec la clé de service.
// On n'expose que des agrégats : couvertures, notes moyennes, nombre de lecteurs, listes publiques.
// Jamais de nom de lecteur, de statut individuel ni d'activité.
import { createClient } from "@supabase/supabase-js";
import { buildCatalog, type CatalogBook } from "./explore";

const db = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

type Cache<T> = { at: number; v: Promise<T> } | null;
const TTL = 10 * 60 * 1000;
let catalogCache: Cache<CatalogBook[]> = null;

/** Catalogue de la communauté sans aucun détail individuel (byUser vidé). */
export function publicCatalog(): Promise<CatalogBook[]> {
  if (catalogCache && Date.now() - catalogCache.at < TTL) return catalogCache.v;
  const v = (async () => {
    const client = db();
    const rows: Parameters<typeof buildCatalog>[0] = [];
    for (let from = 0; ; from += 1000) {
      const { data } = await client
        .from("books")
        .select("id, title, author, cover_url, genre, pages, published_year, summary, series, series_number, rating, status, user_id, created_at, date_read, date_started")
        .order("id")
        .range(from, from + 999);
      rows.push(...((data ?? []) as typeof rows));
      if (!data || data.length < 1000) break;
    }
    return buildCatalog(rows, "").map((b) => ({ ...b, byUser: [], mine: false, myStatus: null, myRating: 0, myAt: null }));
  })();
  catalogCache = { at: Date.now(), v };
  v.catch(() => { catalogCache = null; });
  return v;
}

export async function publicBook(id: number): Promise<CatalogBook | null> {
  const cat = await publicCatalog();
  // l'id d'une fiche peut être celui de n'importe quel exemplaire du même livre
  const { data } = await db().from("books").select("id, title, author").eq("id", id).maybeSingle();
  if (!data) return null;
  const direct = cat.find((b) => b.id === id);
  if (direct) return direct;
  const t = (data as { title: string }).title.toLowerCase();
  return cat.find((b) => b.title.toLowerCase() === t && b.author === ((data as { author: string | null }).author ?? "")) ?? null;
}

/** Prénom affiché sur la page d'invitation : la personne a partagé elle-même son lien. Rien si son compte est privé. */
export async function inviterName(ref: string): Promise<string | null> {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(ref)) return null;
  const { data } = await db().from("user_profiles").select("display_name, is_private").eq("id", ref).maybeSingle();
  const p = data as { display_name: string | null; is_private: boolean | null } | null;
  return p && !p.is_private ? p.display_name?.trim().slice(0, 40) || null : null;
}

export type PublicMemberList = { id: string; title: string; description: string | null; owner: string; count: number; covers: (string | null)[]; likes: number };

/** Listes publiques de membres (3 livres minimum), les plus aimées d'abord. */
export async function publicMemberLists(limit = 12): Promise<PublicMemberList[]> {
  const client = db();
  const { data } = await client.from("book_lists").select("id, title, description, user_id").eq("is_public", true).order("created_at", { ascending: false }).limit(80);
  const lists = (data ?? []) as { id: string; title: string; description: string | null; user_id: string }[];
  if (!lists.length) return [];
  const ids = lists.map((l) => l.id);
  const [items, likes, owners] = await Promise.all([
    client.from("book_list_items").select("list_id, book_cover_url, position").in("list_id", ids).order("position"),
    client.from("book_list_likes").select("list_id").in("list_id", ids),
    client.from("user_profiles").select("id, display_name").in("id", [...new Set(lists.map((l) => l.user_id))]),
  ]);
  const covers = new Map<string, (string | null)[]>();
  for (const it of (items.data ?? []) as { list_id: string; book_cover_url: string | null }[]) (covers.get(it.list_id) ?? covers.set(it.list_id, []).get(it.list_id)!).push(it.book_cover_url);
  const likeCount = new Map<string, number>();
  for (const l of (likes.data ?? []) as { list_id: string }[]) likeCount.set(l.list_id, (likeCount.get(l.list_id) ?? 0) + 1);
  const names = new Map(((owners.data ?? []) as { id: string; display_name: string | null }[]).map((o) => [o.id, o.display_name ?? "Membre"]));
  return lists
    .map((l) => { const c = covers.get(l.id) ?? []; return { id: l.id, title: l.title, description: l.description, owner: names.get(l.user_id) ?? "Membre", count: c.length, covers: c.slice(0, 5), likes: likeCount.get(l.id) ?? 0 }; })
    .filter((l) => l.count >= 3)
    .sort((a, b) => b.likes - a.likes)
    .slice(0, limit);
}

export async function publicMemberList(id: string): Promise<(PublicMemberList & { items: { title: string; author: string; cover: string | null }[] }) | null> {
  const client = db();
  const { data: l } = await client.from("book_lists").select("id, title, description, user_id, is_public").eq("id", id).maybeSingle();
  if (!l || !(l as { is_public: boolean }).is_public) return null;
  const list = l as { id: string; title: string; description: string | null; user_id: string };
  const [{ data: items }, { data: owner }, { count }] = await Promise.all([
    client.from("book_list_items").select("book_title, book_author, book_cover_url, position").eq("list_id", id).order("position"),
    client.from("user_profiles").select("display_name").eq("id", list.user_id).maybeSingle(),
    client.from("book_list_likes").select("list_id", { count: "exact", head: true }).eq("list_id", id),
  ]);
  const seen = new Set<string>();
  const its = ((items ?? []) as { book_title: string; book_author: string | null; book_cover_url: string | null }[])
    .filter((i) => { const k = `${i.book_title.toLowerCase()}|${i.book_cover_url ?? ""}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .map((i) => ({ title: i.book_title, author: i.book_author ?? "", cover: i.book_cover_url }));
  return { id: list.id, title: list.title, description: list.description, owner: (owner as { display_name: string | null } | null)?.display_name ?? "Membre", count: its.length, covers: its.slice(0, 5).map((i) => i.cover), likes: count ?? 0, items: its };
}

export type CommunityStats = { members: number; books: number; completed: number; pages: number };
let statsCache: Cache<CommunityStats> = null;

/** Chiffres globaux de la communauté (aucun détail individuel). */
export function communityStats(): Promise<CommunityStats> {
  if (statsCache && Date.now() - statsCache.at < TTL) return statsCache.v;
  const v = (async () => {
    const client = db();
    const [m, c, cat] = await Promise.all([
      client.from("user_profiles").select("id", { count: "exact", head: true }),
      client.from("books").select("id", { count: "exact", head: true }).eq("status", "completed"),
      publicCatalog(),
    ]);
    let pages = 0;
    for (let from = 0; ; from += 1000) {
      const { data } = await client.from("reading_logs").select("pages_read").order("id").range(from, from + 999);
      for (const r of (data ?? []) as { pages_read: number | null }[]) pages += r.pages_read ?? 0;
      if (!data || data.length < 1000) break;
    }
    return { members: m.count ?? 0, books: cat.length, completed: c.count ?? 0, pages };
  })();
  statsCache = { at: Date.now(), v };
  v.catch(() => { statsCache = null; });
  return v;
}

export type PublicQuote = { id: number; body: string; book: string; author: string | null; page: number | null; cover: string | null };

/** Citations marquées publiques, sans le nom de leur auteur (le livre et la page seulement). */
export async function publicQuotes(n = 3): Promise<PublicQuote[]> {
  const { data } = await db().from("book_quotes").select("id, body, book_title, book_author, page, book_cover").eq("is_public", true).order("created_at", { ascending: false }).limit(40);
  return ((data ?? []) as { id: number; body: string; book_title: string; book_author: string | null; page: number | null; book_cover: string | null }[])
    .filter((q) => q.body.length >= 40 && q.body.length <= 240)
    .slice(0, n)
    .map((q) => ({ id: q.id, body: q.body, book: q.book_title, author: q.book_author, page: q.page, cover: q.book_cover }));
}
