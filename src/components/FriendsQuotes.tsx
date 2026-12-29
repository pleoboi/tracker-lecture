"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { hydrateQuotes, type Quote } from "../lib/quotes";
import QuoteCard from "./QuoteCard";
import CloudBubble from "./CloudBubble";

const DAYS = 3;

/** Accueil : tes citations publiques et celles des membres que tu suis, sur les 3 derniers jours (rien à afficher : la section disparaît). */
export default function FriendsQuotes({ userId }: { userId: string }) {
  const [quotes, setQuotes] = useState<Quote[] | null>(null);
  const [version, setVersion] = useState(0);

  // Une citation ajoutée ou supprimée : la rangée se met à jour tout de suite
  useEffect(() => {
    const refresh = () => setVersion((v) => v + 1);
    window.addEventListener("swena:quote-added", refresh);
    return () => window.removeEventListener("swena:quote-added", refresh);
  }, []);

  useEffect(() => {
    let off = false;
    (async () => {
      const { data: fol } = await supabase.from("user_follows").select("following_id").eq("follower_id", userId);
      const ids = [userId, ...((fol ?? []) as { following_id: string }[]).map((f) => f.following_id)];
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
  }, [userId, version]);

  if (!quotes?.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-serif text-lg font-semibold italic text-ink">Citations du club</h2>
      <div className="-mx-5 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 pt-1 no-scrollbar md:mx-0 md:px-0">
        {quotes.map((q) => (
          <CloudBubble key={q.id} variant="a" className="w-[250px] shrink-0 snap-start">
            <div className="relative px-4 pb-3">
              <QuoteCard quote={q} me={userId} compact plain onChange={() => setVersion((v) => v + 1)} />
            </div>
          </CloudBubble>
        ))}
      </div>
    </section>
  );
}
