"use client";

import Link from "next/link";
import type { Manga } from "../../lib/manga";
import { MangaCover } from "./MangaUI";

/** Statistiques de ma collection papier de mangas. Visible seulement pour le propriétaire. */
export default function MangaPaperStats({ mangas }: { mangas: Manga[] }) {
  const withTomes = mangas.filter((m) => (m.owned_volumes?.length ?? 0) > 0);
  if (withTomes.length === 0) return null;

  const tomes = withTomes.reduce((n, m) => n + (m.owned_volumes?.length ?? 0), 0);
  const complete = withTomes.filter((m) => m.total_volumes != null && (m.owned_volumes?.length ?? 0) >= m.total_volumes);
  const holes = withTomes
    .filter((m) => m.total_volumes != null && (m.owned_volumes?.length ?? 0) < m.total_volumes)
    .map((m) => ({ m, missing: m.total_volumes! - (m.owned_volumes?.length ?? 0) }))
    .sort((a, b) => a.missing - b.missing)
    .slice(0, 5);
  const top = [...withTomes].sort((a, b) => (b.owned_volumes?.length ?? 0) - (a.owned_volumes?.length ?? 0)).slice(0, 5);
  const readOwned = withTomes.filter((m) => m.status === "completed").length;

  return (
    <section className="manga-panel flex min-w-0 flex-col gap-4 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-serif text-lg text-ink">Ma collection papier</h2>
          <p className="text-[12px] text-muted">{withTomes.length} série{withTomes.length > 1 ? "s" : ""} sur tes étagères</p>
        </div>
        <Link href="/manga/etagere" className="shrink-0 text-[12px] font-bold text-violet-deep hover:underline">Voir mon étagère →</Link>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          { v: tomes.toLocaleString("fr-FR"), l: tomes > 1 ? "tomes possédés" : "tome possédé" },
          { v: withTomes.length, l: "séries" },
          { v: complete.length, l: complete.length > 1 ? "collections complètes" : "collection complète" },
          { v: readOwned, l: "séries finies en papier" },
        ].map((s) => (
          <div key={s.l} className="rounded-[6px] border-2 border-ink px-3 py-2.5">
            <p className="nums font-serif text-2xl text-ink">{s.v}</p>
            <p className="text-[11px] leading-tight text-muted">{s.l}</p>
          </div>
        ))}
      </div>

      <div>
        <p className="mb-2 text-[10.5px] font-bold uppercase tracking-wide text-muted">Les plus grosses collections</p>
        <div className="flex flex-col gap-2">
          {top.map((m) => (
            <Link key={m.id} href={`/manga/${m.id}`} className="flex items-center gap-3">
              <MangaCover id={m.id} title={m.title} coverUrl={m.cover_url} className="h-12 w-8" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-bold text-ink">{m.title}</p>
                <div className="mt-1 h-2 overflow-hidden rounded-[3px] border-2 border-ink">
                  <div className="manga-tone-band h-full" style={{ width: `${Math.min(100, ((m.owned_volumes?.length ?? 0) / Math.max(1, m.total_volumes ?? (m.owned_volumes?.length ?? 1))) * 100)}%` }} />
                </div>
              </div>
              <span className="nums shrink-0 text-[11.5px] font-semibold text-muted">{m.owned_volumes?.length}{m.total_volumes ? ` / ${m.total_volumes}` : ""}</span>
            </Link>
          ))}
        </div>
      </div>

      {holes.length > 0 && (
        <div>
          <p className="mb-2 text-[10.5px] font-bold uppercase tracking-wide text-muted">Les plus proches d&apos;être complètes</p>
          <ul className="flex flex-col gap-1.5">
            {holes.map(({ m, missing }) => (
              <li key={m.id} className="flex items-baseline justify-between gap-3 text-[12.5px]">
                <Link href={`/manga/${m.id}`} className="min-w-0 truncate font-semibold text-ink hover:underline">{m.title}</Link>
                <span className="shrink-0 text-muted">il manque {missing} tome{missing > 1 ? "s" : ""}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
