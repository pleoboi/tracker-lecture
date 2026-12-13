"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth-context";
import { MangaCover } from "./MangaUI";
import type { TopManga } from "../../app/api/manga/top/route";
import type { SimilarManga } from "../../app/api/manga/similar/route";

const fmt = (n: number) => n.toFixed(1).replace(".", ",");
const FORMAT: Record<string, string> = { MANGA: "Manga", ONE_SHOT: "One-shot" };

type Card = { id: number; title: string; cover: string | null; score: number | null; note?: string; chapters?: number | null; volumes?: number | null; genres?: string[]; format?: string | null; year?: number | null };

/** Les fiches Swena des séries affichées : la sienne si on l'a, sinon celle d'un autre membre. */
function useSwenaPages(ids: number[]) {
  const { user } = useAuth();
  const [pages, setPages] = useState<Map<number, number>>(new Map());
  const key = ids.join(",");
  useEffect(() => {
    if (!ids.length) return;
    let alive = true;
    supabase.from("mangas").select("id, anilist_id, user_id").in("anilist_id", ids).limit(3000).then(({ data }) => {
      const m = new Map<number, number>();
      ((data ?? []) as { id: number; anilist_id: number; user_id: string }[]).forEach((r) => {
        if (!m.has(r.anilist_id) || r.user_id === user?.id) m.set(r.anilist_id, r.id);
      });
      if (alive) setPages(m);
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, user?.id]);
  return pages;
}

/** Carte d'un manga à découvrir : note, lien vers sa fiche Swena, ajout direct en « à lire ». */
function DiscoverCard({ c, added, onAdd, rank, href }: { c: Card; added: boolean; onAdd: (c: Card) => void; rank?: number; href?: string }) {
  return (
    <div className="flex w-[112px] shrink-0 flex-col gap-1.5">
      {href ? (
        <Link href={href} className="group relative block">
        <MangaCover id={c.id} title={c.title} coverUrl={c.cover} className="aspect-[2/3] h-auto w-full transition-transform group-hover:-translate-y-0.5" />
        {rank != null && (
          <span className="nums absolute left-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-ink bg-card px-1 text-[10px] font-bold leading-none text-ink">{rank}</span>
        )}
        {c.score != null && (
          <span className="nums absolute bottom-1 right-1 rounded-[4px] border-2 border-ink bg-card px-1 py-0.5 text-[10.5px] font-bold leading-none text-ink">{fmt(c.score / 20)}</span>
        )}
        </Link>
      ) : (
        <div className="group relative block">
        <MangaCover id={c.id} title={c.title} coverUrl={c.cover} className="aspect-[2/3] h-auto w-full transition-transform group-hover:-translate-y-0.5" />
        {rank != null && (
          <span className="nums absolute left-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-ink bg-card px-1 text-[10px] font-bold leading-none text-ink">{rank}</span>
        )}
        {c.score != null && (
          <span className="nums absolute bottom-1 right-1 rounded-[4px] border-2 border-ink bg-card px-1 py-0.5 text-[10.5px] font-bold leading-none text-ink">{fmt(c.score / 20)}</span>
        )}
        </div>
      )}
      <p className="line-clamp-2 text-[11.5px] font-bold leading-tight text-ink">{c.title}</p>
      <p className="line-clamp-2 min-h-[22px] text-[10px] leading-tight text-muted">
        {c.note ?? [c.format ? FORMAT[c.format] ?? c.format : null, c.year, c.volumes ? `${c.volumes} tomes` : c.chapters ? `${c.chapters} ch.` : null].filter(Boolean).join(" · ")}
      </p>
      <button
        type="button"
        disabled={added}
        onClick={() => onAdd(c)}
        className="mt-auto rounded-[4px] border-2 border-ink bg-card px-2 py-1 text-[11px] font-bold text-ink transition-colors hover:bg-violet hover:text-cream disabled:border-line disabled:text-muted disabled:hover:bg-card disabled:hover:text-muted"
      >
        {added ? "Dans ta liste" : "+ À lire"}
      </button>
    </div>
  );
}

function useLibrary() {
  const { user } = useAuth();
  const [owned, setOwned] = useState<Set<number>>(new Set());
  const [liked, setLiked] = useState<{ anilist_id: number; title: string }[]>([]);

  useEffect(() => {
    if (!user?.id) return;
    supabase.from("mangas").select("anilist_id, title, rating, status").eq("user_id", user.id).then(({ data }) => {
      const rows = (data ?? []) as { anilist_id: number | null; title: string; rating: number | null; status: string }[];
      setOwned(new Set(rows.map((r) => r.anilist_id).filter((x): x is number => !!x)));
      let l = rows.filter((r) => r.anilist_id && (r.rating ?? 0) >= 4);
      if (l.length === 0) l = rows.filter((r) => r.anilist_id && r.status === "completed");
      setLiked(l.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).slice(0, 8).map((r) => ({ anilist_id: r.anilist_id!, title: r.title })));
    });
  }, [user?.id]);

  const add = async (c: Card) => {
    if (!user?.id) return false;
    const { error } = await supabase.from("mangas").insert({
      user_id: user.id,
      title: c.title,
      cover_url: c.cover,
      anilist_id: c.id,
      format: c.format ?? null,
      total_chapters: c.chapters ?? null,
      total_volumes: c.volumes ?? null,
      genres: c.genres?.length ? c.genres : null,
      published_year: c.year ?? null,
      status: "to-read",
      current_chapter: 0,
      current_volume: 0,
    });
    if (error) return false;
    setOwned((o) => new Set(o).add(c.id));
    window.dispatchEvent(new CustomEvent("mangas-updated"));
    return true;
  };
  return { userId: user?.id, owned, liked, add };
}

/** Top des mangas à lire (notes AniList) : des idées pour la suite, sans ceux qu'on a déjà. */
export function TopMangas() {
  const { owned, add } = useLibrary();
  const [items, setItems] = useState<TopManga[] | null>(null);
  const [genre, setGenre] = useState<string>("Tous");
  const [all, setAll] = useState(false);

  useEffect(() => {
    fetch("/api/manga/top").then((r) => r.json()).then((d: { items: TopManga[] }) => setItems(d.items)).catch(() => setItems([]));
  }, []);

  const genres = useMemo(() => {
    const n = new Map<string, number>();
    (items ?? []).forEach((m) => m.genres.forEach((g) => n.set(g, (n.get(g) ?? 0) + 1)));
    return ["Tous", ...[...n.entries()].filter(([, c]) => c >= 3).sort((a, b) => b[1] - a[1]).slice(0, 9).map(([g]) => g)];
  }, [items]);

  const shown = useMemo(() => {
    const list = (items ?? []).filter((m) => !owned.has(m.id)).filter((m) => genre === "Tous" || m.genres.includes(genre));
    return all ? list : list.slice(0, 12);
  }, [items, owned, genre, all]);

  const pages = useSwenaPages(shown.map((m) => m.id));
  if (items && items.length === 0) return null;

  const toCard = (m: TopManga): Card => ({ id: m.id, title: m.title, cover: m.cover, score: m.score, chapters: m.chapters, volumes: m.volumes, genres: m.genres, format: m.format, year: m.year });

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="font-serif text-xl text-ink">Les tops mangas à lire</h2>
        <p className="text-[11.5px] text-muted">Les mieux notés par les lecteurs de manga, sans ceux que tu as déjà dans ta mangathèque</p>
      </div>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {genres.map((g) => (
          <button key={g} onClick={() => setGenre(g)} className={`shrink-0 rounded-[4px] border-2 px-2.5 py-1 text-[11.5px] font-bold transition-colors ${genre === g ? "border-ink bg-ink text-paper" : "border-line text-muted hover:border-ink hover:text-ink"}`}>{g}</button>
        ))}
      </div>
      {items === null ? (
        <div className="flex gap-3 overflow-hidden">{Array.from({ length: 4 }, (_, i) => <div key={i} className="aspect-[2/3] w-[112px] shrink-0 animate-pulse rounded-[4px] bg-line" />)}</div>
      ) : shown.length === 0 ? (
        <p className="text-[12.5px] text-muted">Tu as déjà tout ce qu&apos;il y a de mieux dans cette catégorie.</p>
      ) : (
        <div className={all ? "grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4 md:grid-cols-6" : "-mx-1 flex gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"}>
          {shown.map((m, i) => (
            <TopCard key={m.id} c={toCard(m)} rank={i + 1} owned={owned.has(m.id)} add={add} page={pages.get(m.id)} />
          ))}
        </div>
      )}
      {items && items.length > 12 && (
        <button onClick={() => setAll((v) => !v)} className="self-start text-[12px] font-bold text-muted hover:text-ink">{all ? "Voir moins" : "Voir plus"}</button>
      )}
    </section>
  );
}

