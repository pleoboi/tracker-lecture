"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth-context";
import { bookKey } from "../lib/quiz";
import { hydrateQuotes, type Quote } from "../lib/quotes";
import { AvatarImg } from "./ui";
import QuoteCard from "./QuoteCard";
import QuoteComposer, { type QuoteBook } from "./QuoteComposer";

export interface ReviewMember {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  rating: number | null;
  review: string | null;
  status: string;
  dateRead: string | null;
  isFollowed: boolean;
}

type Comment = { id: string; reviewer_user_id: string; user_id: string; content: string; created_at: string };
type Person = { name: string; avatar: string | null };

const plain = (raw: string) => raw.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const fmtDate = (d: string | null) => (d ? new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "");
const stars = (r: number) => "★".repeat(Math.floor(r)) + (r % 1 >= 0.5 ? "½" : "");

const Heart = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 20.5s-7.5-4.6-9.2-9.3C1.7 8 3.6 5 6.7 5c1.9 0 3.5 1 5.3 3 1.8-2 3.4-3 5.3-3 3.1 0 5 3 3.9 6.2-1.7 4.7-9.2 9.3-9.2 9.3Z" />
  </svg>
);
const Bubble = () => (
  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
    <path d="M21 12a8 8 0 0 1-11.7 7.1L3 21l1.9-5.6A8 8 0 1 1 21 12z" />
  </svg>
);

/**
 * Avis et citations d'un livre, rangés ensemble façon Letterboxd : deux onglets, quelques aperçus,
 * puis une fenêtre avec la liste complète (les avis avec leurs commentaires, les citations).
 */
