"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth-context";
import { titleLike } from "../../lib/bookMatch";
import { AvatarImg } from "../ui";

type Entry = {
  userId: string;
  name: string;
  avatar: string | null;
  isFollowed: boolean;
  status: string;
  rating: number | null;
  notes: string | null;
  chapter: number;
  volume: number;
  totalChapters: number | null;
  totalVolumes: number | null;
};
type External = { anilist: { score: number; popularity: number | null } | null; mal: { score: number; votes: number | null } | null };
type Tab = "completed" | "reading" | "to-read" | "avis";

const fmt = (n: number, d = 1) => n.toFixed(d).replace(".", ",");
const plain = (raw: string) => raw.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const stars = (r: number) => "★".repeat(Math.max(1, Math.round(r)));

/**
 * Ce qu'en pensent les lecteurs d'un manga : la note des membres de Swena, celles d'AniList et de
 * MyAnimeList, qui a lu / lit / veut lire (avec les abonnements en premier), et les avis écrits.
 */
export default function MangaCommunity({ mangaId, title, anilistId }: { mangaId: number; title: string; anilistId: number | null }) {
  const { user } = useAuth();
  const me = user?.id;
  const [entries, setEntries] = useState<Entry[]>([]);
  const [ext, setExt] = useState<External | null>(null);
  const [sheet, setSheet] = useState<Tab | null>(null);

  useEffect(() => {
    if (!me) return;
    let alive = true;
    (async () => {
      let qy = supabase.from("mangas").select("id, user_id, rating, notes, status, current_chapter, current_volume, total_chapters, total_volumes").neq("user_id", me).neq("id", mangaId);
      qy = anilistId ? qy.eq("anilist_id", anilistId) : qy.ilike("title", titleLike(title));
      const { data } = await qy;
      const rows = (data ?? []) as { user_id: string; rating: number | null; notes: string | null; status: string; current_chapter: number; current_volume: number; total_chapters: number | null; total_volumes: number | null }[];
      if (!rows.length) { if (alive) setEntries([]); return; }
      const ids = [...new Set(rows.map((r) => r.user_id))];
      const [{ data: profs }, { data: fol }] = await Promise.all([
        supabase.from("user_profiles").select("id, display_name, avatar_url").in("id", ids),
        supabase.from("user_follows").select("following_id").eq("follower_id", me),
      ]);
      const pm = new Map(((profs ?? []) as { id: string; display_name: string | null; avatar_url: string | null }[]).map((p) => [p.id, p]));
      const followed = new Set(((fol ?? []) as { following_id: string }[]).map((f) => f.following_id));
      const list: Entry[] = rows
        .filter((r) => r.status !== "abandoned")
        .map((r) => ({
          userId: r.user_id,
          name: pm.get(r.user_id)?.display_name || "Membre",
          avatar: pm.get(r.user_id)?.avatar_url ?? null,
          isFollowed: followed.has(r.user_id),
          status: r.status,
          rating: Number(r.rating) > 0 ? Number(r.rating) : null,
          notes: r.notes,
          chapter: r.current_chapter ?? 0,
          volume: r.current_volume ?? 0,
          totalChapters: r.total_chapters,
          totalVolumes: r.total_volumes,
        }))
        .sort((a, b) => Number(b.isFollowed) - Number(a.isFollowed) || (b.rating ?? 0) - (a.rating ?? 0));
      if (alive) setEntries(list);
    })();
    return () => { alive = false; };
  }, [me, mangaId, title, anilistId]);

  useEffect(() => {
    let alive = true;
    const params = new URLSearchParams(anilistId ? { anilistId: String(anilistId) } : { title });
    fetch(`/api/manga/ratings?${params}`).then((r) => r.json()).then((d: External) => { if (alive) setExt(d); }).catch(() => {});
    return () => { alive = false; };
  }, [anilistId, title]);

  useEffect(() => {
    if (!sheet) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSheet(null);
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", onKey); };
  }, [sheet]);

  const rated = entries.filter((e) => e.rating);
  const avg = rated.length ? rated.reduce((n, e) => n + e.rating!, 0) / rated.length : 0;
  const count = (s: string) => entries.filter((e) => e.status === s).length;
  const withNotes = useMemo(() => entries.filter((e) => e.notes && plain(e.notes).length > 0), [entries]);
  const nothingExternal = !ext?.anilist && !ext?.mal;

  if (entries.length === 0 && nothingExternal) return null;

  const tiles: { label: string; value: string; sub: string }[] = [];
  if (rated.length) tiles.push({ label: "Swena", value: fmt(avg), sub: `${rated.length} lecteur${rated.length > 1 ? "s" : ""}` });
  if (ext?.anilist) tiles.push({ label: "AniList", value: fmt(ext.anilist.score / 20), sub: `${ext.anilist.score} %` });
  if (ext?.mal) tiles.push({ label: "MyAnimeList", value: fmt(ext.mal.score / 2), sub: `${fmt(ext.mal.score)} / 10${ext.mal.votes ? ` · ${ext.mal.votes >= 1000 ? `${Math.round(ext.mal.votes / 1000)} k` : ext.mal.votes} votes` : ""}` });

  const progress = (e: Entry) => {
    const bits: string[] = [];
    if (e.chapter > 0) bits.push(`ch. ${e.chapter}${e.totalChapters ? ` / ${e.totalChapters}` : ""}`);
    if (e.volume > 0) bits.push(`tome ${e.volume}${e.totalVolumes ? ` / ${e.totalVolumes}` : ""}`);
    return bits.join(" · ") || "Vient de commencer";
  };

  const tabs: { key: Tab; label: string; n: number }[] = [
    { key: "completed", label: "Ont lu", n: count("completed") },
    { key: "reading", label: "En cours", n: count("reading") + count("paused") },
    { key: "to-read", label: "Veulent lire", n: count("to-read") },
    { key: "avis", label: "Avis", n: withNotes.length },
  ];
  const listFor = (t: Tab) =>
    t === "avis" ? withNotes : t === "reading" ? entries.filter((e) => e.status === "reading" || e.status === "paused") : entries.filter((e) => e.status === t);

  return (
    <section className="flex flex-col gap-3.5 border-t-2 border-line pt-5">
      <h2 className="font-serif text-lg text-ink">Ce qu&apos;en pensent les lecteurs</h2>

      {tiles.length > 0 && (
        <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))` }}>
          {tiles.map((t) => (
            <div key={t.label} className="flex min-w-0 flex-col items-center gap-0.5 px-1.5 py-1 text-center">
              <span className="text-[10px] font-bold uppercase tracking-wide text-muted">{t.label}</span>
              <span className="nums font-serif text-2xl leading-none text-ink">{t.value}<span className="font-sans text-[11px] font-normal text-muted"> / 5</span></span>
              <span className="text-[10px] leading-tight text-muted">{t.sub}</span>
            </div>
          ))}
        </div>
      )}

      {entries.length > 0 && (
        <>
          <div className="grid grid-cols-3 divide-x-2 divide-line text-center">
            {tabs.slice(0, 3).map((t) => (
              <button key={t.key} type="button" onClick={() => t.n > 0 && setSheet(t.key)} disabled={t.n === 0} className="group flex flex-col py-0.5 enabled:hover:bg-line/40">
                <span className="nums font-serif text-xl leading-tight text-ink">{t.n}</span>
                <span className="text-[10px] font-bold text-muted">{t.label}{t.n > 0 ? " ›" : ""}</span>
              </button>
            ))}
          </div>

          <div className="-mx-2 flex gap-3 overflow-x-auto px-2 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {entries.slice(0, 14).map((e) => (
              <Link key={e.userId} href={`/manga/membre/${e.userId}`} className="flex shrink-0 flex-col items-center gap-0.5">
                <div className="relative">
                  <AvatarImg url={e.avatar} name={e.name} className={`h-10 w-10 text-[11px] font-bold ring-2 ring-offset-1 ${e.status === "completed" ? "ring-ink" : e.status === "reading" ? "ring-violet" : "ring-line"}`} />
                  {e.isFollowed && <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-ink text-[7px] text-paper">✓</span>}
                </div>
                <span className="max-w-[48px] truncate text-[9.5px] font-bold text-ink-2">{e.name.split(" ")[0]}</span>
                {e.rating ? <span className="nums text-[10px] font-bold leading-none text-ink">{fmt(e.rating)}</span> : <span className="text-[10px] leading-none text-muted">—</span>}
              </Link>
            ))}
          </div>

          {withNotes.length > 0 && (
            <div className="flex flex-col gap-2 border-t-2 border-line pt-3">
              <div className="flex items-baseline justify-between">
                <p className="text-[10.5px] font-bold uppercase tracking-wide text-muted">Avis</p>
                {withNotes.length > 2 && <button type="button" onClick={() => setSheet("avis")} className="text-[11.5px] font-bold text-muted hover:text-ink">Tous les avis ({withNotes.length}) ›</button>}
              </div>
              {withNotes.slice(0, 2).map((e) => (
                <div key={e.userId} className="flex gap-2.5">
                  <AvatarImg url={e.avatar} name={e.name} className="h-8 w-8 shrink-0 text-[10px] font-bold" />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-[12.5px] font-bold text-ink">
                      <span className="truncate">{e.name}</span>
                      {e.isFollowed && <span className="rounded-full border-2 border-line px-1.5 text-[9px] font-bold text-ink-2">abonné</span>}
                      {e.rating && <span className="nums ml-auto shrink-0 text-[11px]">{fmt(e.rating)} / 5</span>}
                    </p>
                    <p className="mt-0.5 line-clamp-3 text-[12.5px] leading-snug text-ink-2">{plain(e.notes!)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {sheet && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-ink/40 backdrop-blur-sm md:items-center" onClick={() => setSheet(null)}>
          <div className="animate-slideUp flex max-h-[88dvh] w-full max-w-lg flex-col rounded-t-3xl border-2 border-ink bg-paper md:rounded-3xl" onClick={(ev) => ev.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 px-5 pt-4">
              <h3 className="font-serif text-lg font-black text-ink">{title}</h3>
              <button type="button" onClick={() => setSheet(null)} className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-ink bg-card text-sm text-ink" aria-label="Fermer">✕</button>
            </div>
            <div className="mt-3 flex gap-5 overflow-x-auto border-b-2 border-line px-5 [scrollbar-width:none]">
              {tabs.map((t) => (
                <button key={t.key} type="button" onClick={() => setSheet(t.key)} className={`relative shrink-0 pb-2 text-[13px] font-bold transition-colors ${sheet === t.key ? "text-ink" : "text-muted hover:text-ink-2"}`}>
                  {t.label}<span className="ml-1 font-normal text-muted">{t.n}</span>
                  {sheet === t.key && <span className="absolute inset-x-0 -bottom-[2px] h-[3px] bg-violet" />}
                </button>
              ))}
            </div>
            <div className="flex flex-col overflow-y-auto px-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-2">
              {listFor(sheet).length === 0 && <p className="py-8 text-center text-[13px] text-muted">Personne pour le moment.</p>}
              {listFor(sheet).map((e) => (
                <Link key={e.userId + sheet} href={`/manga/membre/${e.userId}`} onClick={() => setSheet(null)} className="flex items-start gap-3 border-b border-line py-3 last:border-b-0">
                  <AvatarImg url={e.avatar} name={e.name} className="h-10 w-10 shrink-0 text-[12px] font-bold" />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-[13.5px] font-bold text-ink">
                      <span className="truncate">{e.name}</span>
                      {e.isFollowed && <span className="rounded-full border-2 border-line px-1.5 text-[9px] font-bold text-ink-2">abonné</span>}
                    </p>
                    {sheet === "reading" && <p className="text-[11.5px] text-muted">{e.status === "paused" ? "En pause · " : ""}{progress(e)}</p>}
                    {sheet === "to-read" && <p className="text-[11.5px] text-muted">Dans sa liste « à lire »</p>}
                    {sheet === "avis" && e.notes && <p className="mt-1 text-[12.5px] leading-snug text-ink-2" style={{ whiteSpace: "pre-line" }}>{plain(e.notes)}</p>}
                  </div>
                  {e.rating && sheet !== "to-read" && (
                    <span className="shrink-0 text-right">
                      <span className="block text-[11px] font-bold leading-none text-ink">{stars(e.rating)}</span>
                      <span className="nums text-[11px] font-bold text-ink">{fmt(e.rating)}</span>
                    </span>
                  )}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
