"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { supabase } from "../lib/supabase";
import { BADGE_DEFS, TIER_META, getStatValue, maskSecret, type BadgeDef, type BadgeTier } from "../lib/badges";
import { isMangaBadgeId } from "../lib/mangaBadges";
import { fetchBadgeStats } from "./BadgesSection";
import BookmarkBadge from "./BookmarkArt";
import { artFor } from "../lib/badgeArt";
import { AvatarImg } from "./ui";
import { BadgeActionButton, BadgeGenres } from "./BadgeHelp";
import { todayCollectors, type Collector } from "../lib/collector";

type FriendBadge = { def: BadgeDef; userId: string; name: string; avatar: string | null; at: string };
type NextBadge = { def: BadgeDef; value: number };

const DEF_BY_ID = new Map(BADGE_DEFS.map((d) => [d.id, d]));
const family = (id: string) => id.replace(/-\d+$/, "");

type Detail =
  | { kind: "friend"; def: BadgeDef; name: string; avatar: string | null; at: string }
  | { kind: "next"; def: BadgeDef; value: number }
  | { kind: "collector"; def: BadgeDef; collector: Collector };

/** Petite fenêtre : à quoi correspond ce badge, et qui l'a / où j'en suis. */
function BadgeInfoModal({ detail, userId, owned, onClose }: { detail: Detail; userId: string; owned: boolean; onClose: () => void }) {
  const { def } = detail;
  const meta = TIER_META[def.tier as BadgeTier];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (typeof document === "undefined") return null;
  const missing = detail.kind === "next" ? def.targetValue - detail.value : 0;
  const pct = detail.kind === "next" ? Math.min(100, Math.round((detail.value / def.targetValue) * 100)) : 0;

  return createPortal(
    <div className="fixed inset-0 z-[95] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={def.name}>
      <div className="absolute inset-0 bg-ink/50" onClick={onClose} />
      <div className="animate-fadeUp relative z-10 max-h-[92dvh] w-full max-w-sm overflow-y-auto overscroll-contain rounded-t-[28px] bg-paper shadow-2xl sm:rounded-3xl">
        <div className={`flex flex-col items-center gap-3 px-6 pb-5 pt-7 ${meta.bgClass}`}>
          <BookmarkBadge def={def} unlocked={detail.kind === "friend"} progress={detail.kind === "next" ? detail.value / def.targetValue : undefined} size={190} />
          <div className="text-center">
            <p className={`text-[10px] font-bold uppercase tracking-widest ${meta.textClass}`}>{meta.label}</p>
            <p className="mt-1 font-serif text-2xl font-black leading-tight text-ink">{def.name}</p>
            <p className="mt-1 text-[13.5px] leading-snug text-ink-2">{def.description}</p>
            {!def.masked && <p className="mt-1.5 text-[11px] italic text-muted">{artFor(def).title}, {artFor(def).by}</p>}
          </div>
          <span className={`rounded-xl border px-4 py-1.5 text-sm font-bold ${meta.borderClass} ${meta.textClass}`}>
            +{def.points} points
          </span>
        </div>

        <div className="px-6 pb-2 pt-5">
          {detail.kind === "friend" ? (
            <div className="flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3">
              <AvatarImg url={detail.avatar} name={detail.name} className="h-9 w-9 text-sm" />
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-ink">{detail.name}</p>
                <p className="text-[11.5px] text-muted">
                  a débloqué ce badge le {new Date(detail.at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}
                </p>
              </div>
            </div>
          ) : detail.kind === "collector" ? (
            <div className="rounded-2xl border border-line bg-card px-4 py-3">
              <p className="text-[13px] font-semibold text-ink">{detail.collector.how}.</p>
              <p className="mt-0.5 text-[12px] text-muted">
                {def.id === "event-fri13" ? "C'est aujourd'hui. Il faudra attendre le prochain vendredi 13." : "C'est aujourd'hui. Une seule chance par an."}
              </p>
            </div>
          ) : (
            <div>
              <div className="flex items-baseline justify-between">
                <p className="text-[12.5px] font-semibold text-ink">Ta progression</p>
                <p className="text-[12.5px] font-semibold text-violet-deep">
                  {detail.value.toLocaleString("fr-FR")} / {def.targetValue.toLocaleString("fr-FR")}
                </p>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-violet" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-2 text-[12px] text-muted">Plus que {missing.toLocaleString("fr-FR")} pour le débloquer.</p>
            </div>
          )}
          {owned
            ? detail.kind === "friend" && <p className="mt-3 text-center text-[12px] text-muted">Tu as déjà ce badge, toi aussi.</p>
            : <BadgeGenres def={def} userId={userId} onDone={onClose} />}
        </div>

        <div className="flex flex-col gap-2 px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-4">
          {!owned && <BadgeActionButton def={def} userId={userId} onDone={onClose} />}
          <button
            onClick={onClose}
            className="w-full rounded-2xl border border-line bg-card py-3 text-sm font-semibold text-ink-2 transition-[opacity,transform] duration-[140ms] hover:opacity-90 active:scale-[0.98]"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Bas de l'accueil livres : les derniers badges débloqués par les personnes
 * suivies, et les prochains badges que l'on est près de décrocher.
 */
export default function HomeBadges({ userId }: { userId: string }) {
  const [friends, setFriends] = useState<FriendBadge[] | null>(null);
  const [mine, setMine] = useState<Set<string>>(new Set());
  const [next, setNext] = useState<NextBadge[] | null>(null);
  const [collectors, setCollectors] = useState<Collector[]>([]);
  const [detail, setDetail] = useState<Detail | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      // Derniers badges des personnes suivies
      const { data: follows } = await supabase.from("user_follows").select("following_id").eq("follower_id", userId);
      const ids = ((follows ?? []) as { following_id: string }[]).map((f) => f.following_id);
      let list: FriendBadge[] = [];
      if (ids.length) {
        const { data: rows } = await supabase
          .from("user_badges")
          .select("user_id, badge_id, unlocked_at")
          .in("user_id", ids)
          .order("unlocked_at", { ascending: false })
          .limit(40);
        const picked = ((rows ?? []) as { user_id: string; badge_id: string; unlocked_at: string }[])
          .filter((r) => !isMangaBadgeId(r.badge_id) && DEF_BY_ID.has(r.badge_id))
          .slice(0, 10);
        if (picked.length) {
          const { data: people } = await supabase
            .from("user_profiles")
            .select("id, display_name, avatar_url")
            .in("id", [...new Set(picked.map((p) => p.user_id))]);
          const byId = new Map(((people ?? []) as { id: string; display_name: string; avatar_url: string | null }[]).map((p) => [p.id, p]));
          list = picked.map((p) => ({
            def: DEF_BY_ID.get(p.badge_id)!,
            userId: p.user_id,
            name: byId.get(p.user_id)?.display_name ?? "Membre",
            avatar: byId.get(p.user_id)?.avatar_url ?? null,
            at: p.unlocked_at,
          }));
        }
      }
      if (!cancelled) setFriends(list);
    })().catch(() => { if (!cancelled) setFriends([]); });

    (async () => {
      // Prochains badges : le palier suivant de chaque famille, classés par avancement
      const [{ data: mine }, stats] = await Promise.all([
        supabase.from("user_badges").select("badge_id").eq("user_id", userId),
        fetchBadgeStats(userId),
      ]);
      const unlocked = new Set(((mine ?? []) as { badge_id: string }[]).map((r) => r.badge_id));
      if (!cancelled) { setCollectors(todayCollectors(unlocked)); setMine(unlocked); }
      const today = new Date().toISOString().slice(0, 10);
      const firstLockedOfFamily = new Map<string, BadgeDef>();
      for (const def of BADGE_DEFS) {
        if (unlocked.has(def.id) || def.isSpecial) continue;
        if ((def.startDate && def.startDate > today) || (def.endDate && def.endDate < today)) continue;
        const fam = family(def.id);
        const cur = firstLockedOfFamily.get(fam);
        if (!cur || def.tier < cur.tier) firstLockedOfFamily.set(fam, def);
      }
      const candidates = [...firstLockedOfFamily.values()]
        .map((def) => ({ def, value: getStatValue(def, stats) }))
        .filter((c) => c.value > 0 && c.value < c.def.targetValue)
        .sort((a, b) => b.value / b.def.targetValue - a.value / a.def.targetValue)
        .slice(0, 3);
      if (!cancelled) setNext(candidates);
    })().catch(() => { if (!cancelled) setNext([]); });

    return () => { cancelled = true; };
  }, [userId]);

  if (friends === null || next === null) return null;
  if (friends.length === 0 && next.length === 0 && collectors.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-lg font-semibold italic text-ink">Badges</h2>
        <Link href={`/membre/${userId}/badges`} className="text-xs font-medium text-violet-deep">Mes badges →</Link>
      </div>

      {/* Les miens, bientôt débloqués : une seule ligne */}
      {next.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-[12px] text-muted">Bientôt débloqués</p>
          <div className="grid grid-cols-3 gap-2">
            {next.map(({ def, value }) => (
              <button
                key={def.id}
                type="button"
                onClick={() => setDetail({ kind: "next", def, value })}
                className="flex min-w-0 flex-col items-center gap-1.5 rounded-2xl border border-line bg-card px-2 py-2.5 text-center transition-colors duration-[140ms] hover:border-violet/40"
              >
                <BookmarkBadge def={def} unlocked={false} progress={value / def.targetValue} size={56} />
                <span className="w-full truncate text-[11.5px] font-semibold text-ink">{def.name}</span>
                <span className="h-1 w-full overflow-hidden rounded-full bg-line">
                  <span className="block h-full rounded-full bg-violet" style={{ width: `${Math.min(100, Math.round((value / def.targetValue) * 100))}%` }} />
                </span>
                <span className="text-[10.5px] font-semibold text-violet-deep">
                  {value.toLocaleString("fr-FR")} / {def.targetValue.toLocaleString("fr-FR")}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Collector : affiché seulement le jour où on peut le gagner */}
      {collectors.map((c) => (
        <button
          key={c.def.id}
          type="button"
          onClick={() => setDetail({ kind: "collector", def: c.def, collector: c })}
          className="flex items-center gap-3 rounded-2xl border border-violet bg-violet-soft px-3 py-2.5 text-left"
        >
          <BookmarkBadge def={c.def} unlocked={false} size={52} />
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-semibold text-violet-deep">À gagner aujourd&apos;hui seulement</span>
            <span className="block truncate text-[13.5px] font-semibold text-ink">{c.def.name}</span>
            <span className="block text-[12px] leading-snug text-ink-2">{c.how}</span>
          </span>
        </button>
      ))}

      {/* Ceux des amis : bande à faire défiler, sans cadre */}
      {friends.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-[12px] text-muted">Derniers badges de tes amis</p>
          <div className="flex gap-2 no-scrollbar overflow-x-auto pb-1 [-webkit-overflow-scrolling:touch]">
            {friends.map((f) => ({ ...f, def: maskSecret(f.def, mine) })).map((b) => (
              <button
                key={`${b.userId}-${b.def.id}`}
                type="button"
                onClick={() => setDetail({ kind: "friend", def: b.def, name: b.name, avatar: b.avatar, at: b.at })}
                className="flex w-[84px] shrink-0 flex-col items-center gap-1 py-1 text-center transition-opacity duration-[140ms] hover:opacity-80"
              >
                <BookmarkBadge def={b.def} unlocked size={56} />
                <span className="mt-0.5 w-full truncate text-[11.5px] font-semibold text-ink">{b.def.name}</span>
                <span className="flex max-w-full items-center gap-1">
                  <AvatarImg url={b.avatar} name={b.name} className="h-3.5 w-3.5 text-[7px]" />
                  <span className="truncate text-[10.5px] text-muted">{b.name}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      {detail && <BadgeInfoModal detail={detail} userId={userId} owned={mine.has(detail.def.id)} onClose={() => setDetail(null)} />}
    </section>
  );
}
