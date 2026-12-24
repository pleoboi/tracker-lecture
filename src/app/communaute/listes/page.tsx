"use client";

// Explorer > Listes : mes listes aimées, listes de la communauté, prix et classements, listes par genre.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";
import { useAuth } from "../../../lib/auth-context";
import { loadCatalog, type CatalogBook } from "../../../lib/explore";
import { CANONICAL_GENRES } from "../../../lib/genres";
import { LISTS, matchList, listHref, genresWithLists, genreSlug, topRows, TOP_SLUG } from "../../../lib/curatedLists";
import { Chevron } from "../../../components/explore/ExploreUI";
import { ListLine } from "../../../components/explore/ListLines";

type MemberList = { id: string; title: string; owner: string; count: number; covers: (string | null)[]; likes: number };

/** Listes publiques de membres (avec le nombre de « j'aime »). `ids` restreint aux listes demandées (mes listes aimées). */
async function loadMemberLists(uid: string, ids?: string[]): Promise<MemberList[]> {
  let q = supabase.from("book_lists").select("id, title, user_id, created_at").eq("is_public", true).neq("user_id", uid);
  q = ids ? q.in("id", ids) : q.order("created_at", { ascending: false }).limit(60);
  const { data } = await q;
  const lists = (data ?? []) as { id: string; title: string; user_id: string }[];
  if (!lists.length) return [];
  const listIds = lists.map((l) => l.id);
  const [items, likes, owners] = await Promise.all([
    supabase.from("book_list_items").select("list_id, book_cover_url, position").in("list_id", listIds).order("position"),
    supabase.from("book_list_likes").select("list_id").in("list_id", listIds),
    supabase.from("user_profiles").select("id, display_name").in("id", [...new Set(lists.map((l) => l.user_id))]),
  ]);
  const byList = new Map<string, (string | null)[]>();
  for (const it of (items.data ?? []) as { list_id: string; book_cover_url: string | null }[]) (byList.get(it.list_id) ?? byList.set(it.list_id, []).get(it.list_id)!).push(it.book_cover_url);
  const likeCount = new Map<string, number>();
  for (const l of (likes.data ?? []) as { list_id: string }[]) likeCount.set(l.list_id, (likeCount.get(l.list_id) ?? 0) + 1);
  const names = new Map(((owners.data ?? []) as { id: string; display_name: string | null }[]).map((o) => [o.id, o.display_name ?? "Membre"]));
  const out = lists.map((l) => {
    const covers = byList.get(l.id) ?? [];
    return { id: l.id, title: l.title, owner: names.get(l.user_id) ?? "Membre", count: covers.length, covers: covers.slice(0, 3), likes: likeCount.get(l.id) ?? 0 };
  });
  return ids ? out : out.filter((l) => l.count >= 3).sort((a, b) => b.likes - a.likes);
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mt-3 border-b border-line pb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-muted">{children}</h2>;
}

const memberLine = (l: MemberList) => (
  <ListLine key={l.id} href={`/listes/${l.id}`} title={l.title} sub={`${l.count} livre${l.count > 1 ? "s" : ""} · par ${l.owner}${l.likes > 0 ? ` · ${l.likes} j'aime` : ""}`} covers={l.covers.map((url) => ({ url, title: l.title }))} />
);

export default function ListesPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [catalog, setCatalog] = useState<CatalogBook[] | null>(null);
  const [liked, setLiked] = useState<MemberList[]>([]);
  const [community, setCommunity] = useState<MemberList[]>([]);

  useEffect(() => {
    if (!user?.id) return;
    let alive = true;
    loadCatalog(user.id).then((c) => { if (alive) setCatalog(c); }).catch(() => { if (alive) setCatalog([]); });
    (async () => {
      const { data: mine } = await supabase.from("book_list_likes").select("list_id").eq("user_id", user.id).order("created_at", { ascending: false });
      const ids = ((mine ?? []) as { list_id: string }[]).map((r) => r.list_id);
      const [l, c] = await Promise.all([ids.length ? loadMemberLists(user.id, ids) : Promise.resolve([]), loadMemberLists(user.id)]);
      if (!alive) return;
      setLiked(ids.map((id) => l.find((x) => x.id === id)).filter((x): x is MemberList => !!x));
      setCommunity(c.filter((x) => !ids.includes(x.id)).slice(0, 12));
    })().catch(() => {});
    return () => { alive = false; };
  }, [user?.id]);

  const prizes = useMemo(() => {
    if (!catalog) return [];
    return LISTS.map((l) => {
      const rows = matchList(l, catalog);
      const found = rows.filter((r) => r.book);
      return { l, total: rows.length, found, read: found.filter((r) => r.book!.mine && r.book!.myStatus === "completed").length };
    }).filter((c) => c.found.length > 0).sort((a, b) => b.found.length - a.found.length);
  }, [catalog]);
  const top = useMemo(() => (catalog ? topRows(catalog) : []), [catalog]);
  const genres = useMemo(() => (catalog ? genresWithLists(catalog, CANONICAL_GENRES) : []), [catalog]);

  return (
    <div className="animate-fadeIn flex flex-col gap-4 pb-10 pt-4">
      <div>
        <button onClick={() => router.back()} className="mb-2 flex items-center gap-1 text-[13px] font-semibold text-muted hover:text-ink">
          <Chevron className="h-3.5 w-3.5 rotate-180" /> Explorer
        </button>
        <h1 className="font-serif text-[28px] font-black leading-tight text-ink">Listes</h1>
        <p className="mt-0.5 text-[13.5px] text-ink-2">Les listes des membres, les prix littéraires et les meilleurs livres de chaque genre.</p>
      </div>

      {liked.length > 0 && (
        <>
          <SectionTitle>Mes listes aimées</SectionTitle>
          <ul>{liked.map(memberLine)}</ul>
        </>
      )}

      {catalog && top.length > 0 && (
        <>
          <SectionTitle>Swena</SectionTitle>
          <ul>
            <ListLine href={`/communaute/listes/${TOP_SLUG}`} title="Top 500 Swena" sub={`${top.length} livre${top.length > 1 ? "s" : ""} · classé par note moyenne, mis à jour automatiquement`} covers={top.slice(0, 5).map((r) => ({ url: r.book!.cover, title: r.book!.title }))} />
          </ul>
        </>
      )}

      {community.length > 0 && (
        <>
          <SectionTitle>Listes de la communauté</SectionTitle>
          <ul>{community.map(memberLine)}</ul>
        </>
      )}

      {!catalog ? <p className="py-10 text-center text-[13px] text-muted">Chargement…</p> : (
        <>
          {prizes.length > 0 && (
            <>
              <SectionTitle>Prix et classements</SectionTitle>
              <ul>
                {prizes.map(({ l, total, found }) => (
                  <ListLine key={l.slug} href={listHref(l)} title={l.title} sub={`${found.length} sur ${total} dans Swena`} covers={found.slice(0, 5).map((r) => ({ url: r.book!.cover, title: r.book!.title }))} />
                ))}
              </ul>
            </>
          )}

          {genres.length > 0 && (
            <>
              <SectionTitle>Par genre</SectionTitle>
              <ul>
                {genres.map(({ genre, books }) => (
                  <ListLine key={genre} href={`/communaute/listes/${genreSlug(genre)}`} title={genre} sub={`${books.length} livres · les mieux notés`} covers={books.slice(0, 5).map((b) => ({ url: b.cover, title: b.title }))} />
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}
