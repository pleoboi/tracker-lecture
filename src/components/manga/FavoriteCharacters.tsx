"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { mangaProfileHref } from "../../lib/manga";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth-context";

const MAX = 5;

type Row = {
  id: number;
  user_id: string;
  manga_id: number | null;
  anilist_media_id: number;
  manga_title: string;
  character_id: number;
  name: string;
  image_url: string | null;
  position?: number | null;
  profile_position?: number | null;
};
const byRank = (a: Row, b: Row) => (a.position ?? 99) - (b.position ?? 99) || a.id - b.id;
type Character = { id: number; name: string; native: string | null; image: string | null };

/** Portrait d'un personnage : l'image d'AniList, ou l'initiale si elle manque. */
function Portrait({ name, src, className = "" }: { name: string; src: string | null; className?: string }) {
  const [bad, setBad] = useState(false);
  return src && !bad ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={name} loading="lazy" decoding="async" onError={() => setBad(true)} className={`object-cover ${className}`} />
  ) : (
    <div className={`flex items-center justify-center bg-line font-serif text-xl text-muted ${className}`}>{name.trim().charAt(0).toUpperCase()}</div>
  );
}

/** Glisser-déposer à la main (souris ou doigt) : un élément se pose sur la place d'un autre. */
function useDragReorder(count: number, enabled: boolean, onReorder: (from: number, to: number) => void) {
  const [drag, setDrag] = useState<{ from: number; to: number; dx: number; dy: number } | null>(null);
  const cells = useRef<(HTMLElement | null)[]>([]);
  const origin = useRef({ x: 0, y: 0, rects: [] as DOMRect[] });
  const bind = (i: number) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (!enabled || count < 2) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      origin.current = { x: e.clientX, y: e.clientY, rects: cells.current.slice(0, count).map((c) => c!.getBoundingClientRect()) };
      setDrag({ from: i, to: i, dx: 0, dy: 0 });
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (!drag) return;
      const { x, y, rects } = origin.current;
      const r0 = rects[drag.from];
      const cx = r0.left + r0.width / 2 + (e.clientX - x), cy = r0.top + r0.height / 2 + (e.clientY - y);
      let to = drag.from, best = Infinity;
      rects.forEach((r, k) => {
        const d = Math.hypot(cx - (r.left + r.width / 2), cy - (r.top + r.height / 2));
        if (d < best) { best = d; to = k; }
      });
      setDrag({ from: drag.from, to, dx: e.clientX - x, dy: e.clientY - y });
    },
    onPointerUp: () => {
      if (!drag) return;
      const { from, to } = drag;
      setDrag(null);
      onReorder(from, to);
    },
    onPointerCancel: () => setDrag(null),
  });
  return { drag, cells, bind };
}

/**
 * Personnages favoris d'un manga : ceux de son propriétaire (jusqu'à 5, modifiables par lui seul),
 * et les plus choisis par la communauté pour cette série.
 */
