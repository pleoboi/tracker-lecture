"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { lockedRoomIds } from "../../lib/clubProgress";
import { useAuth } from "../../lib/auth-context";
import { shortTime } from "../../lib/chat";

export type Group = {
  clubId: string;
  name: string;
  cover: string | null;
  color: string | null;
  /** Dernier salon où l'on a écrit : on y arrive directement. */
  roomId: string | null;
  last: { text: string; at: string; author: string } | null;
  unread: number;
  sortAt: string;
};

type Club = { id: string; name: string; cover_url: string | null; theme_color: string | null; last_activity_at: string | null };
type Msg = { id: string; room_id: string; club_id: string; user_id: string; content: string; created_at: string };

/**
 * Messages des clubs (book clubs) dont on est membre : dernier message de chacun et nombre de
 * messages non lus. `enabled` évite de charger tant que la messagerie est fermée.
 */
export function useGroups(enabled = true) {
  const { user } = useAuth();
  const me = user?.id;
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!me) return;
    const { data: mem } = await supabase.from("book_club_members").select("club_id, joined_at").eq("user_id", me);
    const members = (mem ?? []) as { club_id: string; joined_at: string }[];
    if (!members.length) { setGroups([]); setLoading(false); return; }
    const ids = members.map((m) => m.club_id);
    const joined = new Map(members.map((m) => [m.club_id, m.joined_at]));

    const [{ data: cl }, { data: ms }, { data: rd }, locked] = await Promise.all([
      supabase.from("book_clubs").select("id, name, cover_url, theme_color, last_activity_at").in("id", ids),
      supabase.from("book_club_messages").select("id, room_id, club_id, user_id, content, created_at").in("club_id", ids).order("created_at", { ascending: false }).limit(300),
      supabase.from("book_club_room_reads").select("room_id, last_read_at").eq("user_id", me),
      lockedRoomIds(ids, me),
    ]);
    const clubs = (cl ?? []) as Club[];
    const msgs = (ms ?? []) as Msg[];
    const reads = new Map(((rd ?? []) as { room_id: string; last_read_at: string }[]).map((r) => [r.room_id, r.last_read_at]));

    const lastBy = new Map<string, Msg>();
    const unread = new Map<string, number>();
    // Salons avec des non lus, par club : on ouvre directement le bon salon s'il n'y en a qu'un.
    const unreadRooms = new Map<string, Set<string>>();
    for (const m of msgs) {
      if (!lastBy.has(m.club_id)) lastBy.set(m.club_id, m);
      if (m.user_id === me || locked.has(m.room_id)) continue;
      const since = reads.get(m.room_id) ?? joined.get(m.club_id) ?? "";
      if (m.created_at > since) {
        unread.set(m.club_id, (unread.get(m.club_id) ?? 0) + 1);
        if (!unreadRooms.has(m.club_id)) unreadRooms.set(m.club_id, new Set());
        unreadRooms.get(m.club_id)!.add(m.room_id);
      }
    }
    const authorIds = [...new Set([...lastBy.values()].map((m) => m.user_id))];
    const { data: profs } = authorIds.length ? await supabase.from("user_profiles").select("id, display_name").in("id", authorIds) : { data: [] };
    const names = new Map(((profs ?? []) as { id: string; display_name: string }[]).map((p) => [p.id, p.display_name]));

    const list: Group[] = clubs.map((c) => {
      const m = lastBy.get(c.id);
      const ur = unreadRooms.get(c.id);
      // Non lus dans un seul salon : ce salon. Dans plusieurs : la page du club (pastilles par salon).
      const roomId = ur ? (ur.size === 1 ? [...ur][0] : null) : m?.room_id ?? null;
      return {
        clubId: c.id,
        name: c.name,
        cover: c.cover_url,
        color: c.theme_color,
        roomId,
        last: m ? { text: m.content, at: m.created_at, author: m.user_id === me ? "Toi" : names.get(m.user_id) ?? "Membre" } : null,
        unread: unread.get(c.id) ?? 0,
        sortAt: m?.created_at ?? c.last_activity_at ?? joined.get(c.id) ?? "",
      };
    });
    list.sort((a, b) => b.sortAt.localeCompare(a.sortAt));
    setGroups(list);
    setLoading(false);
  }, [me]);

  useEffect(() => {
    if (!enabled) return;
    void load();
    // Rafraîchi toutes les 60 s seulement si l'onglet est visible, et dès qu'on y revient
    const t = setInterval(() => { if (!document.hidden) void load(); }, 60000);
    const onFocus = () => void load();
    const onVisible = () => { if (!document.hidden) void load(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("swena:club-read", onFocus);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("swena:club-read", onFocus);
    };
  }, [enabled, load]);

  return { groups, loading, unread: groups.reduce((s, g) => s + g.unread, 0) };
}

