"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";
import { badgeAction } from "../lib/badgeAction";
import { BADGE_CUTOFF_DATE, type BadgeDef } from "../lib/badges";
import { loadCatalog } from "../lib/explore";
import { CANONICAL_GENRES } from "../lib/genres";

/** « Fiction » et « Non-Fiction » sont des étiquettes : on ne les propose pas comme un genre à lire. */
const LABELS = new Set(["Fiction", "Non-Fiction"]);
const SHOWN = 8;
const genreHref = (g: string) => `/communaute/parcourir?par=genre&genre=${encodeURIComponent(g)}`;

/** Bouton qui mène à l'endroit où gagner le badge. */
export function BadgeActionButton({ def, userId, onDone }: { def: BadgeDef; userId: string; onDone: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const action = badgeAction(def);
  if (!action) return null;

  const go = async () => {
    if (busy) return;
    if (action.event) { onDone(); window.dispatchEvent(new Event(action.event)); return; }
    let href = action.href ?? "/bibliotheque";
    if (action.find) {
      // Le dernier livre terminé qui attend encore une critique ou une note
      setBusy(true);
      const { data } = await supabase.from("books").select("id").eq("user_id", userId).eq("status", "completed")
        .or(action.find === "review" ? "notes.is.null,notes.eq." : "rating.is.null,rating.eq.0")
        .order("date_read", { ascending: false, nullsFirst: false }).limit(1);
      if (data?.[0]) href = `/livre/${data[0].id}`;
    }
    onDone();
    router.push(href);
  };

  return (
    <button type="button" onClick={() => void go()} disabled={busy}
      className="w-full rounded-2xl bg-violet py-3 text-sm font-bold text-cream transition-[opacity,transform] duration-[140ms] hover:opacity-90 active:scale-[0.98] disabled:opacity-60">
      {action.label}
    </button>
  );
}

const chip = "rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-transform duration-[140ms] active:scale-95";

/** Badges de genres : ceux déjà lus, et ceux qu'il reste à découvrir (un appui ouvre les livres du genre). */
export function BadgeGenres({ def, userId, onDone }: { def: BadgeDef; userId: string; onDone: () => void }) {
  const [state, setState] = useState<{ read: [string, number][]; left: string[] } | null>(null);
  const [all, setAll] = useState(false);
  const [showRead, setShowRead] = useState(false);
  const on = def.type === "genre" && !def.masked;
  const specialist = def.id === "genre-specialist";

  useEffect(() => {
    if (!on) return;
    let off = false;
    (async () => {
      // Même décompte que le badge : livres terminés, suivis dans Swena depuis son lancement
      const [{ data: logs }, { data: books }, catalog] = await Promise.all([
        supabase.from("reading_logs").select("book_id").eq("user_id", userId).gte("date", BADGE_CUTOFF_DATE),
        supabase.from("books").select("id, genre").eq("user_id", userId).eq("status", "completed"),
        loadCatalog(userId),
      ]);
      if (off) return;
      const active = new Set(((logs ?? []) as { book_id: number }[]).map((l) => l.book_id));
      const read = new Map<string, number>();
      for (const b of (books ?? []) as { id: number; genre: string | null }[]) {
        if (!b.genre || !active.has(b.id)) continue;
        for (const g of new Set(b.genre.split(/[,;]+/).map((x) => x.trim()).filter(Boolean))) read.set(g, (read.get(g) ?? 0) + 1);
      }
      const offer = new Map<string, number>();
      for (const b of catalog) if (b.cover) for (const g of b.genres) offer.set(g, (offer.get(g) ?? 0) + 1);
      setState({
        read: [...read].sort((a, b) => b[1] - a[1]),
        left: CANONICAL_GENRES.filter((g) => !LABELS.has(g) && !read.has(g) && offer.has(g)).sort((a, b) => offer.get(b)! - offer.get(a)!),
      });
    })().catch(() => {});
    return () => { off = true; };
  }, [on, userId]);

  if (!on || !state) return null;

  if (specialist) {
    const best = state.read.filter(([g]) => !LABELS.has(g)).slice(0, 3);
    if (!best.length) return null;
    return (
      <div className="mt-4">
        <p className="text-[12.5px] font-semibold text-ink">Tes genres les plus avancés</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {best.map(([g, n]) => <Link key={g} href={genreHref(g)} onClick={onDone} className={`${chip} border-violet/40 bg-violet-soft text-violet-deep`}>{g} {Math.min(n, def.targetValue)}/{def.targetValue}</Link>)}
        </div>
      </div>
    );
  }

  const left = all ? state.left : state.left.slice(0, SHOWN);
  return (
    <div className="mt-4 flex flex-col gap-3">
      {left.length > 0 && (
        <div>
          <p className="text-[12.5px] font-semibold text-ink">Genres que tu n&apos;as pas encore lus</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {left.map((g) => <Link key={g} href={genreHref(g)} onClick={onDone} className={`${chip} border-violet/40 bg-violet-soft text-violet-deep`}>{g}</Link>)}
            {state.left.length > SHOWN && (
              <button type="button" onClick={() => setAll((v) => !v)} className={`${chip} border-line bg-card text-ink-2`}>{all ? "Réduire" : `+ ${state.left.length - SHOWN}`}</button>
            )}
          </div>
        </div>
      )}
      {state.read.length > 0 && (
        <div>
          <button type="button" onClick={() => setShowRead((v) => !v)} aria-expanded={showRead} className="text-[12px] font-medium text-muted underline-offset-2 hover:underline">
            {showRead ? "Masquer les genres déjà lus" : `Voir les ${state.read.length} déjà lus`}
          </button>
          {showRead && <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-2">{state.read.map(([g]) => g).join(", ")}</p>}
        </div>
      )}
    </div>
  );
}
