"use client";

import { useEffect, useState } from "react";
import type { Manga } from "../../lib/manga";

type Source = { site: string; url: string; lang: string; langCode: string; official: boolean; chapter?: number; isNext?: boolean };

/** Où lire la série : jusqu'à 3 plateformes légales, avec la langue de chaque lien. */
export default function MangaSources({ manga }: { manga: Manga }) {
  const [data, setData] = useState<{ sources: Source[]; more: number } | null>(null);
  const country = manga.format === "MANHWA" ? "KR" : manga.format === "MANHUA" ? "CN" : "JP";

  useEffect(() => {
    let off = false;
    const q = new URLSearchParams({ title: manga.title, country });
    if (manga.anilist_id) q.set("anilist", String(manga.anilist_id));
    if (manga.mangadex_id) q.set("md", manga.mangadex_id);
    q.set("next", String(Math.floor(manga.current_chapter) + 1));
    fetch(`/api/manga/sources?${q}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (!off) setData(j ?? { sources: [], more: 0 }); })
      .catch(() => { if (!off) setData({ sources: [], more: 0 }); });
    return () => { off = true; };
  }, [manga.id, manga.title, manga.anilist_id, manga.mangadex_id, manga.current_chapter, country]);

  if (!data || !data.sources.length) return null;
  const hasFr = data.sources.some((s) => s.langCode === "fr");
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-[10.5px] font-bold uppercase tracking-wide text-muted">Où lire</h2>
      <div className="flex flex-wrap gap-2">
        {data.sources.map((s) => (
          <a
            key={s.site + s.langCode}
            href={s.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-w-0 flex-col rounded-xl border border-line bg-card px-3 py-2 transition-colors hover:border-ink"
          >
            <span className="truncate text-[13px] font-bold text-ink">
              {s.site}{s.chapter != null ? ` · ${s.isNext ? "reprendre au " : "dernier "}ch. ${Math.floor(s.chapter)}` : ""} →
            </span>
            <span className="text-[11px] text-muted">
              {s.lang}{s.official ? "" : " · scan communautaire"}
            </span>
          </a>
        ))}
      </div>
      {!hasFr && <p className="text-[11.5px] text-muted">Aucune version française officielle trouvée : les liens sont dans une autre langue.</p>}
    </section>
  );
}