/** Onglets « Privé » et « Groupes » de la messagerie. */
export function MessageTabs({ tab, onTab, privateUnread, groupUnread }: {
  tab: "prive" | "groupes";
  onTab: (t: "prive" | "groupes") => void;
  privateUnread: number;
  groupUnread: number;
}) {
  const items = [
    { id: "prive" as const, label: "Privé", n: privateUnread },
    { id: "groupes" as const, label: "Groupes", n: groupUnread },
  ];
  return (
    <div role="tablist" aria-label="Type de messages" className="flex gap-1.5 px-3 pb-2 pt-2.5">
      {items.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={tab === t.id}
          onClick={() => onTab(t.id)}
          className={`flex flex-1 items-center justify-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-[background-color,color,border-color,transform] duration-[140ms] active:scale-[0.97] ${
            tab === t.id ? "border-violet bg-violet text-cream" : "border-line bg-card text-ink-2 hover:border-violet/50"}`}
        >
          {t.label}
          {t.n > 0 && (
            <span className={`flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold ${tab === t.id ? "bg-cream text-violet-deep" : "bg-danger text-white"}`}>
              {t.n > 9 ? "9+" : t.n}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

export default function GroupList({ groups, loading, onSelect, onOpenClub, onDiscover, compact = false }: {
  groups: Group[];
  loading: boolean;
  onSelect: (g: Group) => void;
  /** Ouvre la page du club (livre du moment, jalons, salons). */
  onOpenClub?: (g: Group) => void;
  onDiscover: () => void;
  compact?: boolean;
}) {
  if (loading) return <p className="py-10 text-center text-[12px] font-medium uppercase tracking-wider text-muted">Chargement…</p>;
  if (!groups.length) {
    return (
      <div className="flex flex-col items-center gap-3 px-8 py-8 text-center">
        <p className="text-[13.5px] text-muted">Tu n&apos;es dans aucun club pour l&apos;instant.</p>
        <button onClick={onDiscover} className="rounded-xl bg-violet px-4 py-2 text-[13px] font-semibold text-cream">Trouver un club</button>
      </div>
    );
  }
  return (
    <ul className="flex flex-col">
      {groups.map((g) => (
        <li key={g.clubId} className="flex items-center hover:bg-paper">
          <button onClick={() => onSelect(g)} className={`flex min-w-0 flex-1 items-center gap-3 text-left ${compact ? "py-2.5 pl-3.5" : "py-3.5 pl-4"} ${onOpenClub ? "pr-1" : compact ? "pr-3.5" : "pr-4"}`}>
            {g.cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={g.cover} alt="" className={`${compact ? "h-10 w-10" : "h-11 w-11"} shrink-0 rounded-xl object-cover`} />
            ) : (
              <span className={`${compact ? "h-10 w-10" : "h-11 w-11"} flex shrink-0 items-center justify-center rounded-xl font-serif text-base font-bold text-cream`} style={{ background: g.color || "var(--color-violet)" }}>
                {g.name[0]?.toUpperCase()}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className={`truncate text-[14px] text-ink ${g.unread ? "font-bold" : "font-semibold"}`}>{g.name}</p>
                {g.last && <span className="shrink-0 text-[11px] text-muted">{shortTime(g.last.at)}</span>}
              </div>
              <div className="flex items-center justify-between gap-2">
                <p className={`truncate text-[12.5px] ${g.unread ? "font-semibold text-ink" : "text-muted"}`}>
                  {g.last ? `${g.last.author} : ${g.last.text}` : "Aucun message pour l'instant"}
                </p>
                {g.unread > 0 && (
                  <span className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-violet px-1 text-[10px] font-bold text-cream">{g.unread > 9 ? "9+" : g.unread}</span>
                )}
              </div>
            </div>
          </button>
          {onOpenClub && (
            <button
              onClick={() => onOpenClub(g)}
              aria-label={`Voir le club ${g.name}`}
              title="Voir le club"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-card text-muted transition-[color,border-color,transform] duration-[140ms] hover:border-violet hover:text-violet-deep active:scale-90 ${compact ? "mr-3" : "mr-4"}`}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
                <path strokeLinecap="round" strokeLinejoin="round" d="M18 18.72a9.09 9.09 0 0 0 3.74-.48 3 3 0 0 0-4.68-2.72m.94 3.2v.03c0 .22-.01.45-.04.67A11.94 11.94 0 0 1 12 21c-2.17 0-4.2-.58-5.96-1.58a6.06 6.06 0 0 1-.04-.7m12 0a5.97 5.97 0 0 0-.94-3.2m0 0A6 6 0 0 0 12 12.75a6 6 0 0 0-5.06 2.77m0 0a3 3 0 0 0-4.68 2.72 8.99 8.99 0 0 0 3.74.48m.94-3.2a5.97 5.97 0 0 0-.94 3.2M15 6.75a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm6 3a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Zm-13.5 0a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Z" />
              </svg>
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
