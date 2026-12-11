"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "../../../lib/auth-context";
import { fetchMyMangas, type Manga } from "../../../lib/manga";
import MangaShelf from "../../../components/manga/MangaShelf";

export default function MangaEtageresPage() {
  const { user } = useAuth();
  const [mangas, setMangas] = useState<Manga[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    fetchMyMangas(user.id).then((m) => { setMangas(m); setLoading(false); }).catch(() => setLoading(false));
  }, [user]);

  const tomes = mangas.reduce((n, m) => n + (m.owned_volumes?.length ?? 0), 0);
  return (
    <div className="animate-fadeIn flex min-w-0 flex-col gap-5 pt-4">
      <Link href="/manga" className="text-[12px] font-semibold text-muted hover:text-ink">← Mangathèque</Link>
      <header>
        <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-violet-deep">マンガ</p>
        <h1 className="font-serif text-3xl leading-tight text-ink sm:text-4xl">Mon étagère</h1>
        {!loading && <p className="mt-1 text-[12px] font-semibold text-muted">{tomes} tome{tomes > 1 ? "s" : ""} en papier</p>}
      </header>
      {loading ? <p className="py-16 text-center text-xs font-medium uppercase tracking-wider text-muted">Chargement…</p> : <MangaShelf mangas={mangas} />}
    </div>
  );
}