export default function BookReviewsQuotes({ bookId, title, members, ownBook, embedded }: {
  bookId: number;
  title: string;
  members: ReviewMember[];
  ownBook?: QuoteBook | null;
  /** Déjà dans une colonne avec ses marges : pas de marge ni d'espace en plus. */
  embedded?: boolean;
}) {
  const { user } = useAuth();
  const me = user?.id;
  const key = useMemo(() => bookKey(title), [title]);

  const [tab, setTab] = useState<"avis" | "citations">("avis");
  const [filter, setFilter] = useState<"populaires" | "amis">("populaires");
  const [sheet, setSheet] = useState<null | "avis" | "citations">(null);

  const [likes, setLikes] = useState<Record<string, { n: number; mine: boolean }>>({});
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentsOk, setCommentsOk] = useState(true);
  const [people, setPeople] = useState<Record<string, Person>>({});
  const [openComments, setOpenComments] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [adding, setAdding] = useState(false);

  const reviews = useMemo(() => members.filter((m) => !!m.review), [members]);

  const loadSocial = useCallback(async () => {
    const [{ data: lk }, { data: cm, error: cmErr }] = await Promise.all([
      supabase.from("review_likes").select("reviewer_user_id, liker_user_id").eq("book_id", bookId),
      supabase.from("review_comments").select("*").eq("book_key", key).order("created_at", { ascending: true }),
    ]);
    const map: Record<string, { n: number; mine: boolean }> = {};
    ((lk ?? []) as { reviewer_user_id: string; liker_user_id: string }[]).forEach((l) => {
      const e = (map[l.reviewer_user_id] ??= { n: 0, mine: false });
      e.n += 1;
      if (l.liker_user_id === me) e.mine = true;
    });
    setLikes(map);
    if (cmErr) { setCommentsOk(false); setComments([]); }
    else {
      setCommentsOk(true);
      const list = (cm ?? []) as Comment[];
      setComments(list);
      const known = new Set(members.map((m) => m.userId));
      const missing = [...new Set(list.map((c) => c.user_id))].filter((u) => !known.has(u));
      if (missing.length) {
        const { data: profs } = await supabase.from("user_profiles").select("id, display_name, avatar_url").in("id", missing);
        setPeople((p) => {
          const next = { ...p };
          ((profs ?? []) as { id: string; display_name: string | null; avatar_url: string | null }[]).forEach((x) => { next[x.id] = { name: x.display_name || "Membre", avatar: x.avatar_url }; });
          return next;
        });
      }
    }
  }, [bookId, key, me, members]);

  const loadQuotes = useCallback(async () => {
    const { data, error } = await supabase.from("book_quotes").select("*").eq("book_key", key).order("created_at", { ascending: false }).limit(60);
    if (error) return;
    const hydrated = await hydrateQuotes((data ?? []) as Omit<Quote, "likes" | "liked">[], me);
    setQuotes(hydrated.sort((a, b) => b.likes - a.likes || b.created_at.localeCompare(a.created_at)));
  }, [key, me]);

  useEffect(() => { void loadSocial(); }, [loadSocial]);
  useEffect(() => { void loadQuotes(); const h = () => void loadQuotes(); window.addEventListener("quotes-updated", h); return () => window.removeEventListener("quotes-updated", h); }, [loadQuotes]);

  useEffect(() => {
    if (!sheet) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSheet(null);
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", onKey); };
  }, [sheet]);

  const commentsOf = (uid: string) => comments.filter((c) => c.reviewer_user_id === uid);
  const score = (m: ReviewMember) => (likes[m.userId]?.n ?? 0) * 2 + commentsOf(m.userId).length + (m.rating ?? 0) / 10;
  const sorted = useMemo(
    () => [...reviews].sort((a, b) => score(b) - score(a)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reviews, likes, comments],
  );
  const shown = filter === "amis" ? sorted.filter((m) => m.isFollowed) : sorted;

  const toggleLike = async (m: ReviewMember) => {
    if (!me || m.userId === me) return;
    const cur = likes[m.userId] ?? { n: 0, mine: false };
    setLikes((l) => ({ ...l, [m.userId]: { n: Math.max(0, cur.n + (cur.mine ? -1 : 1)), mine: !cur.mine } }));
    if (cur.mine) {
      await supabase.from("review_likes").delete().eq("book_id", bookId).eq("reviewer_user_id", m.userId).eq("liker_user_id", me);
    } else {
      await supabase.from("review_likes").insert({ book_id: bookId, reviewer_user_id: m.userId, liker_user_id: me });
      await supabase.from("notifications").insert({ user_id: m.userId, type: "review_like", from_user_id: me, book_id: bookId, book_title: title });
    }
  };

  const sendComment = async (m: ReviewMember) => {
    const content = draft.trim();
    if (!me || !content) return;
    setDraft("");
    const { error } = await supabase.from("review_comments").insert({ book_key: key, reviewer_user_id: m.userId, user_id: me, content });
    if (error) setCommentsOk(false);
    else await loadSocial();
  };

  const deleteComment = async (c: Comment) => {
    setComments((list) => list.filter((x) => x.id !== c.id));
    await supabase.from("review_comments").delete().eq("id", c.id);
  };

  const who = (uid: string): Person => {
    const m = members.find((x) => x.userId === uid);
    if (m) return { name: m.displayName, avatar: m.avatarUrl };
    return people[uid] ?? { name: uid === me ? "Moi" : "Membre", avatar: null };
  };

  const reviewBody = (m: ReviewMember, full: boolean) =>
    full && m.review!.startsWith("<") ? (
      <div className="prose-review mt-1.5 font-serif text-[13px] leading-relaxed text-ink-2" dangerouslySetInnerHTML={{ __html: m.review! }} />
    ) : (
      <p className={`mt-1.5 font-serif text-[13px] leading-relaxed text-ink-2 ${full ? "" : "line-clamp-3"}`} style={{ whiteSpace: full ? "pre-line" : undefined }}>
        {full ? m.review : plain(m.review!)}
      </p>
    );

  const reviewCard = (m: ReviewMember, full: boolean) => {
    const lk = likes[m.userId] ?? { n: 0, mine: false };
    const cms = commentsOf(m.userId);
    const open = full && openComments === m.userId;
    return (
      <div key={m.userId} className="flex gap-3 rounded-2xl border border-line bg-card p-3.5 text-left">
        <Link href={`/membre/${m.userId}`} className="shrink-0 self-start">
          <AvatarImg url={m.avatarUrl} name={m.displayName} className="h-9 w-9 text-[11px]" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-[12.5px] font-semibold text-ink">{m.displayName}</span>
            {m.isFollowed && <span className="rounded-full bg-violet-soft px-1.5 py-0.5 text-[9px] font-semibold text-violet-deep">abonné</span>}
            {(m.rating ?? 0) > 0 && <span className="ml-auto shrink-0 text-[11px] font-bold text-gold">{stars(m.rating!)}</span>}
          </div>
          {reviewBody(m, full)}
          <div className="mt-2 flex items-center gap-4 text-[10.5px] text-muted">
            {m.dateRead && <span>{fmtDate(m.dateRead)}</span>}
            <button
              type="button"
              onClick={() => toggleLike(m)}
              disabled={!me || m.userId === me}
              className={`inline-flex items-center gap-1 ${lk.mine ? "text-rose" : "hover:text-rose"} disabled:cursor-default disabled:hover:text-muted`}
              aria-label="J'aime cet avis"
            >
              <Heart on={lk.mine} />{lk.n > 0 ? lk.n : ""}
            </button>
            {commentsOk && (
              <button
                type="button"
                onClick={() => { setDraft(""); if (full) setOpenComments(open ? null : m.userId); else { setOpenComments(m.userId); setSheet("avis"); } }}
                className="inline-flex items-center gap-1 hover:text-violet-deep"
              >
                <Bubble />{cms.length > 0 ? `${cms.length} commentaire${cms.length > 1 ? "s" : ""}` : "Commenter"}
              </button>
            )}
          </div>
          {open && (
            <div className="mt-3 flex flex-col gap-2.5 border-t border-line pt-3">
              {cms.map((c) => {
                const p = who(c.user_id);
                return (
                  <div key={c.id} className="flex gap-2 text-[12px] leading-snug">
                    <AvatarImg url={p.avatar} name={p.name} className="h-6 w-6 shrink-0 text-[9px]" />
                    <p className="min-w-0 flex-1 text-ink-2"><span className="mr-1 font-semibold text-ink">{p.name}</span>{c.content}</p>
                    {(c.user_id === me || m.userId === me) && (
                      <button type="button" onClick={() => deleteComment(c)} className="shrink-0 text-muted hover:text-danger" aria-label="Supprimer le commentaire">✕</button>
                    )}
                  </div>
                );
              })}
              {me && (
                <form onSubmit={(e) => { e.preventDefault(); void sendComment(m); }} className="flex gap-2">
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    maxLength={600}
                    placeholder="Ajouter un commentaire…"
                    className="min-w-0 flex-1 rounded-full border border-line bg-input px-3.5 py-2 text-[17px]! text-ink outline-none placeholder:text-muted focus:border-violet"
                  />
                  <button type="submit" disabled={!draft.trim()} className="rounded-full bg-violet px-3.5 text-[12px] font-semibold text-white disabled:opacity-40">Publier</button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  if (reviews.length === 0 && quotes.length === 0 && !ownBook) return null;

  const tabBtn = (id: "avis" | "citations", label: string, n: number) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === id}
      onClick={() => setTab(id)}
      className={`relative pb-2 font-serif text-[15px] transition-colors ${tab === id ? "font-semibold text-ink" : "font-medium text-muted hover:text-ink-2"}`}
    >
      {label}<span className="ml-1.5 font-sans text-xs font-normal text-muted">{n}</span>
      {tab === id && <span className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-violet" />}
    </button>
  );

  return (
    <section className={`flex flex-col gap-3 ${embedded ? "" : "px-5 pt-8 md:px-10"}`}>
      <div className="flex items-end justify-between gap-3 border-b border-line">
        <div role="tablist" className="flex gap-6">
          {tabBtn("avis", "Avis", reviews.length)}
          {tabBtn("citations", "Citations", quotes.length)}
        </div>
        {tab === "avis" ? (
          reviews.length > 0 && (
            <div className="mb-2 flex items-center gap-3 text-[12px]">
              {(["populaires", "amis"] as const).map((f) => (
                <button key={f} type="button" onClick={() => setFilter(f)} className={`font-semibold capitalize ${filter === f ? "text-violet-deep" : "text-muted hover:text-ink-2"}`}>{f}</button>
              ))}
            </div>
          )
        ) : (
          ownBook && (
            <button type="button" onClick={() => setAdding(true)} className="mb-2 rounded-full border border-line bg-card px-3 py-1 text-[12px] font-semibold text-ink-2 hover:border-violet">
              Ajouter
            </button>
          )
        )}
      </div>

      {tab === "avis" ? (
        shown.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line bg-card px-4 py-5 text-center text-[13px] text-muted">
            {reviews.length === 0 ? "Aucun avis pour ce livre pour le moment." : "Aucun avis de tes abonnements pour ce livre."}
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {shown.slice(0, 3).map((m) => reviewCard(m, false))}
            </div>
            {reviews.length > 3 && (
              <button type="button" onClick={() => setSheet("avis")} className="flex items-center justify-between rounded-2xl border border-line bg-card px-4 py-3 text-[13px] font-semibold text-violet-deep hover:border-violet/40">
                <span>Tous les avis ({reviews.length})</span><span aria-hidden>›</span>
              </button>
            )}
          </>
        )
      ) : quotes.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line bg-card px-4 py-5 text-center text-[13px] text-muted">
          Aucune citation pour ce livre. Ajoute la première.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {quotes.slice(0, 3).map((q) => <QuoteCard key={q.id} quote={q} me={me} showBook={false} compact onChange={() => void loadQuotes()} />)}
          </div>
          {quotes.length > 3 && (
            <button type="button" onClick={() => setSheet("citations")} className="flex items-center justify-between rounded-2xl border border-line bg-card px-4 py-3 text-[13px] font-semibold text-violet-deep hover:border-violet/40">
              <span>Toutes les citations ({quotes.length})</span><span aria-hidden>›</span>
            </button>
          )}
        </>
      )}

      {sheet && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-ink/40 backdrop-blur-sm md:items-center" onClick={() => setSheet(null)}>
          <div className="animate-slideUp flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-3xl bg-paper shadow-2xl md:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <h3 className="font-serif text-lg font-black text-ink">
                {sheet === "avis" ? "Tous les avis" : "Toutes les citations"}
                <span className="ml-2 font-sans text-xs font-normal text-muted">{sheet === "avis" ? sorted.length : quotes.length}</span>
              </h3>
              <button type="button" onClick={() => setSheet(null)} className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-card text-sm text-ink-2" aria-label="Fermer">✕</button>
            </div>
            <div className="flex flex-col gap-3 overflow-y-auto px-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-4">
              {sheet === "avis"
                ? sorted.map((m) => reviewCard(m, true))
                : quotes.map((q) => <QuoteCard key={q.id} quote={q} me={me} showBook={false} onChange={() => void loadQuotes()} />)}
            </div>
          </div>
        </div>
      )}

      {ownBook && <QuoteComposer open={adding} onClose={() => setAdding(false)} books={[ownBook]} onSaved={() => void loadQuotes()} />}
    </section>
  );
}
