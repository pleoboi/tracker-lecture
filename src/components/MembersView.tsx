"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { supabase } from "../lib/supabase";
import type { Book, ReadingLog } from "../lib/types";
import { mangaProfileHref, volumeEvents, sumVolumeEvents } from "../lib/manga";
import { AvatarImg } from "./ui";
import { useAuth } from "../lib/auth-context";
import { notifyUser } from "../lib/push.client";

interface Profile {
  id: string;
  display_name: string;
  avatar_url?: string | null;
  created_at: string;
}

interface MemberStats {
  completed: number;
  reading: number;
  /** Livres : pages lues. Manga : chapitres lus. */
  total: number;
  /** Manga uniquement : tomes lus. */
  volumes: number;
  avgRating: number | null;
}

type MemberLog = { id: number; user_id: string; manga_id: number; date: string; unit: "chapter" | "volume"; amount: number; end_value: number; volume: number | null };

/** Tous les logs manga (Supabase plafonne à 1000 lignes par requête). */
async function fetchAllMangaLogs() {
  const out: MemberLog[] = [];
  const PAGE = 1000;
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await supabase
      .from("manga_logs")
      .select("id, user_id, manga_id, date, unit, amount, end_value, volume")
      .order("id", { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (error || !data) break;
    out.push(...(data as MemberLog[]));
    if (data.length < PAGE) break;
  }
  return out;
}

/** Annuaire des membres. `manga` : version habillée manga, avec les chiffres manga et le lien vers le profil manga. */
export default function MembersView({ manga = false }: { manga?: boolean }) {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [statsMap, setStatsMap] = useState<Record<string, MemberStats>>({});
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();
  const meId = user?.id;

  // « Amis » = les membres que je suis. Le choix est gardé pendant la visite : en revenant
  // d'un profil, on retrouve la même liste.
  const FILTER_KEY = "swena:members-friends-only";
  const [followingIds, setFollowingIds] = useState<Set<string> | null>(null);
  const [friendsOnly, setFriendsOnly] = useState(false);
  useEffect(() => {
    try { setFriendsOnly(sessionStorage.getItem(FILTER_KEY) === "1"); } catch { /* ignore */ }
  }, []);
  const chooseFilter = (v: boolean) => {
    setFriendsOnly(v);
    try { sessionStorage.setItem(FILTER_KEY, v ? "1" : "0"); } catch { /* ignore */ }
  };
  useEffect(() => {
    if (!meId) return;
    let off = false;
    supabase.from("user_follows").select("following_id").eq("follower_id", meId).then(({ data }) => {
      if (!off) setFollowingIds(new Set(((data ?? []) as { following_id: string }[]).map((r) => r.following_id)));
    });
    return () => { off = true; };
  }, [meId]);

  useEffect(() => {
    const load = async () => {
      const map: Record<string, MemberStats> = {};
      let ps: Profile[] = [];

      if (manga) {
        const [{ data: profs }, { data: mangas }, logs] = await Promise.all([
          supabase.from("user_profiles").select("*").order("created_at", { ascending: true }),
          supabase.from("mangas").select("id, user_id, status, rating, current_volume"),
          fetchAllMangaLogs(),
        ]);
        ps = (profs as Profile[]) || [];
        const ms = (mangas as { id: number; user_id: string; status: string; rating: number | null; current_volume: number }[]) || [];
        ps.forEach((p) => {
          const mine = ms.filter((m) => m.user_id === p.id);
          const rated = mine.filter((m) => Number(m.rating) > 0);
          const myLogs = logs.filter((l) => l.user_id === p.id);
          map[p.id] = {
            completed: mine.filter((m) => m.status === "completed").length,
            reading: mine.filter((m) => m.status === "reading").length,
            total: myLogs.filter((l) => l.unit === "chapter").reduce((s, l) => s + l.amount, 0),
            volumes: sumVolumeEvents(volumeEvents(mine, myLogs)),
            avgRating: rated.length ? rated.reduce((s, m) => s + Number(m.rating), 0) / rated.length : null,
          };
        });
      } else {
        const [{ data: profs }, { data: books }, { data: logs }] = await Promise.all([
          supabase.from("user_profiles").select("*").order("created_at", { ascending: true }),
          supabase.from("books").select("id, user_id, status, rating, pages"),
          supabase.from("reading_logs").select("user_id, pages_read"),
        ]);
        ps = (profs as Profile[]) || [];
        const bs = (books as Pick<Book, "id" | "user_id" | "status" | "rating" | "pages">[]) || [];
        const ls = (logs as Pick<ReadingLog, "user_id" | "pages_read">[]) || [];
        ps.forEach((p) => {
          const userBooks = bs.filter((b) => b.user_id === p.id);
          const completed = userBooks.filter((b) => b.status === "completed");
          const reading = userBooks.filter((b) => b.status === "reading");
          const totalPages = ls.filter((l) => l.user_id === p.id).reduce((sum, l) => sum + (l.pages_read || 0), 0);
          const rated = completed.filter((b) => (b.rating || 0) > 0);
          const avgRating = rated.length > 0 ? rated.reduce((s, b) => s + (b.rating || 0), 0) / rated.length : null;
          map[p.id] = { completed: completed.length, reading: reading.length, total: totalPages, volumes: 0, avgRating };
        });
      }

      setProfiles(ps);
      setStatsMap(map);
      setLoading(false);
    };
    load();
  }, [manga]);

  const [busyId, setBusyId] = useState<string | null>(null);
  const toggleFollow = async (id: string) => {
    if (!meId || busyId || !followingIds) return;
    setBusyId(id);
    const on = followingIds.has(id);
    const { error } = on
      ? await supabase.from("user_follows").delete().eq("follower_id", meId).eq("following_id", id)
      : await supabase.from("user_follows").insert({ follower_id: meId, following_id: id });
    if (!error) {
      setFollowingIds((prev) => { const n = new Set(prev); if (on) n.delete(id); else n.add(id); return n; });
      if (!on) notifyUser(id, "Swena", `${user?.user_metadata?.display_name || user?.email?.split("@")[0] || ""} s'est abonné à toi`, `/membre/${meId}`, "follows");
    }
    setBusyId(null);
  };

  const shown = friendsOnly && followingIds ? profiles.filter((p) => followingIds.has(p.id)) : profiles;

  return (
    <div className="animate-fadeIn flex min-w-0 flex-col gap-6 pt-4">
      <header>
        <h1 className={`font-serif text-3xl text-ink ${manga ? "" : "font-black"}`}>Membres</h1>
        <p className="mt-0.5 text-xs font-medium text-muted">
          {friendsOnly
            ? `${shown.length} ami${shown.length > 1 ? "s" : ""} sur ${profiles.length} lecteur${profiles.length > 1 ? "s" : ""}`
            : `${profiles.length} lecteur${profiles.length > 1 ? "s" : ""} dans ce club`}
        </p>
      </header>

      <div data-tour="members-filter" role="group" aria-label="Afficher" className="flex flex-wrap gap-2">
        {([
          { v: false, label: "Tous les membres", n: profiles.length },
          { v: true, label: "Mes amis", n: followingIds ? profiles.filter((p) => followingIds.has(p.id)).length : null },
        ] as const).map((c) => {
          const on = friendsOnly === c.v;
          return (
            <button
              key={String(c.v)}
              type="button"
              aria-pressed={on}
              onClick={() => chooseFilter(c.v)}
              className={`rounded-full px-4 py-2 text-[13px] font-semibold transition-[transform,background-color,border-color,color] duration-[140ms] ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.96] ${
                manga
                  ? on ? "border-2 border-ink bg-ink text-paper" : "border-2 border-ink bg-card text-ink hover:bg-violet-soft"
                  : on ? "border border-violet bg-violet text-cream" : "border border-line bg-card text-ink-2 hover:border-violet/50"
              }`}
            >
              {c.label}{c.n !== null && !loading ? <span className={on ? "opacity-80" : "text-muted"}> · {c.n}</span> : null}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="py-20 text-center text-xs font-medium uppercase tracking-wider text-muted">
          Chargement…
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-card p-10 text-center">
          {friendsOnly ? (
            <>
              <p className="font-serif text-lg text-ink">Tu ne suis encore personne.</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-muted">Ouvre un profil et touche « S&apos;abonner » : tes amis apparaîtront ici.</p>
              <button type="button" onClick={() => chooseFilter(false)} className="mt-4 rounded-xl bg-violet px-4 py-2 text-[13px] font-semibold text-cream transition-opacity hover:opacity-90">
                Voir tous les membres
              </button>
            </>
          ) : (
            <p className="font-serif text-lg text-ink">Aucun membre pour le moment.</p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
          {shown.map((p) => {
            const s = statsMap[p.id];
            return (
              <div
                key={p.id}
                className={
                  manga
                    ? "manga-panel flex min-w-0 items-center gap-3 p-4 transition-colors hover:bg-violet-soft"
                    : "flex min-w-0 items-center gap-3 rounded-2xl border border-line bg-card p-4 transition-colors hover:border-violet/50"
                }
              >
              <Link
                href={manga ? mangaProfileHref(p.id) : `/membre/${p.id}`}
                className="flex min-w-0 flex-1 items-center gap-4"
              >
                <AvatarImg url={p.avatar_url} name={p.display_name} className="h-12 w-12 shrink-0 text-lg font-semibold" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-serif text-base font-semibold text-ink">{p.display_name}</p>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] font-medium text-muted">
                    {manga ? (
                      <>
                        <span>{s?.completed ?? 0} série{(s?.completed ?? 0) > 1 ? "s" : ""} terminée{(s?.completed ?? 0) > 1 ? "s" : ""}</span>
                        {(s?.reading ?? 0) > 0 && <span>{s!.reading} en cours</span>}
                        <span>{(s?.total ?? 0).toLocaleString("fr-FR")} ch.</span>
                        {(s?.volumes ?? 0) > 0 && <span>{s!.volumes.toLocaleString("fr-FR")} t.</span>}
                      </>
                    ) : (
                      <>
                        <span>{s?.completed ?? 0} livres terminés</span>
                        {(s?.reading ?? 0) > 0 && <span>{s!.reading} en cours</span>}
                        <span>{(s?.total ?? 0).toLocaleString("fr-FR")} pages</span>
                      </>
                    )}
                    {s?.avgRating != null && <span>★ {s.avgRating.toFixed(1).replace(".", ",")}</span>}
                  </div>
                </div>
              </Link>
              {meId && p.id !== meId && followingIds && (() => {
                const on = followingIds.has(p.id);
                return (
                  <button
                    type="button"
                    onClick={() => toggleFollow(p.id)}
                    disabled={busyId === p.id}
                    aria-pressed={on}
                    className={`shrink-0 rounded-full px-4 py-1.5 text-[12.5px] font-semibold transition-[transform,background-color,color] duration-[140ms] active:scale-[0.96] ${
                      on
                        ? "border border-line bg-card text-ink-2"
                        : manga ? "border-2 border-ink bg-ink text-paper" : "bg-violet text-cream hover:opacity-90"
                    }`}
                  >
                    {on ? "Suivi(e)" : "Suivre"}
                  </button>
                );
              })()}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
