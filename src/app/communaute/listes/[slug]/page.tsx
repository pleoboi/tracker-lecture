"use client";

// Une liste : tous les livres de la liste présents dans Swena, puis ceux qui n'y sont pas encore.
import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "../../../../lib/auth-context";
import { loadCatalog, type CatalogBook } from "../../../../lib/explore";
import { listBySlug, matchList, genreListFromSlug, topRows, TOP_SLUG, TOP_MIN_RATINGS } from "../../../../lib/curatedLists";
import { CANONICAL_GENRES } from "../../../../lib/genres";
import { Cover } from "../../../../components/ui";
import { Chevron } from "../../../../components/explore/ExploreUI";

export default function ListePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const list = listBySlug(slug);
  const { user } = useAuth();
  const router = useRouter();
  const [catalog, setCatalog] = useState<CatalogBook[] | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    if (!user?.id) return;
    let alive = true;
    loadCatalog(user.id).then((c) => { if (alive) setCatalog(c); }).catch(() => { if (alive) setCatalog([]); });
    return () => { alive = false; };
  }, [user?.id]);

  // Une liste de prix (fixe) ou une liste par genre (calculée sur le catalogue)
  const genreList = useMemo(() => {
    if (!catalog || list) return null;
    if (slug === TOP_SLUG) {
      return { title: "Top 500 Swena", blurb: `Les livres classés par note moyenne des membres, mis à jour automatiquement. Il faut au moins ${TOP_MIN_RATINGS} notes pour y figurer.`, rows: topRows(catalog), source: "Calculé en direct sur les notes des membres de Swena" };
    }
    const g = genreListFromSlug(slug, catalog, CANONICAL_GENRES);
    return g ? { ...g, source: "Calculée sur les notes des membres de Swena" } : null;
  }, [catalog, list, slug]);
  const rows = useMemo(() => {
    if (genreList) return genreList.rows;
    if (!list || !catalog) return [];
    const r = matchList(list, catalog);
    // Palmarès par année : le plus récent d'abord
    return list.entries.every((e) => /^\d{4}$/.test(e[0])) ? [...r].reverse() : r;
  }, [list, catalog, genreList]);

  const head = list ? { title: list.title, blurb: list.blurb, source: `Source : ${list.source}` } : genreList ? { title: genreList.title, blurb: genreList.blurb, source: genreList.source } : null;
  if (catalog && !head) return <p className="py-16 text-center text-[13px] text-muted">Cette liste n&apos;existe pas.</p>;
  const found = rows.filter((r) => r.book);
  const read = found.filter((r) => r.book!.mine && r.book!.myStatus === "completed").length;
  const shown = all || genreList ? rows : found;

  return (
    <div className="animate-fadeIn flex flex-col gap-4 pb-10 pt-4">
      <div>
        <button onClick={() => router.back()} className="mb-2 flex items-center gap-1 text-[13px] font-semibold text-muted hover:text-ink">
          <Chevron className="h-3.5 w-3.5 rotate-180" /> Listes
        </button>
        {head && <>
          <h1 className="font-serif text-[28px] font-black leading-tight text-ink">{head.title}</h1>
          <p className="mt-0.5 text-[13.5px] text-ink-2">{head.blurb}</p>
          <p className="mt-0.5 text-[12px] text-muted">{head.source}</p>
        </>}
      </div>
      {!catalog ? <p className="py-10 text-center text-[13px] text-muted">Chargement…</p> : (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="text-[13px] font-semibold text-violet-deep">
              {genreList ? `${rows.length} livres` : `${found.length} sur ${rows.length} dans Swena`}{read > 0 ? ` · ${read} lu${read > 1 ? "s" : ""}` : ""}
            </p>
            {!genreList && <button onClick={() => setAll((v) => !v)} className="rounded-full bg-card px-3.5 py-1.5 text-[12.5px] font-semibold text-ink-2">
              {all ? "Seulement dans Swena" : "Toute la liste"}
            </button>}
          </div>
          {shown.length === 0 && <p className="py-10 text-center text-[13px] text-muted">Aucun livre de cette liste dans Swena pour l&apos;instant.</p>}
          <ul className="grid grid-cols-4 gap-x-3 gap-y-5">
            {shown.map((r, i) => {
              const bk = r.book;
              const tile = bk
                ? <Cover id={bk.id} title={bk.title} coverUrl={bk.cover} className="aspect-[2/3] w-full ring-1 ring-line" rounded="rounded-[3px]" />
                : <div className="flex aspect-[2/3] w-full items-center justify-center rounded-[3px] bg-card p-1 text-center text-[8px] font-semibold leading-tight text-muted ring-1 ring-line">{r.title}</div>;
              const rank = <span className="mt-1 block text-center text-[11px] font-semibold text-muted">{r.label}</span>;
              return (
                <li key={`${r.label}-${i}`} className={bk ? "" : "opacity-60"}>
                  {bk ? <Link href={`/livre/${bk.id}`} className="block active:opacity-80">{tile}{rank}</Link> : <div>{tile}{rank}</div>}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