export function MangaFavoriteCharacters({ mangaId, ownerId, title, anilistId, isOwn }: {
  mangaId: number;
  ownerId: string;
  title: string;
  anilistId: number | null;
  isOwn: boolean;
}) {
  const [favs, setFavs] = useState<Row[]>([]);
  const [crowd, setCrowd] = useState<{ id: number; name: string; image: string | null; n: number }[]>([]);
  const { user: viewer } = useAuth();
  type Chooser = { userId: string; name: string; avatar: string | null; friend: boolean; chars: { id: number; name: string; image: string | null }[] };
  const [choosers, setChoosers] = useState<Chooser[]>([]);
  const [allChoosers, setAllChoosers] = useState(false);
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Character[] | null>(null);
  const [mediaId, setMediaId] = useState<number | null>(anilistId);
  const [q, setQ] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("manga_favorite_characters").select("*").eq("user_id", ownerId).eq("manga_id", mangaId).order("created_at");
    if (error) return;
    const mine = ((data ?? []) as Row[]).sort(byRank);
    setFavs(mine);
    const mid = anilistId ?? mine[0]?.anilist_media_id ?? null;
    if (mid) {
      const { data: all } = await supabase.from("manga_favorite_characters").select("user_id, character_id, name, image_url, position, id").eq("anilist_media_id", mid).limit(1000);
      const m = new Map<number, { id: number; name: string; image: string | null; n: number }>();
      const rowsAll = (all ?? []) as { id: number; user_id: string; character_id: number; name: string; image_url: string | null; position: number | null }[];
      // Qui a choisi quoi : les amis d'abord (les membres que je suis), puis les autres
      const byUser = new Map<string, typeof rowsAll>();
      rowsAll.forEach((r) => { if (r.user_id === viewer?.id) return; byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), r]); });
      const uids = [...byUser.keys()];
      if (uids.length) {
        const [{ data: profs }, { data: fol }] = await Promise.all([
          supabase.from("user_profiles").select("id, display_name, avatar_url, manga_avatar_url").in("id", uids),
          viewer?.id ? supabase.from("user_follows").select("following_id").eq("follower_id", viewer.id) : Promise.resolve({ data: [] as { following_id: string }[] }),
        ]);
        const friends = new Set(((fol ?? []) as { following_id: string }[]).map((x) => x.following_id));
        const pm = new Map(((profs ?? []) as { id: string; display_name: string; avatar_url: string | null; manga_avatar_url: string | null }[]).map((p) => [p.id, p]));
        // Seulement les amis (les membres que je suis)
        setChoosers(uids.filter((u) => friends.has(u)).map((u) => ({
          userId: u,
          name: pm.get(u)?.display_name ?? "Membre",
          avatar: pm.get(u)?.manga_avatar_url ?? pm.get(u)?.avatar_url ?? null,
          friend: friends.has(u),
          chars: byUser.get(u)!.sort((a, b) => (a.position ?? 99) - (b.position ?? 99) || a.id - b.id).map((r) => ({ id: r.character_id, name: r.name, image: r.image_url })),
        })));
      } else setChoosers([]);
      rowsAll.forEach((r) => {
        const e = m.get(r.character_id) ?? { id: r.character_id, name: r.name, image: r.image_url, n: 0 };
        e.n += 1;
        m.set(r.character_id, e);
      });
      setCrowd([...m.values()].sort((a, b) => b.n - a.n).slice(0, 5));
    }
  }, [ownerId, mangaId, anilistId, viewer?.id]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", onKey); };
  }, [open]);

  const openPicker = async () => {
    setOpen(true);
    setQ("");
    setErr(null);
    if (list) return;
    try {
      const params = new URLSearchParams(anilistId ? { mediaId: String(anilistId) } : { title });
      const res = await fetch(`/api/manga/characters?${params}`);
      const d = (await res.json()) as { mediaId: number | null; characters: Character[] };
      setMediaId(d.mediaId);
      setList(d.characters);
      if (!d.characters.length) setErr("Aucun personnage trouvé pour cette série.");
    } catch {
      setErr("Impossible de charger les personnages pour le moment.");
      setList([]);
    }
  };

  const chosen = useMemo(() => new Set(favs.map((f) => f.character_id)), [favs]);

  const toggle = async (c: Character) => {
    if (!mediaId) return;
    setErr(null);
    if (chosen.has(c.id)) {
      setFavs((f) => f.filter((x) => x.character_id !== c.id));
      await supabase.from("manga_favorite_characters").delete().eq("user_id", ownerId).eq("anilist_media_id", mediaId).eq("character_id", c.id);
    } else {
      if (favs.length >= MAX) { setErr(`Tu peux en garder ${MAX} au maximum : retire-en un d'abord.`); return; }
      const row = { user_id: ownerId, manga_id: mangaId, anilist_media_id: mediaId, manga_title: title, character_id: c.id, name: c.name, image_url: c.image };
      setFavs((f) => [...f, { ...row, id: -c.id, position: f.length + 1 }]);
      let { error } = await supabase.from("manga_favorite_characters").insert({ ...row, position: favs.length + 1 });
      if (error) ({ error } = await supabase.from("manga_favorite_characters").insert(row));
      if (error) { setErr("Impossible d'enregistrer pour le moment."); setFavs((f) => f.filter((x) => x.character_id !== c.id)); }
    }
    void load();
  };

  /** Déplace le personnage `from` à la place `to` : le rang 1 est le préféré. */
  const reorder = async (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= favs.length || to >= favs.length) return;
    const next = [...favs];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    const ranked = next.map((x, k) => ({ ...x, position: k + 1 }));
    const changed = ranked.filter((x, k) => favs[k].character_id !== x.character_id || favs[k].position !== x.position);
    setFavs(ranked);
    setErr(null);
    const res = await Promise.all(changed.map((x) => supabase.from("manga_favorite_characters").update({ position: x.position }).eq("user_id", ownerId).eq("anilist_media_id", x.anilist_media_id).eq("character_id", x.character_id)));
    if (res.some((r) => r.error)) { setErr("Impossible d'enregistrer le classement pour le moment."); void load(); }
  };

  const { drag, cells, bind } = useDragReorder(favs.length, isOwn && favs.length > 1, (from, to) => void reorder(from, to));

  // Les 50 plus aimés sont chargés d'emblée ; une recherche va chercher les autres personnages de la série (ex. un perso peu connu)
  const [remote, setRemote] = useState<Character[]>([]);
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const k = q.trim();
    setRemote([]);
    if (k.length < 2 || !mediaId) { setSearching(false); return; }
    let cancelled = false;
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/manga/characters?mediaId=${mediaId}&q=${encodeURIComponent(k)}`);
        const d = (await res.json()) as { characters: Character[] };
        if (!cancelled) setRemote(d.characters ?? []);
      } catch { /* la liste déjà chargée reste utilisable */ }
      if (!cancelled) setSearching(false);
    }, 450);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q, mediaId]);

  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    const local = (list ?? []).filter((c) => !k || c.name.toLowerCase().includes(k) || (c.native ?? "").toLowerCase().includes(k));
    const ids = new Set(local.map((c) => c.id));
    return [...local, ...remote.filter((c) => !ids.has(c.id))];
  }, [list, q, remote]);

  if (!isOwn && favs.length === 0 && crowd.length === 0) return null;

  return (
    <section className="flex flex-col gap-3 border-t-2 border-line pt-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-serif text-lg text-ink">
          Personnages favoris{" "}
          {favs.length > 0 && <span className="font-sans text-xs font-normal text-muted">({favs.length}/{MAX})</span>}
        </h2>
        {isOwn && (
          <button onClick={() => void openPicker()} className="text-[12px] font-bold text-muted hover:text-ink">
            {favs.length ? "Modifier" : "Choisir"}
          </button>
        )}
      </div>

      {favs.length > 0 ? (
        <>
          <div className="grid grid-cols-5 gap-2">
            {favs.map((f, i) => {
              const dragging = drag?.from === i;
              const target = drag && drag.to === i && drag.from !== i;
              return (
                <div
                  key={f.character_id}
                  ref={(el) => { cells.current[i] = el; }}
                  {...bind(i)}
                  className={`flex min-w-0 select-none flex-col gap-1 ${isOwn && favs.length > 1 ? "cursor-grab touch-none" : ""} ${dragging ? "relative z-10 cursor-grabbing" : ""}`}
                  style={dragging ? { transform: `translate(${drag!.dx}px, ${drag!.dy}px) scale(1.06)`, transition: "none" } : { transition: "transform 150ms" }}
                >
                  <span className="relative block">
                    <Portrait name={f.name} src={f.image_url} className={`pointer-events-none aspect-[3/4] w-full rounded-[4px] border-2 ${target ? "border-violet opacity-70" : "border-ink"} ${dragging ? "shadow-[0_8px_18px_rgba(0,0,0,0.35)]" : ""}`} />
                    <span className="nums absolute left-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-ink bg-card px-1 text-[10px] font-bold leading-none text-ink">{i + 1}</span>
                  </span>
                  <p className="line-clamp-2 text-center text-[10px] font-bold leading-tight text-ink">{f.name}</p>
                </div>
              );
            })}
          </div>
          {isOwn && favs.length > 1 && <p className="text-[10.5px] text-muted">Garde le doigt sur un portrait et glisse-le pour classer : 1 = ton préféré.</p>}
          {err && <p className="text-[12px] font-semibold text-danger">{err}</p>}
        </>
      ) : isOwn ? (
        <button onClick={() => void openPicker()} className="rounded-[4px] border-2 border-dashed border-line bg-card px-4 py-5 text-[13px] font-semibold text-muted transition-colors hover:border-ink hover:text-ink">
          + Choisir mes personnages favoris de ce manga
        </button>
      ) : null}

      {/* Sans ami lecteur de la série : le top 5 des personnages les plus choisis sur Swena */}
      {crowd.length > 0 && choosers.length === 0 && (
        <div className="flex flex-col gap-1.5 border-t-2 border-line pt-3">
          <p className="text-[10.5px] font-bold uppercase tracking-wide text-muted">Top 5 des lecteurs de Swena</p>
          <div className="flex gap-2.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {crowd.map((c) => (
              <div key={c.id} className="flex w-14 shrink-0 flex-col items-center gap-1">
                <div className="relative">
                  <Portrait name={c.name} src={c.image} className="h-14 w-14 rounded-full border-2 border-ink" />
                  <span className="absolute -bottom-1 -right-1 rounded-full border-2 border-ink bg-card px-1 text-[9px] font-bold leading-4 text-ink">{c.n}</span>
                </div>
                <p className="line-clamp-2 text-center text-[9.5px] font-bold leading-tight text-ink-2">{c.name}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {choosers.length > 0 && (
        <div className="flex flex-col gap-2 border-t-2 border-line pt-3">
          <p className="text-[10.5px] font-bold uppercase tracking-wide text-muted">Les persos préférés de tes amis</p>
          <div className="flex flex-col gap-2.5">
            {(allChoosers ? choosers : choosers.slice(0, 4)).map((c) => (
              <div key={c.userId} className="flex items-center gap-3">
                <Link href={mangaProfileHref(c.userId)} className="flex w-[84px] shrink-0 items-center gap-2">
                  {c.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.avatar} alt="" className="h-8 w-8 shrink-0 rounded-full border-2 border-ink object-cover" />
                  ) : (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-card font-serif text-[13px] text-ink">{c.name.charAt(0).toUpperCase()}</span>
                  )}
                  <span className="min-w-0">
                    <span className="block truncate text-[11.5px] font-bold text-ink">{c.name}</span>
                    {c.friend && <span className="block text-[9px] font-bold uppercase tracking-wide text-violet-deep">Ami</span>}
                  </span>
                </Link>
                <div className="grid min-w-0 flex-1 grid-cols-5 gap-1.5">
                  {c.chars.slice(0, MAX).map((ch, i) => (
                    <div key={ch.id} className="relative min-w-0" title={ch.name}>
                      <Portrait name={ch.name} src={ch.image} className="aspect-[3/4] w-full rounded-[3px] border-2 border-ink" />
                      <span className="nums absolute left-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-card px-0.5 text-[8.5px] font-bold leading-none text-ink">{i + 1}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {choosers.length > 4 && (
            <button onClick={() => setAllChoosers((v) => !v)} className="self-start text-[12px] font-bold text-muted hover:text-ink">{allChoosers ? "Voir moins" : `Voir les ${choosers.length} lecteurs`}</button>
          )}
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-ink/40 md:items-center" onClick={() => setOpen(false)}>
          <div className="animate-slideUp flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-3xl border-2 border-ink bg-paper md:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 px-5 pt-4">
              <div className="min-w-0">
                <h3 className="font-serif text-lg font-black text-ink">Mes personnages favoris</h3>
                <p className="truncate text-[12px] text-muted">{title} · {favs.length}/{MAX} choisis</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-card text-sm text-ink" aria-label="Fermer">✕</button>
            </div>
            <div className="px-5 pt-3">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Chercher un personnage…"
                className="w-full rounded-lg border-2 border-line bg-input px-3 py-2 text-[17px]! text-ink outline-none placeholder:text-muted focus:border-ink"
              />
              {err && <p className="mt-2 text-[12px] font-semibold text-danger">{err}</p>}
            </div>
            <div className="overflow-y-auto px-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-3">
              {list === null ? (
                <p className="py-10 text-center text-[13px] text-muted">Chargement des personnages…</p>
              ) : shown.length === 0 ? (
                <p className="py-10 text-center text-[13px] text-muted">{searching ? "Recherche dans toute la série…" : list.length ? "Aucun personnage ne correspond." : "Aucun personnage disponible."}</p>
              ) : (
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                  {shown.map((c) => {
                    const on = chosen.has(c.id);
                    return (
                      <button key={c.id} type="button" onClick={() => void toggle(c)} aria-pressed={on} className="flex min-w-0 flex-col gap-1 text-left">
                        <span className="relative block">
                          <Portrait name={c.name} src={c.image} className={`aspect-[3/4] w-full rounded-[4px] border-2 ${on ? "border-violet" : "border-ink"}`} />
                          {on && (
                            <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-violet text-[11px] font-bold text-white">✓</span>
                          )}
                        </span>
                        <span className="line-clamp-2 text-[10.5px] font-bold leading-tight text-ink">{c.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/** Personnages favoris d'un membre (tous mangas confondus), pour son profil manga : le top 5, et tout le classement dans une fenêtre. */
export function MemberFavoriteCharacters({ memberId, isOwn }: { memberId: string; isOwn: boolean }) {
  const TOP = 4;
  const [rows, setRows] = useState<Row[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const rank = (a: Row, b: Row) => (a.profile_position ?? 9999) - (b.profile_position ?? 9999) || b.id - a.id;

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("manga_favorite_characters").select("*").eq("user_id", memberId).limit(100);
    if (!error) setRows(((data ?? []) as Row[]).sort(rank));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberId]);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!all) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setAll(false);
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", onKey); };
  }, [all]);

  const reorder = async (from: number, to: number) => {
    if (from === to) return;
    const next = [...rows];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    const ranked = next.map((x, k) => ({ ...x, profile_position: k + 1 }));
    const changed = ranked.filter((x) => rows.find((r) => r.id === x.id)?.profile_position !== x.profile_position);
    setRows(ranked);
    setErr(null);
    const res = await Promise.all(changed.map((x) => supabase.from("manga_favorite_characters").update({ profile_position: x.profile_position }).eq("id", x.id).eq("user_id", memberId)));
    if (res.some((r) => r.error)) { setErr("Impossible d'enregistrer le classement pour le moment."); void load(); }
  };
  const top = rows.slice(0, TOP);
  const dTop = useDragReorder(top.length, isOwn, (from, to) => void reorder(from, to));
  const dAll = useDragReorder(all ? rows.length : 0, isOwn, (from, to) => void reorder(from, to));

  const grid = (list: Row[], d: ReturnType<typeof useDragReorder>, canDrag: boolean, cols = "grid-cols-4 gap-2.5") => (
    <div className={`grid ${cols}`}>
      {list.map((r, i) => {
        const dragging = d.drag?.from === i;
        const target = d.drag && d.drag.to === i && d.drag.from !== i;
        return (
          <div
            key={r.id}
            ref={(el) => { d.cells.current[i] = el; }}
            {...d.bind(i)}
            className={`flex min-w-0 select-none flex-col gap-1 ${canDrag ? "cursor-grab touch-none" : ""} ${dragging ? "relative z-10 cursor-grabbing" : ""}`}
            style={dragging ? { transform: `translate(${d.drag!.dx}px, ${d.drag!.dy}px) scale(1.06)`, transition: "none" } : { transition: "transform 150ms" }}
          >
            <span className="relative block">
              <Portrait name={r.name} src={r.image_url} className={`pointer-events-none aspect-[3/4] w-full rounded-[4px] border-2 ${target ? "border-violet opacity-70" : "border-ink"} ${dragging ? "shadow-[0_8px_18px_rgba(0,0,0,0.35)]" : ""}`} />
              <span className="nums absolute left-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-ink bg-card px-1 text-[10px] font-bold leading-none text-ink">{i + 1}</span>
            </span>
            <p className="line-clamp-2 text-center text-[10px] font-bold leading-tight text-ink">{r.name}</p>
            {isOwn ? <p className="line-clamp-1 text-center text-[9px] text-muted">{r.manga_title}</p> : <Link href={r.manga_id ? `/manga/${r.manga_id}` : "#"} className="line-clamp-1 text-center text-[9px] text-muted hover:text-ink">{r.manga_title}</Link>}
          </div>
        );
      })}
    </div>
  );

  if (rows.length === 0 && !isOwn) return null;
  return (
    <section className="flex min-w-0 flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-serif text-[17px] text-ink">
          {isOwn ? "Mes personnages favoris" : "Personnages favoris"}{" "}
          {rows.length > 0 && <span className="font-sans text-xs font-normal text-muted">({rows.length})</span>}
        </h2>
        {rows.length > TOP && <button onClick={() => setAll(true)} className="text-[12px] font-bold text-muted hover:text-ink">Voir plus</button>}
      </div>
      {rows.length === 0 ? (
        <p className="manga-panel p-3.5 text-[12.5px] text-muted">Ajoute tes personnages favoris depuis la page d&apos;un manga de ta mangathèque.</p>
      ) : (
        <>
          {grid(top, dTop, isOwn && top.length > 1)}
          {isOwn && rows.length > 1 && <p className="text-[10.5px] text-muted">{rows.length > TOP ? "Ton top 4 : glisse un portrait pour le classer, ou « Voir plus » pour tous les ranger." : "Garde le doigt sur un portrait et glisse-le pour classer : 1 = ton préféré."}</p>}
          {err && !all && <p className="text-[12px] font-semibold text-danger">{err}</p>}
        </>
      )}

      {all && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-ink/40 md:items-center" onClick={() => setAll(false)}>
          <div className="animate-slideUp flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-3xl border-2 border-ink bg-paper md:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 px-5 pt-4">
              <div className="min-w-0">
                <h3 className="font-serif text-lg font-black text-ink">{isOwn ? "Mes personnages favoris" : "Personnages favoris"}</h3>
                <p className="truncate text-[12px] text-muted">{rows.length} personnages{isOwn && rows.length > 1 ? " · glisse pour classer, les 4 premiers sont sur ton profil" : ""}</p>
              </div>
              <button type="button" onClick={() => setAll(false)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-card text-sm text-ink" aria-label="Fermer">✕</button>
            </div>
            {err && <p className="px-5 pt-2 text-[12px] font-semibold text-danger">{err}</p>}
            <div className="overflow-y-auto px-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-4">
              {grid(rows, dAll, isOwn && rows.length > 1, "grid-cols-3 gap-3 sm:grid-cols-4")}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * Proposé après une session de lecture : réarranger le top des personnages favoris de la série, en les glissant.
 * Ne s'affiche que s'il y en a au moins deux ; sinon `onClose` est appelé tout de suite.
 */
export function FavoriteRankPrompt({ mangaId, title, onClose }: { mangaId: number; title: string; onClose: () => void }) {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.id) return;
    supabase.from("manga_favorite_characters").select("*").eq("user_id", user.id).eq("manga_id", mangaId).then(({ data }) => {
      const list = ((data ?? []) as Row[]).sort(byRank);
      if (list.length < 2) onClose();
      else setRows(list);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, mangaId]);

  const reorder = async (from: number, to: number) => {
    if (!rows || from === to || !user?.id) return;
    const next = [...rows];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    const ranked = next.map((x, k) => ({ ...x, position: k + 1 }));
    const changed = ranked.filter((x) => rows.find((r) => r.id === x.id)?.position !== x.position);
    setRows(ranked);
    setErr(null);
    const res = await Promise.all(changed.map((x) => supabase.from("manga_favorite_characters").update({ position: x.position }).eq("id", x.id).eq("user_id", user.id)));
    if (res.some((r) => r.error)) setErr("Impossible d'enregistrer le classement pour le moment.");
  };
  const { drag, cells, bind } = useDragReorder(rows?.length ?? 0, true, (from, to) => void reorder(from, to));

  if (!rows) return null;
  return (
    <div className="fixed inset-0 z-[96] flex items-end justify-center bg-ink/40 sm:items-center" onClick={onClose}>
      <div className="animate-slideUp flex max-h-[90dvh] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-t-3xl border-2 border-ink bg-paper p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div>
          <h3 className="font-serif text-lg font-black text-ink">Ton top persos de {title}</h3>
          <p className="text-[12px] text-muted">Tu viens d&apos;avancer dans ta lecture : ton classement a peut-être changé. Glisse un portrait pour le replacer, 1 = ton préféré.</p>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {rows.map((r, i) => {
            const dragging = drag?.from === i;
            const target = drag && drag.to === i && drag.from !== i;
            return (
              <div
                key={r.id}
                ref={(el) => { cells.current[i] = el; }}
                {...bind(i)}
                className={`flex min-w-0 cursor-grab touch-none select-none flex-col gap-1 ${dragging ? "relative z-10 cursor-grabbing" : ""}`}
                style={dragging ? { transform: `translate(${drag!.dx}px, ${drag!.dy}px) scale(1.06)`, transition: "none" } : { transition: "transform 150ms" }}
              >
                <span className="relative block">
                  <Portrait name={r.name} src={r.image_url} className={`pointer-events-none aspect-[3/4] w-full rounded-[4px] border-2 ${target ? "border-violet opacity-70" : "border-ink"} ${dragging ? "shadow-[0_8px_18px_rgba(0,0,0,0.35)]" : ""}`} />
                  <span className="nums absolute left-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-ink bg-card px-1 text-[10px] font-bold leading-none text-ink">{i + 1}</span>
                </span>
                <p className="line-clamp-2 text-center text-[10.5px] font-bold leading-tight text-ink">{r.name}</p>
              </div>
            );
          })}
        </div>
        {err && <p className="text-[12px] font-semibold text-danger">{err}</p>}
        <button onClick={onClose} className="w-full rounded-2xl bg-violet py-3 text-[14px] font-bold text-cream transition-transform active:scale-[0.98]">C&apos;est bon</button>
        <button onClick={onClose} className="-mt-1 text-center text-[12px] font-semibold text-muted hover:text-ink">Je ne change rien</button>
      </div>
    </div>
  );
}
