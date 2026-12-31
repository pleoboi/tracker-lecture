"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth-context";
import { bookKey } from "@/lib/quiz";
import { fetchProfiles, type Liker } from "@/lib/likers";
import { addReviewComment, fetchReviewComments, fetchReviewLikes, setReviewLike, type ReviewComment, type ReviewRef } from "@/lib/reviews";
import { AvatarImg, Cover, Stars } from "@/components/ui";
import Likers from "@/components/Likers";

type Row = { id: number; user_id: string; title: string; author: string | null; cover_url: string | null; published_year: number | null; rating: number | null; notes: string | null; status: string; date_read: string | null };
type Review = { book: Row; ref: ReviewRef; who: Liker };

const COLS = "id, user_id, title, author, cover_url, published_year, rating, notes, status, date_read";
const longDate = (d: string) => new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

function ReviewPage() {
  const { id } = useParams<{ id: string }>();
  const de = useSearchParams().get("de");
  const router = useRouter();
  const { user } = useAuth();
  const me = user?.id;
  const myName: string = user?.user_metadata?.display_name || user?.email?.split("@")[0] || "Quelqu'un";

  const [review, setReview] = useState<Review | null | undefined>(undefined);
  const [likers, setLikers] = useState<string[]>([]);
  const [comments, setComments] = useState<ReviewComment[]>([]);
  const [people, setPeople] = useState<Map<string, Liker>>(new Map());
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [liking, setLiking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showLikers, setShowLikers] = useState(false);

  useEffect(() => {
    if (!me) return;
    let off = false;
    (async () => {
      const { data } = await supabase.from("books").select(COLS).eq("id", Number(id)).maybeSingle();
      let book = data as Row | null;
      // Ancienne notification : le numéro est celui de la copie d'un autre membre
      if (book && de && book.user_id !== de) {
        const key = bookKey(book.title);
        const { data: theirs } = await supabase.from("books").select(COLS).eq("user_id", de).not("notes", "is", null);
        book = ((theirs ?? []) as Row[]).find((b) => bookKey(b.title) === key) ?? null;
      }
      if (off) return;
      if (!book?.notes?.trim()) { setReview(null); return; }
      const ref: ReviewRef = { userId: book.user_id, bookId: book.id, title: book.title };
      const [likes, cms] = await Promise.all([
        fetchReviewLikes([ref]).then((l) => l[ref.userId] ?? []).catch(() => []),
        fetchReviewComments([ref]).catch(() => []),
      ]);
      const profiles = await fetchProfiles([ref.userId, me, ...likes, ...cms.map((c) => c.user_id)]);
      if (off) return;
      setPeople(profiles);
      setLikers(likes);
      setComments(cms);
      setReview({ book, ref, who: profiles.get(ref.userId) ?? { id: ref.userId, name: "Membre", avatar: null } });
    })().catch(() => { if (!off) setReview(null); });
    return () => { off = true; };
  }, [id, de, me]);

  const back = () => (window.history.length > 1 ? router.back() : router.push(`/livre/${id}`));

  if (review === undefined) return <div className="py-24 text-center text-xs font-medium uppercase tracking-wider text-muted">Chargement…</div>;
  if (review === null) {
    return (
      <div className="flex flex-col items-center gap-4 py-20 text-center">
        <p className="font-serif text-lg text-ink">Cette critique n&apos;est plus disponible.</p>
        <Link href={`/livre/${id}`} className="text-[13px] font-semibold text-violet-deep">Voir la fiche du livre ›</Link>
      </div>
    );
  }

  const { book, ref, who } = review;
  const mine = ref.userId === me;
  const liked = !!me && likers.includes(me);
  const nameOf = (uid: string) => (uid === me ? "Toi" : people.get(uid)?.name ?? "Membre");
  const profile = (uid: string) => (uid === me ? "/compte" : `/membre/${uid}`);

  const toggleLike = async () => {
    if (!me || mine || liking) return;
    setLiking(true);
    setError(null);
    const on = !liked;
    setLikers((l) => (on ? [me, ...l] : l.filter((x) => x !== me)));
    if (!(await setReviewLike(ref, me, myName, on))) {
      setLikers((l) => (on ? l.filter((x) => x !== me) : [me, ...l]));
      setError("Ton j'aime n'a pas été enregistré. Réessaie dans un instant.");
    }
    setLiking(false);
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = draft.trim();
    if (!me || !content || busy) return;
    setBusy(true);
    setError(null);
    const added = await addReviewComment(ref, me, myName, content);
    if (added) { setComments((c) => [...c, added]); setDraft(""); }
    else setError("Ton commentaire n'a pas été envoyé. Réessaie dans un instant.");
    setBusy(false);
  };

  const remove = async (c: ReviewComment) => {
    setError(null);
    const { error: err } = await supabase.from("review_comments").delete().eq("id", c.id);
    if (err) setError("Le commentaire n'a pas pu être supprimé.");
    else setComments((list) => list.filter((x) => x.id !== c.id));
  };

  return (
    <div className="animate-fadeIn -mx-5 md:-mx-10">
      <div className="relative h-32 overflow-hidden bg-card md:h-44 md:rounded-t-3xl">
        {book.cover_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={book.cover_url} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-50 blur-2xl" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-paper/20 via-paper/75 to-paper" />
        <button type="button" onClick={back} aria-label="Retour" className="absolute left-5 top-4 flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-card text-lg text-ink md:left-10">‹</button>
      </div>

      <article className="relative mx-auto -mt-12 flex max-w-2xl flex-col gap-6 px-5 md:-mt-16">
        <header className="flex items-end gap-4">
          <div className="min-w-0 flex-1">
            <Link href={profile(ref.userId)} className="inline-flex max-w-full items-center gap-2">
              <AvatarImg url={who.avatar} name={who.name} className="h-8 w-8 text-[11px]" />
              <span className="truncate text-[13.5px] font-semibold text-ink">{mine ? "Ta critique" : who.name}</span>
            </Link>
            <h1 className="mt-3 font-serif text-2xl font-extrabold italic leading-tight text-ink md:text-[32px]">
              <Link href={`/livre/${book.id}`}>{book.title}</Link>
            </h1>
            <p className="mt-1 text-[13px] text-ink-2">{[book.author, book.published_year].filter(Boolean).join(" · ")}</p>
            {(book.rating ?? 0) > 0 && (
              <p className="mt-2.5 flex items-center gap-2">
                <Stars value={book.rating!} size={20} />
                <span className="text-[13px] font-semibold text-ink">{book.rating!.toLocaleString("fr-FR")}</span>
              </p>
            )}
            {book.date_read && <p className="mt-1.5 text-[12px] text-muted">Lu le {longDate(book.date_read)}</p>}
          </div>
          <Link href={`/livre/${book.id}`} className="shrink-0" aria-label={`Fiche de ${book.title}`}>
            <Cover id={book.id} title={book.title} coverUrl={book.cover_url} className="h-[145px] w-[100px] shadow-lg md:h-[190px] md:w-[130px]" priority />
          </Link>
        </header>

        {book.notes!.trimStart().startsWith("<") ? (
          <div className="prose-review break-words font-serif text-[17px] leading-[1.7] text-ink" dangerouslySetInnerHTML={{ __html: book.notes! }} />
        ) : (
          <p className="whitespace-pre-line break-words font-serif text-[17px] leading-[1.7] text-ink">{book.notes}</p>
        )}

        <div className="flex items-center gap-4 border-y border-line py-3">
          {!mine && (
            <button
              type="button"
              onClick={toggleLike}
              disabled={liking}
              aria-pressed={liked}
              className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-[13.5px] font-semibold transition-[transform,color,border-color] duration-[140ms] active:scale-[0.97] ${liked ? "border-rose/40 text-rose" : "border-line bg-card text-ink-2 hover:border-rose/40 hover:text-rose"}`}
            >
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill={liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 20.5s-7.5-4.6-9.2-9.3C1.7 8 3.6 5 6.7 5c1.9 0 3.5 1 5.3 3 1.8-2 3.4-3 5.3-3 3.1 0 5 3 3.9 6.2-1.7 4.7-9.2 9.3-9.2 9.3Z" />
              </svg>
              {liked ? "Aimée" : "J'aime"}
            </button>
          )}
          {likers.length > 0 ? (
            <button type="button" onClick={() => setShowLikers(true)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-left">
              <span className="flex shrink-0 -space-x-2">
                {likers.slice(0, 3).map((uid) => (
                  <AvatarImg key={uid} url={people.get(uid)?.avatar} name={people.get(uid)?.name || "Membre"} className="h-7 w-7 text-[10px] ring-2 ring-paper" />
                ))}
              </span>
              <span className="min-w-0 truncate text-[12.5px] text-ink-2">
                {likers.length === 1 ? nameOf(likers[0]) : `${nameOf(likers[0])} et ${likers.length - 1} autre${likers.length > 2 ? "s" : ""}`}
                <span aria-hidden className="ml-1 text-muted">›</span>
              </span>
            </button>
          ) : (
            <p className="text-[12.5px] text-muted">{mine ? "Personne n'a encore aimé ta critique." : "Sois le premier à l'aimer."}</p>
          )}
        </div>

        <section className="flex flex-col gap-4 pb-6">
          <h2 className="font-serif text-lg font-semibold text-ink">
            Commentaires{comments.length > 0 && <span className="ml-1.5 font-sans text-xs font-normal text-muted">{comments.length}</span>}
          </h2>
          {comments.length === 0 && <p className="text-[13px] text-muted">Aucun commentaire pour l&apos;instant.</p>}
          {comments.length > 0 && (
            <ul className="flex flex-col">
              {comments.map((c) => (
                <li key={c.id} className="flex gap-3 border-b border-line/70 py-3.5 first:pt-0 last:border-b-0">
                  <Link href={profile(c.user_id)} className="shrink-0 self-start">
                    <AvatarImg url={people.get(c.user_id)?.avatar} name={people.get(c.user_id)?.name || "Membre"} className="h-9 w-9 text-[11px]" />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-baseline gap-2">
                      <span className="truncate text-[13px] font-semibold text-ink">{nameOf(c.user_id)}</span>
                      <span className="shrink-0 text-[11px] text-muted">{longDate(c.created_at)}</span>
                    </p>
                    <p className="mt-0.5 whitespace-pre-line break-words text-[14px] leading-relaxed text-ink-2">{c.content}</p>
                    {(c.user_id === me || mine) && (
                      <button type="button" onClick={() => remove(c)} className="mt-1 py-1 text-[11.5px] font-medium text-muted hover:text-danger">Supprimer</button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {error && <p role="alert" className="text-[12.5px] text-danger">{error}</p>}
          <form onSubmit={send} className="flex items-center gap-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={600}
              aria-label="Ton commentaire"
              placeholder={mine ? "Répondre…" : "Ajouter un commentaire…"}
              className="min-w-0 flex-1 rounded-full border border-line bg-input px-4 py-2.5 text-[17px]! text-ink outline-none placeholder:text-muted focus:border-violet"
            />
            <button type="submit" disabled={busy || !draft.trim()} className="min-h-11 shrink-0 rounded-full bg-violet px-4 text-[13px] font-semibold text-white disabled:opacity-40">Publier</button>
          </form>
        </section>
      </article>

      {showLikers && (
        <Likers title={mine ? "Ont aimé ta critique" : "Ont aimé cette critique"} me={me} onClose={() => setShowLikers(false)}
          load={async () => { const p = await fetchProfiles(likers); return likers.map((uid) => p.get(uid) ?? { id: uid, name: "Membre", avatar: null }); }} />
      )}
    </div>
  );
}

/** Une critique en pleine page : le livre, le texte, les « j'aime » et les commentaires. */
export default function Page() {
  return <Suspense><ReviewPage /></Suspense>;
}
