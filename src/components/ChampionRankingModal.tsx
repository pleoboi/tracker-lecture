"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth-context";
import { championScope } from "../lib/championScope";
import { fetchAllReadingLogsForChampionDays, computeChampionRanking } from "../lib/championDays";
import { Modal, AvatarImg } from "./ui";

export type Row = { id: string; name: string; avatar: string | null; days: number };

/** Affichage du classement (données déjà chargées) : le champion en vedette, les deux suivants, puis la liste. */
export function ChampionRankingView({ rows, meId, onNavigate }: { rows: Row[]; meId?: string | null; onNavigate?: () => void }) {
  if (rows.length === 0) return <p className="py-10 text-center text-sm text-muted">Personne n&apos;a encore été champion du jour.</p>;

  const rankOf = (r: Row) => rows.findIndex((x) => x.days === r.days) + 1;
  const [leader, ...others] = rows;
  const podium = others.slice(0, 2);
  const rest = others.slice(2);
  const myIndex = meId ? rows.findIndex((r) => r.id === meId) : -1;
  const me = myIndex >= 0 ? rows[myIndex] : null;
  // Écart avec le rang juste au-dessus (premier membre avec plus de jours que moi)
  const above = me ? [...rows].reverse().find((r) => r.days > me.days) : null;

  return (
    <div className="flex flex-col gap-4">
      {/* Champion de tous les temps */}
      <Link
        href={`/membre/${leader.id}`}
        onClick={onNavigate}
        className="relative flex items-center gap-3.5 overflow-hidden rounded-2xl px-4 py-3.5 text-cream shadow-md"
        style={{ background: "linear-gradient(160deg, var(--color-violet-deep) 0%, var(--color-violet) 100%)" }}
      >
        <span className="pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-white/10" />
        <span className="relative shrink-0 rounded-full bg-white/90 p-[2.5px]">
          <AvatarImg url={leader.avatar} name={leader.name} className="h-12 w-12 text-lg" />
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="absolute -right-1 -top-2 rotate-12 text-cream" aria-hidden><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z" /></svg>
        </span>
        <span className="relative min-w-0 flex-1">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-cream/70">Champion général</span>
          <span className="block truncate font-serif text-[17px] font-black leading-tight">{leader.name}{leader.id === meId ? " (toi)" : ""}</span>
        </span>
        <span className="relative shrink-0 text-right">
          <span className="block font-serif text-3xl font-black leading-none">{leader.days}</span>
          <span className="text-[10.5px] font-medium text-cream/70">jour{leader.days > 1 ? "s" : ""}</span>
        </span>
      </Link>

      {/* 2e et 3e */}
      {podium.length > 0 && (
        <div className="grid grid-cols-2 gap-2.5">
          {podium.map((r, i) => (
            <Link key={r.id} href={`/membre/${r.id}`} onClick={onNavigate} className={`flex items-center gap-2.5 rounded-xl border px-2.5 py-2 transition-colors ${r.id === meId ? "border-violet bg-violet-soft" : "border-line bg-card hover:border-violet/50"}`}>
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-line bg-paper font-serif text-[11px] font-black text-ink">{rankOf(r) || i + 2}</span>
              <AvatarImg url={r.avatar} name={r.name} className="h-9 w-9 text-sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-semibold text-ink">{r.name}{r.id === meId ? " (toi)" : ""}</span>
                <span className="text-[11px] text-muted"><span className="font-serif text-[15px] font-black text-ink">{r.days}</span> jour{r.days > 1 ? "s" : ""}</span>
              </span>
            </Link>
          ))}
        </div>
      )}

      {/* Suite */}
      {rest.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
          {rest.map((r) => {
            const mine = r.id === meId;
            return (
              <li key={r.id}>
                <Link href={`/membre/${r.id}`} onClick={onNavigate} className={`flex items-center gap-3 px-3.5 py-2.5 transition-colors ${mine ? "bg-violet-soft" : "hover:bg-violet-soft/50"}`}>
                  <span className="w-5 shrink-0 text-center font-serif text-[14px] font-black text-muted">{rankOf(r)}</span>
                  <AvatarImg url={r.avatar} name={r.name} className="h-9 w-9 text-sm" />
                  <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-ink">{r.name}{mine && <span className="ml-1.5 text-[11px] font-medium text-violet-deep">toi</span>}</span>
                  <span className="shrink-0 text-right"><span className="font-serif text-lg font-black text-ink">{r.days}</span><span className="ml-1 text-[11px] text-muted">j.</span></span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {/* Ma position */}
      {me ? (
        myIndex > 0 && (
          <p className="rounded-2xl border border-violet/30 bg-violet-soft px-4 py-3 text-center text-[12.5px] text-violet-deep">
            Tu es <span className="font-bold">{rankOf(me)}{rankOf(me) === 1 ? "er" : "e"}</span> avec {me.days} jour{me.days > 1 ? "s" : ""}
            {above ? ` · plus que ${above.days - me.days} jour${above.days - me.days > 1 ? "s" : ""} pour dépasser ${above.name.split(" ")[0]}` : ""}.
          </p>
        )
      ) : (
        meId && <p className="text-center text-[12px] text-muted">Tu n&apos;as pas encore de jour champion.</p>
      )}
    </div>
  );
}

/** Classement par nombre de jours « Champion du jour » : tous les membres, ou seulement entre amis (`friendsOnly`). */
export function ChampionRankingList({ onNavigate, friendsOnly = false }: { onNavigate?: () => void; friendsOnly?: boolean }) {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    setRows(null);
    (async () => {
      const [logs, { data: profs }, inScope] = await Promise.all([
        fetchAllReadingLogsForChampionDays(),
        supabase.from("user_profiles").select("id, display_name, avatar_url"),
        championScope(user?.id, friendsOnly),
      ]);
      // Entre amis, chaque jour est rejoué avec mes amis et moi seulement : le champion est celui
      // de nous qui a lu le plus, même si un autre membre de Swena a lu davantage ce jour-là.
      const wins = computeChampionRanking(friendsOnly ? logs.filter((l) => inScope(l.user_id)) : logs);
      const names = new Map(((profs ?? []) as { id: string; display_name: string; avatar_url: string | null }[]).map((p) => [p.id, p]));
      setRows(
        [...wins.entries()]
          .filter(([id]) => inScope(id))
          .map(([id, days]) => ({ id, days, name: names.get(id)?.display_name || "Membre", avatar: names.get(id)?.avatar_url ?? null }))
          .sort((a, b) => b.days - a.days || a.name.localeCompare(b.name)),
      );
    })();
  }, [user?.id, friendsOnly]);

  if (!rows) return <p className="py-10 text-center text-xs font-medium uppercase tracking-wider text-muted">Chargement…</p>;
  return <ChampionRankingView rows={rows} meId={user?.id} onNavigate={onNavigate} />;
}

export default function ChampionRankingModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Classement Champion du jour">
      <ChampionRankingList onNavigate={onClose} />
    </Modal>
  );
}