function TopCard({ c, rank, owned, add, page }: { c: Card; rank?: number; owned: boolean; add: (c: Card) => Promise<boolean>; page?: number }) {
  const [done, setDone] = useState(false);
  return <DiscoverCard c={c} rank={rank} href={page ? `/manga/${page}` : undefined} added={owned || done} onAdd={async (x) => { if (await add(x)) setDone(true); }} />;
}

/** « Si tu as aimé X, tu aimeras Y » : ce qu'ont aussi aimé les membres de Swena qui ont aimé la même série, complété par les recommandations d'AniList. */
export function LikedBecause() {
  const { userId, owned, liked, add } = useLibrary();
  const [sel, setSel] = useState<number | null>(null);
  const [cards, setCards] = useState<Card[] | null>(null);
  const likedPages = useSwenaPages((cards ?? []).map((c) => c.id));

  useEffect(() => { if (sel == null && liked.length) setSel(liked[0].anilist_id); }, [liked, sel]);

  useEffect(() => {
    if (sel == null || !userId) return;
    let alive = true;
    setCards(null);
    (async () => {
      // Membres de Swena qui ont aimé cette série (4 étoiles ou plus), et ce qu'ils ont aimé d'autre
      const { data: raters } = await supabase.from("mangas").select("user_id").eq("anilist_id", sel).gte("rating", 4).neq("user_id", userId).limit(400);
      const uids = [...new Set(((raters ?? []) as { user_id: string }[]).map((r) => r.user_id))];
      const swena = new Map<number, { title: string; cover: string | null; n: number }>();
      if (uids.length) {
        const { data: others } = await supabase.from("mangas").select("anilist_id, title, cover_url, user_id").in("user_id", uids).gte("rating", 4).neq("anilist_id", sel).limit(2000);
        ((others ?? []) as { anilist_id: number | null; title: string; cover_url: string | null }[]).forEach((o) => {
          if (!o.anilist_id) return;
          const e = swena.get(o.anilist_id) ?? { title: o.title, cover: o.cover_url, n: 0 };
          e.n += 1;
          swena.set(o.anilist_id, e);
        });
      }
      let al: SimilarManga[] = [];
      try { al = ((await (await fetch(`/api/manga/similar?anilistId=${sel}`)).json()) as { items: SimilarManga[] }).items; } catch { /* ignore */ }

      const out = new Map<number, Card & { rank: number }>();
      swena.forEach((v, id) => out.set(id, { id, title: v.title, cover: v.cover, score: null, note: `${v.n} lecteur${v.n > 1 ? "s" : ""} de Swena ont aimé les deux`, rank: 1000 + v.n * 10 }));
      al.forEach((a) => {
        const e = out.get(a.id);
        if (e) { e.score = a.score; e.rank += 5; return; }
        out.set(a.id, { id: a.id, title: a.title, cover: a.cover, score: a.score, note: "Recommandé par les lecteurs de manga", rank: Math.min(a.votes, 900) });
      });
      const list = [...out.values()].filter((c) => !owned.has(c.id)).sort((a, b) => b.rank - a.rank).slice(0, 10);
      if (alive) setCards(list);
    })();
    return () => { alive = false; };
  }, [sel, userId, owned]);

  if (liked.length === 0) return null;
  const selTitle = liked.find((l) => l.anilist_id === sel)?.title ?? "";

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="font-serif text-xl text-ink">Si tu as aimé…</h2>
        <p className="text-[11.5px] text-muted">Ce qu&apos;ont aussi aimé les lecteurs qui ont adoré la même série que toi</p>
      </div>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {liked.map((l) => (
          <button key={l.anilist_id} onClick={() => setSel(l.anilist_id)} className={`max-w-[190px] shrink-0 truncate rounded-[4px] border-2 px-2.5 py-1 text-[11.5px] font-bold transition-colors ${sel === l.anilist_id ? "border-ink bg-ink text-paper" : "border-line text-muted hover:border-ink hover:text-ink"}`}>{l.title}</button>
        ))}
      </div>
      {cards === null ? (
        <div className="flex gap-3 overflow-hidden">{Array.from({ length: 4 }, (_, i) => <div key={i} className="aspect-[2/3] w-[112px] shrink-0 animate-pulse rounded-[4px] bg-line" />)}</div>
      ) : cards.length === 0 ? (
        <p className="text-[12.5px] text-muted">Pas encore de suggestion pour {selTitle}.</p>
      ) : (
        <>
          <p className="text-[12.5px] font-semibold text-ink-2">Parce que tu as aimé <span className="text-ink">{selTitle}</span></p>
          <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {cards.map((c) => <TopCard key={c.id} c={c} owned={owned.has(c.id)} add={add} page={likedPages.get(c.id)} />)}
          </div>
        </>
      )}
    </section>
  );
}
