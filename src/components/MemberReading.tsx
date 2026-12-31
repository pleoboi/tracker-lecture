"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { bookKey } from "../lib/quiz";
import { formatDateYear } from "../lib/books";
import { hydrateQuotes, type Quote } from "../lib/quotes";
import { AvatarImg } from "./ui";
import QuoteCard from "./QuoteCard";
import RatingEvolutionChart from "./RatingEvolutionChart";

export type SessionNote = { date: string; session_notes: string | null; session_photo_url: string | null };
export type MemberReadingData = {
  ratings: { page_at: number; rating: number }[];
  quotes: Quote[];
  notes: SessionNote[];
  firstDate: string | null;
  lastDate: string | null;
  sessions: number;
};
type Who = { userId: string; bookId: number; displayName: string; avatarUrl: string | null; status: string; rating: number | null; review: string | null; progress: number; pages: number; dateRead: string | null };

export const memberStatus = (s: string) =>
  s === "completed" ? "A terminé ce livre" : s === "to-read" ? "Veut lire ce livre" : s === "paused" ? "Lecture en pause" : "En cours de lecture";

/** Tout ce qu'un membre a partagé sur un livre : notes au fil des pages, citations et notes de session publiques. */
export function useMemberReading(who: { userId: string; bookId: number } | null, title: string | undefined, me: string | undefined): MemberReadingData | null {
  const uid = who?.userId, bookId = who?.bookId;
  const id = `${uid}:${bookId}`;
  const [state, setState] = useState<{ id: string; data: MemberReadingData } | null>(null);

  useEffect(() => {
    if (!uid || !bookId || !title || !me) return;
    let off = false;
    const ratings = supabase.auth.getSession().then(async ({ data }) => {
      const res = await fetch(`/api/books/member-ratings?livre=${bookId}`, { headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` } });
      return res.ok ? ((await res.json()) as { ratings: MemberReadingData["ratings"] }).ratings : [];
    }).catch(() => []);
    (async () => {
      const [r, q, n, d] = await Promise.all([
        ratings,
        supabase.from("book_quotes").select("*").eq("user_id", uid).eq("is_public", true).or(`book_id.eq.${bookId},book_key.eq."${bookKey(title)}"`).order("page", { ascending: true, nullsFirst: false }),
        supabase.from("reading_logs").select("date, session_notes, session_photo_url").eq("book_id", bookId).eq("user_id", uid)
          .or("session_private.is.null,session_private.eq.false").or("session_notes.not.is.null,session_photo_url.not.is.null").order("date", { ascending: true }),
        supabase.from("reading_logs").select("date").eq("book_id", bookId).eq("user_id", uid).order("date", { ascending: true }),
      ]);
      const quotes = await hydrateQuotes((q.data ?? []) as Parameters<typeof hydrateQuotes>[0], me);
      const dates = ((d.data ?? []) as { date: string }[]).map((x) => x.date);
      if (!off) setState({ id: `${uid}:${bookId}`, data: {
        ratings: r, quotes, notes: ((n.data ?? []) as SessionNote[]).filter((x) => x.session_notes || x.session_photo_url),
        firstDate: dates[0] ?? null, lastDate: dates[dates.length - 1] ?? null, sessions: dates.length,
      } });
    })();
    return () => { off = true; };
  }, [uid, bookId, title, me]);

  return state?.id === id ? state.data : null;
}

const plural = (n: number, s: string) => `${n} ${s}${n > 1 ? "s" : ""}`;

/** Fiche livre ouverte depuis la lecture d'un ami : résumé de sa lecture, un appui ouvre tout le détail. */
export function MemberReadingCard({ who, data, onOpen }: { who: Who; data: MemberReadingData | null; onOpen: () => void }) {
  const parts = data ? [
    data.ratings.length > 1 ? plural(data.ratings.length, "note") + " au fil des pages" : null,
    data.quotes.length ? plural(data.quotes.length, "citation") : null,
    who.review ? "son avis" : null,
    data.notes.length ? plural(data.notes.length, "note") + " de session" : null,
  ].filter(Boolean) : [];
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-2xl border border-violet/30 bg-violet-soft p-3.5 text-left transition-[transform,border-color] duration-[140ms] hover:border-violet/60 active:scale-[0.98]">
      <AvatarImg url={who.avatarUrl} name={who.displayName} className="h-10 w-10 shrink-0 text-[12px]" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-serif text-[15px] font-medium text-ink">La lecture de {who.displayName}</span>
        <span className="block text-[11.5px] leading-snug text-ink-2">
          {data ? (parts.length ? parts.join(" · ") : memberStatus(who.status)) : "Chargement…"}
        </span>
      </span>
      {(who.rating ?? 0) > 0 && <span className="shrink-0 text-[13px] font-bold text-gold">★ {who.rating!.toFixed(1).replace(".", ",")}</span>}
      <span aria-hidden className="shrink-0 text-violet-deep">›</span>
    </button>
  );
}

const Label = ({ children }: { children: React.ReactNode }) => <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">{children}</p>;

/** Repères de lecture et courbe des notes. */
export function MemberReadingOverview({ who, data }: { who: Who; data: MemberReadingData | null }) {
  if (!data) return <p className="py-2 text-center text-[12px] text-muted">Chargement de sa lecture…</p>;
  const facts: [string, string][] = [];
  if (data.firstDate) facts.push(["Début", formatDateYear(data.firstDate)]);
  if (who.status === "completed" && (who.dateRead || data.lastDate)) facts.push(["Fin", formatDateYear((who.dateRead ?? data.lastDate)!)]);
  else if (who.pages > 0 && who.progress > 0) facts.push(["Avancée", `p. ${who.progress} / ${who.pages}`]);
  if (data.sessions > 0) facts.push(["Sessions", String(data.sessions)]);
  const end = Math.max(who.status === "completed" ? who.pages : who.progress, ...data.ratings.map((r) => r.page_at));
  return (
    <>
      {facts.length > 0 && (
        <div className="flex divide-x divide-line rounded-xl border border-line text-center">
          {facts.map(([k, v]) => (
            <div key={k} className="flex-1 px-1.5 py-2"><p className="text-[10px] text-muted">{k}</p><p className="text-[12.5px] font-semibold text-ink">{v}</p></div>
          ))}
        </div>
      )}
      {data.ratings.length > 0 && <RatingEvolutionChart history={data.ratings} currentProgress={end} title="Ses notes au fil du livre" />}
    </>
  );
}

/** Citations publiques, puis notes de session. */
export function MemberReadingShared({ data, me, onPhoto }: { data: MemberReadingData | null; me?: string; onPhoto: (url: string) => void }) {
  if (!data) return null;
  return (
    <>
      {data.quotes.length > 0 && (
        <div className="flex flex-col gap-2">
          <Label>Citations ({data.quotes.length})</Label>
          {data.quotes.map((q) => <QuoteCard key={q.id} quote={q} me={me} showBook={false} showMember={false} />)}
        </div>
      )}
      {data.notes.length > 0 && (
        <div className="flex flex-col gap-2">
          <Label>Notes de session ({data.notes.length})</Label>
          {data.notes.map((note, i) => (
            <div key={i} className="rounded-xl bg-violet-soft p-3">
              <p className="mb-1 text-[10px] font-medium text-muted">{formatDateYear(note.date)}</p>
              {note.session_notes && (note.session_notes.startsWith("<") ? (
                <div className="prose-review font-serif text-[13px] leading-relaxed text-ink-2" dangerouslySetInnerHTML={{ __html: note.session_notes }} />
              ) : (
                <p className="font-serif text-[13px] leading-relaxed text-ink-2" style={{ whiteSpace: "pre-line" }}>{note.session_notes}</p>
              ))}
              {note.session_photo_url && (
                <button type="button" onClick={() => onPhoto(note.session_photo_url!)} className="group relative mt-2 block w-full overflow-hidden rounded-lg border border-line bg-card" aria-label="Agrandir la photo">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={note.session_photo_url} alt="" className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
