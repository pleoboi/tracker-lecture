"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Manga } from "../../lib/manga";
import { demographicLabel } from "../../lib/manga";

/**
 * Mon étagère de mangas : tous les tomes possédés, série par série, avec la couverture de chaque tome.
 * Filtres : recherche, genre, catégorie, série, collection complète.
 */
export default function MangaShelf({ mangas }: { mangas: Manga[] }) {
  const owned = useMemo(() => mangas.filter((m) => (m.owned_volumes?.length ?? 0) > 0), [mangas]);
  const [q, setQ] = useState("");
  const [genre, setGenre] = useState("");
  const [demo, setDemo] = useState("");
  const [serie, setSerie] = useState("");
  const [onlyComplete, setOnlyComplete] = useState(false);
  const [covers, setCovers] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<Set<number>>(new Set());

  // Couvertures de tous les tomes possédés, par paquets (celles déjà vues viennent de notre stockage)
  useEffect(() => {
    const items = owned.flatMap((m) => (m.owned_volumes ?? []).map((volume) => ({ mangaId: m.id, volume })));
    let cancelled = false;
    (async () => {
      for (let i = 0; i < items.length && !cancelled; i += 150) {
        try {
          const res = await fetch("/api/manga/volume-covers", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ items: items.slice(i, i + 150) }),
          });
          const d = (await res.json()) as { covers?: Record<string, string> };
          if (!cancelled && d.covers) setCovers((c) => ({ ...c, ...d.covers }));
        } catch { /* les tuiles numérotées suffisent */ }
      }
    })();
    return () => { cancelled = true; };
  }, [owned]);

  const genres = useMemo(() => {
    const m = new Map<string, number>();
    owned.forEach((x) => (x.genres ?? []).forEach((g) => m.set(g, (m.get(g) ?? 0) + 1)));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [owned]);
  const demos = useMemo(() => [...new Set(owned.map((m) => m.demographic).filter(Boolean) as string[])], [owned]);

  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    return owned
      .filter((m) => {
        if (k && !m.title.toLowerCase().includes(k)) return false;
        if (genre && !(m.genres ?? []).includes(genre)) return false;
        if (demo && m.demographic !== demo) return false;
        if (serie && String(m.id) !== serie) return false;
        if (onlyComplete && !(m.total_volumes != null && (m.owned_volumes?.length ?? 0) >= m.total_volumes)) return false;
        return true;
      })
      .sort((a, b) => a.title.localeCompare(b.title, "fr"));
  }, [owned, q, genre, demo, serie, onlyComplete]);

  const totalTomes = shown.reduce((n, m) => n + (m.owned_volumes?.length ?? 0), 0);
  const sel = "rounded-lg border-2 border-line bg-card px-2.5 py-1.5 text-[12px] font-bold text-ink-2 outline-none focus:border-ink";

  if (owned.length === 0) {
    return (
      <p className="rounded-lg border-2 border-dashed border-line px-4 py-10 text-center text-sm text-muted">
        Aucun tome en papier pour l&apos;instant. Sur la fiche d&apos;une série, coche les tomes que tu possèdes.
      </p>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Rechercher une série…"
        className="w-full rounded-xl border-2 border-line bg-input px-3 py-2 text-sm text-ink outline-none focus:border-ink md:w-72"
      />
      <div className="flex flex-wrap items-center gap-2">
        <select value={serie} onChange={(e) => setSerie(e.target.value)} className={sel} aria-label="Série">
          <option value="">Toutes les séries</option>
          {[...owned].sort((a, b) => a.title.localeCompare(b.title, "fr")).map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
        </select>
        {genres.length > 0 && (
          <select value={genre} onChange={(e) => setGenre(e.target.value)} className={sel} aria-label="Genre">
            <option value="">Tous les genres</option>
            {genres.map(([g, n]) => <option key={g} value={g}>{g} ({n})</option>)}
          </select>
        )}
        {demos.length > 0 && (
          <select value={demo} onChange={(e) => setDemo(e.target.value)} className={sel} aria-label="Catégorie">
            <option value="">Toutes les catégories</option>
            {demos.map((d) => <option key={d} value={d}>{demographicLabel(d as Manga["demographic"])}</option>)}
          </select>
        )}
        <button
          onClick={() => setOnlyComplete((v) => !v)}
          aria-pressed={onlyComplete}
          className={`rounded-lg border-2 px-2.5 py-1.5 text-[12px] font-bold ${onlyComplete ? "border-ink bg-ink text-paper" : "border-line bg-card text-ink-2 hover:border-ink"}`}
        >
          Collections complètes
        </button>
      </div>
      <p className="text-[12px] font-semibold text-muted">
        {totalTomes} tome{totalTomes > 1 ? "s" : ""} · {shown.length} série{shown.length > 1 ? "s" : ""}
      </p>

      {shown.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">Aucune série ne correspond.</p>
      ) : (
        shown.map((m) => {
          const vols = m.owned_volumes ?? [];
          const isOpen = open.has(m.id);
          const list = isOpen ? vols : vols.slice(0, 10);
          const total = m.total_volumes;
          return (
            <section key={m.id} className="flex min-w-0 flex-col gap-2 border-t-2 border-line pt-3">
              <div className="flex items-baseline justify-between gap-3">
                <Link href={`/manga/${m.id}`} className="min-w-0 truncate font-serif text-lg text-ink hover:underline">{m.title}</Link>
                <span className="nums shrink-0 text-[12px] font-bold text-muted">
                  {vols.length}{total ? ` / ${total}` : ""} tome{vols.length > 1 ? "s" : ""}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-2 sm:grid-cols-8 md:grid-cols-10">
                {list.map((n) => {
                  const src = covers[`${m.id}-${n}`];
                  return (
                    <Link key={n} href={`/manga/${m.id}`} className="flex min-w-0 flex-col gap-1">
                      <span className="block aspect-[2/3] overflow-hidden rounded-[4px] border-2 border-ink shadow-[2px_2px_0_var(--color-ink)]">
                        {src ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={src} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center bg-card font-serif text-lg font-black text-ink">{n}</span>
                        )}
                      </span>
                      <span className="nums text-center text-[10.5px] font-bold text-muted">T. {n}</span>
                    </Link>
                  );
                })}
              </div>
              {vols.length > 10 && (
                <button
                  onClick={() => setOpen((s) => { const x = new Set(s); if (x.has(m.id)) x.delete(m.id); else x.add(m.id); return x; })}
                  className="self-start text-[12px] font-bold text-muted hover:text-ink"
                >
                  {isOpen ? "Voir moins" : `Voir plus (${vols.length - 10} autres tomes)`}
                </button>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}
