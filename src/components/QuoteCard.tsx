"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { CLOUD } from "./SwenaLogo";
import { AvatarImg } from "./ui";
import { BOOK_PANEL } from "./BookSheet";
import { toggleQuoteLike, type Quote } from "../lib/quotes";
import { supabase } from "../lib/supabase";

/** Aperçu des citations en nuage : au-delà, texte coupé avec « … » (un appui ouvre la citation entière). */
const PREVIEW_MAX = 110;

const Heart = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 20.5s-7.5-4.6-9.2-9.3C1.7 8 3.6 5 6.7 5c1.9 0 3.5 1 5.3 3 1.8-2 3.4-3 5.3-3 3.1 0 5 3 3.9 6.2-1.7 4.7-9.2 9.3-9.2 9.3Z" />
  </svg>
);

/** Citation : texte en serif, livre, auteur du partage, like et (pour la sienne) suppression. */
export default function QuoteCard({ quote, me, showBook = true, showMember = true, compact = false, plain = false, onChange }: {
  quote: Quote; me?: string | null; showBook?: boolean; showMember?: boolean; compact?: boolean; /** Sans cadre ni fond : le parent l'habille (ex. nuage de l'accueil). */ plain?: boolean; onChange?: () => void;
}) {
  const [liked, setLiked] = useState(quote.liked);
  const [likes, setLikes] = useState(quote.likes);
  const [confirm, setConfirm] = useState(false);
  const [open, setOpen] = useState(false);
  const mine = me === quote.user_id;

  const like = async () => {
    if (!me) return;
    const was = liked;
    setLiked(!was);
    setLikes((n) => n + (was ? -1 : 1));
    try { await toggleQuoteLike(quote.id, me, was); }
    catch { setLiked(was); setLikes((n) => n + (was ? 1 : -1)); }
  };

  const remove = async () => {
    await supabase.from("book_quotes").delete().eq("id", quote.id);
    onChange?.();
  };

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = prev; };
  }, [open]);

  const likeBtn = (
    <button
      onClick={() => void like()}
      disabled={!me}
      aria-label={liked ? "Retirer mon like" : "Liker la citation"}
      className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] font-semibold transition-[transform,color,background-color] duration-[140ms] ease-[cubic-bezier(0.32,0.72,0,1)] hover:scale-105 active:scale-90 ${
        liked ? "bg-violet-soft text-violet-deep" : "text-muted hover:bg-card hover:text-ink"}`}
    >
      <Heart on={liked} />
      {likes > 0 && likes}
    </button>
  );

  const cloud = open && typeof document !== "undefined" ? createPortal(
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-5" role="dialog" aria-modal="true" aria-label="Citation">
      <button type="button" aria-label="Fermer" onClick={() => setOpen(false)} className="animate-fadeIn absolute inset-0 bg-ink/55" />
      <div className="animate-cloudOpen relative w-full max-w-[420px]" style={{ marginTop: 56 }}>
        <svg viewBox="0 0 155 87.23" className="pointer-events-none absolute bottom-full left-[6%]" style={{ width: 150, marginBottom: -45 }} aria-hidden="true"><path d={CLOUD[1]} fill="var(--color-violet-soft)" /></svg>
        <svg viewBox="0 0 155 87.23" className="pointer-events-none absolute bottom-full right-[8%]" style={{ width: 190, marginBottom: -57, transform: "scaleX(-1)" }} aria-hidden="true"><path d={CLOUD[1]} fill="var(--color-violet-soft)" /></svg>
        <div className="relative flex max-h-[70vh] flex-col gap-3 overflow-y-auto rounded-[30px] bg-violet-soft p-6">
          <p className="font-serif text-[17px] font-medium italic leading-relaxed text-ink">« {quote.body} »</p>
          <p className="text-[12.5px] text-muted">
            <span className="font-semibold text-ink-2">{quote.book_title}</span>
            {quote.book_author ? ` · ${quote.book_author}` : ""}
            {quote.page ? ` · p. ${quote.page}` : ""}
          </p>
          <div className="flex items-center gap-2">
            {showMember && (
              <Link href={`/membre/${quote.user_id}`} className="flex min-w-0 items-center gap-2 text-[12.5px] text-muted hover:text-ink">
                <AvatarImg url={quote.author_avatar} name={quote.author_name ?? "?"} className="h-6 w-6 shrink-0 text-[10px]" />
                <span className="truncate">{mine ? "Toi" : quote.author_name}</span>
              </Link>
            )}
            <div className="ml-auto flex items-center gap-1">
              {likeBtn}
              <button onClick={() => setOpen(false)} className="rounded-full px-3 py-1 text-[12.5px] font-semibold text-muted hover:bg-card hover:text-ink">Fermer</button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  ) : null;

  return (
    <>
    {cloud}
    <article className={`flex flex-col ${plain ? "gap-1.5" : compact ? "gap-1.5 rounded-2xl border border-line p-3 bg-card" : `gap-3 p-4 ${BOOK_PANEL}`}`}>
      {compact ? (
        <button type="button" onClick={() => setOpen(true)} aria-label="Lire la citation en entier" className="cursor-pointer text-left font-serif text-[13px] font-medium italic leading-snug text-ink">
          {quote.body.length > PREVIEW_MAX ? `« ${quote.body.slice(0, PREVIEW_MAX).trimEnd()}… ` : `« ${quote.body} »`}
        </button>
      ) : (
        <p className="font-serif text-[15px] font-medium italic leading-relaxed text-ink">« {quote.body} »</p>
      )}

      {showBook && (
        <p className="text-[12px] text-muted">
          <span className="font-semibold text-ink-2">{quote.book_title}</span>
          {quote.book_author ? ` · ${quote.book_author}` : ""}
          {quote.page ? ` · p. ${quote.page}` : ""}
        </p>
      )}
      {!showBook && quote.page && !compact ? <p className="text-[12px] text-muted">Page {quote.page}</p> : null}

      <div className="flex items-center gap-2">
        {showMember && (
          <Link href={`/membre/${quote.user_id}`} className="flex min-w-0 items-center gap-2 text-[12px] text-muted hover:text-ink">
            <AvatarImg url={quote.author_avatar} name={quote.author_name ?? "?"} className={`shrink-0 text-[10px] ${compact ? "h-5 w-5" : "h-6 w-6"}`} />
            <span className="truncate">{mine ? "Toi" : quote.author_name}{compact && !showBook && quote.page ? ` · p. ${quote.page}` : ""}</span>
          </Link>
        )}
        {mine && quote.is_public === false && (
          <span className="rounded-full border border-line bg-paper px-2 py-0.5 text-[10.5px] font-semibold text-muted">Privée</span>
        )}
        <div className="ml-auto flex items-center gap-1">
          {mine && (
            confirm ? (
              <>
                <button onClick={() => void remove()} className="rounded-full px-2.5 py-1 text-[12px] font-semibold text-danger hover:bg-card">Supprimer</button>
                <button onClick={() => setConfirm(false)} className="rounded-full px-2.5 py-1 text-[12px] text-muted hover:bg-card">Annuler</button>
              </>
            ) : (
              <button onClick={() => setConfirm(true)} aria-label="Supprimer la citation" className="rounded-full px-2.5 py-1 text-[12px] text-muted transition-colors hover:bg-card hover:text-ink">Supprimer</button>
            )
          )}
          {likeBtn}
        </div>
      </div>
    </article>
    </>
  );
}
