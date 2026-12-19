"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { hydrateQuotes, type Quote } from "../lib/quotes";
import QuoteCard from "./QuoteCard";
import { CLOUD } from "./SwenaLogo";

const DAYS = 3;

/** Accueil : les citations publiques partagées par les membres que tu suis ces 3 derniers jours (rien à afficher : la section disparaît). */
export default function FriendsQuotes({ userId }: { userId: string }) {
  const [quotes, setQuotes] = useState<Quote[] | null>(null);

  useEffect(() => {
    let off = false;
    (async () => {
      const { data: fol } = await supabase.from("user_follows").select("following_id").eq("follower_id", userId);
      const ids = ((fol ?? []) as { following_id: string }[]).map((f) => f.following_id);
      if (!ids.length) { if (!off) setQuotes([]); return; }
      const { data } = await supabase
        .from("book_quotes")
        .select("*")
        .in("user_id", ids)
        .eq("is_public", true)
        .gte("created_at", new Date(Date.now() - DAYS * 86400000).toISOString())
        .order("created_at", { ascending: false })
        .limit(12);
      const rows = await hydrateQuotes((data ?? []) as Parameters<typeof hydrateQuotes>[0], userId);
      if (!off) setQuotes(rows);
    })();
    return () => { off = true; };
  }, [userId]);

  if (!quotes?.length) return null;
  // Chaque citation dans son petit nuage : les bosses du nuage Swena dépassent du haut de la bulle
  const hump = (left: string, w: number, flip = false) => (
    <svg viewBox="0 0 155 87.23" className="pointer-events-none absolute bottom-full" style={{ left, width: w, marginBottom: -w * 0.3, transform: flip ? "scaleX(-1)" : undefined }} aria-hidden="true">
      <path d={CLOUD[1]} fill="var(--color-violet-soft)" />
    </svg>
  );
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-serif text-lg font-semibold italic text-ink">Citations du club</h2>
      <div className="-mx-5 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 pt-9 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden">
        {quotes.map((q, i) => (
          <div key={q.id} className="relative w-[250px] shrink-0 snap-start rounded-[26px] bg-violet-soft px-4 pb-3 pt-2">
            {hump(i % 2 ? "10%" : "4%", 104, i % 2 === 1)}
            {hump(i % 2 ? "50%" : "42%", 128, i % 2 === 0)}
            <div className="relative">
              <QuoteCard quote={q} me={userId} compact plain />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
