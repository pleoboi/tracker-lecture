"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useAuth } from "../../../../../lib/auth-context";
import { supabase } from "../../../../../lib/supabase";
import { fetchMyMangas, fetchMyMangaLogs, type Manga, type MangaLog } from "../../../../../lib/manga";
import Lightbox from "../../../../../components/Lightbox";

/** Les planches préférées d'un membre. Celles marquées « gros spoil » restent floutées pour les autres jusqu'au toucher. */
export default function MangaPanelsPage() {
  const params = useParams();
  const memberId = params.id as string;
  const { user } = useAuth();
  const isOwn = user?.id === memberId;
  const [mangas, setMangas] = useState<Manga[]>([]);
  const [logs, setLogs] = useState<MangaLog[]>([]);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [revealed, setRevealed] = useState<Set<string | number>>(new Set());
  const [view, setView] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchMyMangas(memberId),
      fetchMyMangaLogs(memberId),
      supabase.from("user_profiles").select("display_name").eq("id", memberId).single(),
    ]).then(([ms, ls, prof]) => {
      if (cancelled) return;
      setMangas(ms);
      setLogs(ls);
      setName((prof.data as { display_name?: string } | null)?.display_name ?? "");
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [memberId]);

  const panels = useMemo(
    () => logs.filter((l) => l.panel_url).sort((a, b) => (b.created_at ?? b.date).localeCompare(a.created_at ?? a.date)),
    [logs],
  );
  const byId = useMemo(() => new Map(mangas.map((m) => [m.id, m])), [mangas]);

  return (
    <div className="animate-fadeIn flex min-w-0 flex-col gap-5 pt-4">
      <div className="flex flex-col gap-1">
        <Link href={`/manga/membre/${memberId}`} className="inline-flex w-fit items-center gap-1.5 text-[13px] font-bold text-ink transition-opacity hover:opacity-75">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
          Profil
        </Link>
        <h1 className="font-serif text-3xl leading-tight text-ink sm:text-4xl">{isOwn ? "Mes planches" : `Planches${name ? ` de ${name}` : ""}`}</h1>
        {!loading && <p className="text-[13px] text-muted">{panels.length} planche{panels.length > 1 ? "s" : ""} préférée{panels.length > 1 ? "s" : ""}</p>}
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-muted">Chargement…</p>
      ) : panels.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">
          {isOwn ? "Tu peux garder ta planche préférée en notant une session." : "Aucune planche pour le moment."}
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {panels.map((l) => {
            const hidden = !isOwn && !!l.panel_spoiler && !revealed.has(l.id);
            const m = byId.get(l.manga_id);
            return (
              <div key={l.id} className="flex min-w-0 flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => (hidden ? setRevealed(new Set(revealed).add(l.id)) : setView(l.panel_url as string))}
                  className="relative overflow-hidden rounded-[4px] border-2 border-ink"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={l.panel_url as string} alt="Planche" loading="lazy" decoding="async" className={`aspect-[3/4] w-full object-cover ${hidden ? "scale-110 blur-2xl" : ""}`} />
                  {hidden && (
                    <span className="absolute inset-x-2 top-1/2 -translate-y-1/2 rounded-md bg-black/70 px-2 py-1.5 text-center text-[11px] font-bold leading-tight text-white">
                      Gros spoil<br />Toucher pour voir
                    </span>
                  )}
                  {isOwn && l.panel_spoiler && <span className="absolute left-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[9.5px] font-bold text-white">Spoil</span>}
                </button>
                <div className="min-w-0">
                  {m ? (
                    <Link href={`/manga/${m.id}`} className="block truncate text-[12px] font-bold text-ink hover:underline">{m.title}</Link>
                  ) : null}
                  <p className="text-[11px] text-muted">{l.unit === "chapter" ? "Chapitre" : "Tome"} {l.end_value}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <Lightbox src={view} alt="Planche" onClose={() => setView(null)} />
    </div>
  );
}
