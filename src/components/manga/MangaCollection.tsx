"use client";

import { useEffect, useMemo, useState } from "react";
import { releasedVolumes, type Manga } from "../../lib/manga";

/**
 * Ma collection papier d'une série : une couverture par tome (celle de l'édition, quand elle est connue),
 * à toucher pour dire « je l'ai ». Les tomes manquants restent en grisé, avec la liste de ce qu'il reste à acheter.
 */
export default function MangaCollection({ manga, onChange }: { manga: Manga; onChange: (owned: number[]) => void }) {
  const owned = useMemo(() => manga.owned_volumes ?? [], [manga.owned_volumes]);
  const known = manga.total_volumes ?? null;
  // Série en cours sans nombre de tomes connu : on propose jusqu'au tome suivant celui qu'on possède ou lit
  const base = Math.max(known ?? 0, manga.current_volume ?? 0, ...owned, 1);
  // Nombre de tomes inconnu : on affiche jusqu'au dernier tome paru d'après MangaDex (gardé en mémoire sur l'appareil)
  const cacheKey = `swena-vcovers2-${manga.id}`;
  const [apiMax, setApiMax] = useState(0);
  const max = known ?? Math.max(base + 1, apiMax, releasedVolumes(manga) ?? 0);
  const volumes = useMemo(() => Array.from({ length: max }, (_, i) => i + 1), [max]);
  const [covers, setCovers] = useState<Record<string, string>>({});
  const [loadingCovers, setLoadingCovers] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const LIMIT = 10;
  const shown = expanded ? volumes : volumes.slice(0, LIMIT);

  // Couvertures et nombre de tomes gardés sur l'appareil : au retour sur la page, tout s'affiche sans rien recharger
  useEffect(() => {
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const c = JSON.parse(raw) as { t: number; covers: Record<string, string>; max: number; done?: number };
        setCovers(c.covers ?? {});
        if (c.max) setApiMax(c.max);
      }
    } catch { /* pas de cache */ }
  }, [cacheKey]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = localStorage.getItem(cacheKey);
        const c = raw ? (JSON.parse(raw) as { t: number; covers: Record<string, string>; max: number; done?: number }) : null;
        // Cache récent et qui couvre la liste affichée : pas besoin de redemander
        if (c && Date.now() - c.t < 3 * 24 * 3600 * 1000 && (c.done ?? 0) >= max && Object.keys(c.covers ?? {}).length > 0) {
          setLoadingCovers(false);
          return;
        }
        const res = await fetch("/api/manga/volume-covers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: volumes.map((volume) => ({ mangaId: manga.id, volume })) }),
        });
        const d = (await res.json()) as { covers?: Record<string, string>; maxVolumes?: Record<string, number> };
        if (cancelled) return;
        const merged = { ...(c?.covers ?? {}), ...(d.covers ?? {}) };
        const mx = Math.max(d.maxVolumes?.[manga.id] ?? 0, c?.max ?? 0);
        setCovers(merged);
        if (mx > 0) setApiMax(mx);
        try { localStorage.setItem(cacheKey, JSON.stringify({ t: Date.now(), covers: merged, max: Math.max(mx, max), done: max })); } catch { /* stockage plein */ }
      } catch { /* sans couvertures, les tuiles numérotées suffisent */ }
      if (!cancelled) setLoadingCovers(false);
    })();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manga.id, max]);

  const has = new Set(owned);
  const toggle = (n: number) => onChange(has.has(n) ? owned.filter((x) => x !== n) : [...owned, n].sort((a, b) => a - b));
  const missing = volumes.filter((n) => !has.has(n));
  const pct = Math.round((owned.length / max) * 100);
  const complete = known != null && owned.length >= known;

  return (
    <section className="flex flex-col gap-3 border-t-2 border-line pt-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-lg text-ink">Ma collection papier</h2>
          <p className="text-[12px] text-muted">
            {complete ? "Collection complète" : known ? `${owned.length} tome${owned.length > 1 ? "s" : ""} sur ${known}` : `${owned.length} tome${owned.length > 1 ? "s" : ""} (série en cours de parution)`}
          </p>
        </div>
        <span className="nums font-serif text-2xl font-black text-ink">{pct}<span className="text-sm font-semibold text-muted"> %</span></span>
      </div>
      <div className="h-2 overflow-hidden rounded-full border-2 border-ink bg-card">
        <div className="manga-tone-band h-full transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>

      <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-6 md:grid-cols-8">
        {shown.map((n) => {
          const on = has.has(n);
          const src = covers[`${manga.id}-${n}`];
          return (
            <button
              key={n}
              type="button"
              onClick={() => toggle(n)}
              aria-pressed={on}
              aria-label={`Tome ${n}${on ? ", possédé" : ", non possédé"}`}
              className="group flex min-w-0 flex-col gap-1 text-left"
            >
              <span className={`relative block aspect-[2/3] overflow-hidden rounded-[4px] border-2 transition-all duration-200 ${on ? "border-ink shadow-[2px_2px_0_var(--color-ink)]" : "border-line"}`}>
                {src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={src} alt="" loading="lazy" decoding="async" className={`h-full w-full object-cover transition-all duration-200 ${on ? "" : "opacity-40 grayscale group-hover:opacity-70"}`} />
                ) : (
                  <span className={`flex h-full w-full items-center justify-center bg-card font-serif text-xl font-black ${on ? "text-ink" : "text-muted/60"} ${loadingCovers ? "animate-pulse" : ""}`}>{n}</span>
                )}
                {on && (
                  <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-ink bg-violet text-cream">
                    <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7" /></svg>
                  </span>
                )}
              </span>
              <span className={`nums text-center text-[11px] font-bold ${on ? "text-ink" : "text-muted"}`}>T. {n}</span>
            </button>
          );
        })}
      </div>

      {volumes.length > LIMIT && (
        <button type="button" onClick={() => setExpanded((v) => !v)} className="self-center rounded-full border-2 border-ink bg-card px-4 py-1.5 text-[12.5px] font-bold text-ink hover:bg-ink hover:text-paper">
          {expanded ? "Voir moins" : `Voir plus (${volumes.length - LIMIT} autres tomes)`}
        </button>
      )}

      {missing.length > 0 && owned.length > 0 && (
        <p className="text-[12px] leading-relaxed text-ink-2">
          <span className="font-bold text-ink">Il te manque : </span>
          {missing.length > 14 ? `${missing.slice(0, 14).join(", ")} et ${missing.length - 14} autres` : missing.join(", ")}
        </p>
      )}
      <div className="flex gap-4 text-[12px] font-semibold text-muted">
        <button type="button" onClick={() => onChange(volumes)} className="hover:text-ink">Tout cocher</button>
        <button type="button" onClick={() => onChange([])} className="hover:text-ink">Tout décocher</button>
      </div>
    </section>
  );
}
