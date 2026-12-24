"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../lib/supabase";
import { notifyUser } from "../lib/push.client";
import { AvatarImg } from "./ui";

interface Member { id: string; display_name: string; avatar_url?: string | null }
interface Suggestion extends Member { reason: string; score: number }

/** Membres que tu ne suis pas encore : ceux qui te suivent et les amis de tes amis passent en premier. */
export default function HomeSuggestions({ userId, userName }: { userId: string; userName: string }) {
  const [list, setList] = useState<Suggestion[] | null>(null);
  const [followed, setFollowed] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let off = false;
    (async () => {
      const [{ data: profs }, { data: mine }, { data: followers }] = await Promise.all([
        supabase.from("user_profiles").select("id, display_name, avatar_url, created_at"),
        supabase.from("user_follows").select("following_id").eq("follower_id", userId),
        supabase.from("user_follows").select("follower_id").eq("following_id", userId),
      ]);
      const following = new Set(((mine ?? []) as { following_id: string }[]).map((r) => r.following_id));
      const followsMe = new Set(((followers ?? []) as { follower_id: string }[]).map((r) => r.follower_id));
      // Amis de mes amis : qui est suivi par les gens que je suis
      const via = new Map<string, number>();
      if (following.size) {
        const { data: second } = await supabase.from("user_follows").select("following_id").in("follower_id", [...following]);
        for (const r of (second ?? []) as { following_id: string }[]) via.set(r.following_id, (via.get(r.following_id) ?? 0) + 1);
      }
      const out: Suggestion[] = [];
      for (const p of (profs ?? []) as (Member & { created_at: string })[]) {
        if (p.id === userId || following.has(p.id)) continue;
        const common = via.get(p.id) ?? 0;
        const score = (followsMe.has(p.id) ? 100 : 0) + common * 10 + (new Date(p.created_at).getTime() / 1e13);
        const reason = followsMe.has(p.id) ? "Te suit" : common > 0 ? `${common} ami${common > 1 ? "s" : ""} en commun` : "Dans le club";
        out.push({ id: p.id, display_name: p.display_name, avatar_url: p.avatar_url, reason, score });
      }
      out.sort((a, b) => b.score - a.score);
      if (!off) setList(out.slice(0, 8));
    })();
    return () => { off = true; };
  }, [userId]);

  const follow = async (m: Suggestion) => {
    if (busy) return;
    setBusy(m.id);
    const isOn = followed.has(m.id);
    const { error } = isOn
      ? await supabase.from("user_follows").delete().eq("follower_id", userId).eq("following_id", m.id)
      : await supabase.from("user_follows").insert({ follower_id: userId, following_id: m.id });
    if (!error) {
      setFollowed((s) => { const n = new Set(s); if (isOn) n.delete(m.id); else n.add(m.id); return n; });
      if (!isOn) notifyUser(m.id, "Swena", `${userName} s'est abonné à toi`, `/membre/${userId}`, "follows");
    }
    setBusy(null);
  };

  if (!list) return null;

  return (
    <section className="flex flex-col gap-3">
      <div>
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-serif text-lg font-medium text-ink">Des lecteurs à suivre</h2>
          <Link href="/membres" className="shrink-0 text-xs font-medium text-violet-deep">Voir tous les membres →</Link>
        </div>
        <p className="mt-0.5 text-xs text-muted">Suis-les pour voir leur activité sur ton accueil.</p>
      </div>
      {list.length > 0 && (
        <div className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-1 [-webkit-overflow-scrolling:touch]">
          {list.map((m) => {
            const on = followed.has(m.id);
            return (
              <div key={m.id} className="flex w-[150px] shrink-0 flex-col items-center gap-2 rounded-2xl border border-line bg-card p-4">
                <Link href={`/membre/${m.id}`} className="flex min-w-0 flex-col items-center gap-2">
                  <AvatarImg url={m.avatar_url} name={m.display_name} className="h-16 w-16 text-xl font-semibold" />
                  <span className="max-w-[120px] truncate font-serif text-[14px] font-semibold text-ink">{m.display_name}</span>
                  <span className="-mt-1 text-[11px] text-muted">{m.reason}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => follow(m)}
                  disabled={busy === m.id}
                  className={`mt-1 w-full rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition-[transform,background-color,color] duration-[140ms] active:scale-[0.96] ${on ? "border border-line bg-card text-ink-2" : "bg-violet text-cream hover:opacity-90"}`}
                >
                  {on ? "Suivi(e)" : "Suivre"}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
