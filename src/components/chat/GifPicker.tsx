"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type GifItem = { id: string; title: string; preview: string; url: string };
type Tab = "recent" | "fav" | "gifs" | "stickers";

const RECENT_KEY = "swena-gif-recent";
const FAV_KEY = "swena-gif-fav";
const read = (k: string): GifItem[] => { try { return JSON.parse(localStorage.getItem(k) ?? "[]"); } catch { return []; } };
const write = (k: string, v: GifItem[]) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage plein ou bloqué */ } };

const Star = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9 6.8 19.7l1-5.9L3.5 9.7l5.9-.8z" />
  </svg>
);

/** Choix d'un GIF ou d'un sticker (Giphy) : récents, favoris, tendances et recherche. */
export default function GifPicker({ onPick, onClose }: { onPick: (item: GifItem) => void; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("gifs");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<GifItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recent, setRecent] = useState<GifItem[]>([]);
  const [favs, setFavs] = useState<GifItem[]>([]);
  const [more, setMore] = useState(true);
  const seq = useRef(0);

  useEffect(() => { setRecent(read(RECENT_KEY)); setFavs(read(FAV_KEY)); }, []);

  const fetchPage = useCallback(async (type: "gifs" | "stickers", query: string, offset: number) => {
    const id = ++seq.current;
    setLoading(true); setError(null);
    try {
      const r = await fetch(`/api/gifs?type=${type}&q=${encodeURIComponent(query)}&offset=${offset}`);
      const j = await r.json();
      if (id !== seq.current) return;
      if (!r.ok) { setError(j.error === "unconfigured" ? "Les GIF ne sont pas encore activés sur Swena." : (j.error ?? "Impossible de charger les GIF.")); setItems([]); setMore(false); }
      else { setItems((cur) => (offset ? [...cur, ...j.items] : j.items)); setMore((j.items?.length ?? 0) >= 24); }
    } catch { if (id === seq.current) setError("Impossible de charger les GIF."); }
    if (id === seq.current) setLoading(false);
  }, []);

  // Tendances ou recherche (un court délai pour ne pas interroger à chaque lettre)
  useEffect(() => {
    if (tab !== "gifs" && tab !== "stickers") return;
    const t = setTimeout(() => void fetchPage(tab, q, 0), q ? 350 : 0);
    return () => clearTimeout(t);
  }, [tab, q, fetchPage]);

  const isFav = (id: string) => favs.some((f) => f.id === id);
  const toggleFav = (g: GifItem) => {
    const next = isFav(g.id) ? favs.filter((f) => f.id !== g.id) : [g, ...favs];
    setFavs(next); write(FAV_KEY, next);
  };
  const pick = (g: GifItem) => {
    const next = [g, ...recent.filter((r) => r.id !== g.id)].slice(0, 30);
    setRecent(next); write(RECENT_KEY, next);
    onPick(g);
  };

  const list = tab === "recent" ? recent : tab === "fav" ? favs : items;
  const tabs: { key: Tab; label: string }[] = [
    { key: "recent", label: "Récents" }, { key: "fav", label: "Favoris" }, { key: "gifs", label: "GIF" }, { key: "stickers", label: "Stickers" },
  ];

  return (
    <div className="animate-fadeIn flex h-[300px] shrink-0 flex-col border-t border-line bg-paper">
      <div className="flex items-center gap-2 px-3 pt-2">
        <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto no-scrollbar">
          {tabs.map((t) => (
            <button key={t.key} type="button" onClick={() => { setTab(t.key); setQ(""); }}
              className={`shrink-0 rounded-full px-3 py-1 text-[12.5px] font-semibold transition-colors ${tab === t.key ? "bg-violet text-cream" : "text-muted hover:text-ink"}`}>
              {t.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={onClose} aria-label="Fermer les GIF" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-card hover:text-ink">✕</button>
      </div>
      {(tab === "gifs" || tab === "stickers") && (
        <div className="px-3 pt-2">
          <input
            value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder={tab === "gifs" ? "Rechercher un GIF…" : "Rechercher un sticker…"}
            className="w-full rounded-xl border border-line bg-input px-3 py-2 text-[14px] text-ink outline-none focus:border-violet"
          />
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 pt-2">
        {error ? (
          <p className="py-8 text-center text-[13px] text-muted">{error}</p>
        ) : list.length === 0 && !loading ? (
          <p className="py-8 text-center text-[13px] text-muted">
            {tab === "recent" ? "Les GIF que tu envoies apparaissent ici." : tab === "fav" ? "Touche l'étoile d'un GIF pour le retrouver ici." : "Aucun résultat."}
          </p>
        ) : (
          <div className="columns-2 gap-2">
            {list.map((g) => (
              <div key={g.id} className="group relative mb-2 break-inside-avoid overflow-hidden rounded-xl bg-card">
                <button type="button" onClick={() => pick(g)} className="block w-full" aria-label={g.title || "Envoyer ce GIF"}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={g.preview} alt={g.title} loading="lazy" className="w-full" draggable={false} />
                </button>
                <button type="button" onClick={() => toggleFav(g)} aria-label={isFav(g.id) ? "Retirer des favoris" : "Ajouter aux favoris"}
                  className={`absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/45 ${isFav(g.id) ? "text-white" : "text-white/80"}`}>
                  <Star on={isFav(g.id)} />
                </button>
              </div>
            ))}
          </div>
        )}
        {loading && <p className="py-3 text-center text-[12px] text-muted">Chargement…</p>}
        {!loading && !error && (tab === "gifs" || tab === "stickers") && more && items.length > 0 && (
          <div className="flex justify-center pt-1">
            <button type="button" onClick={() => void fetchPage(tab, q, items.length)} className="rounded-full border border-line px-4 py-1.5 text-[12.5px] font-semibold text-ink-2 hover:text-ink">Voir plus</button>
          </div>
        )}
        <p className="pt-2 text-center text-[10.5px] text-muted">Propulsé par GIPHY</p>
      </div>
    </div>
  );
}
