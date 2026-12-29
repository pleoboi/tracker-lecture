"use client";

import { useState, useEffect, useCallback } from "react";
import { canonicalBook } from "@/lib/canonicalBook";
import BookReviewsQuotes from "@/components/BookReviewsQuotes";
import BookSaga from "@/components/BookSaga";
import { titleLike, coreTitle, sameAuthor } from "@/lib/bookMatch";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { supabase } from "../../../lib/supabase";
import { startReread } from "../../../lib/reread";
import { useAuth } from "../../../lib/auth-context";
import type { Book, ReadingLog, ReadSession } from "../../../lib/types";
import { pct, isCompleted, isAbandoned, readingStats, formatDate, formatDateLong, todayISO } from "../../../lib/books";
import { Cover, ProgressBar, Pill, Button, AvatarImg, Modal } from "../../../components/ui";
import ShareBookModal from "../../../components/ShareBookModal";
import type { ShareCardInput } from "../../../lib/shareCard";
import LogReadingModal from "../../../components/LogReadingModal";
import AddToLibraryModal from "../../../components/AddToLibraryModal";
import CoverPickerModal from "../../../components/CoverPickerModal";
import RichTextEditor from "../../../components/RichTextEditor";
import Lightbox from "../../../components/Lightbox";
import { notifyUser } from "../../../lib/push.client";
import { stripHtml } from "../../../lib/googleBooks";
import { type ReadFormat } from "../../../components/BookSupportFields";
import ReadSupportRow from "../../../components/ReadSupportRow";
import DatePicker from "../../../components/DatePicker";
import { tomeLabel } from "../../../lib/series";
import { splitAuthors, authorHref } from "../../../lib/authors";
import { tagBookSeries } from "../../../lib/seriesTag";
import { CANONICAL_GENRES, normalizeGenres } from "../../../lib/genres";
import { isAdminUser } from "../../../lib/admins";

const GENRES: string[] = [...CANONICAL_GENRES];

/** Amis qui ont lu ou lisent ce livre : un bouton pour leur demander leur avis par message. */
function AskFriends({ friends, bookTitle }: { friends: MemberEntry[]; bookTitle: string }) {
  if (friends.length === 0) return null;
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <p className="text-[12px] font-semibold text-ink-2">Demande à tes amis</p>
      {friends.slice(0, 3).map((f) => {
        const done = f.status === "completed";
        const first = f.displayName.split(" ")[0];
        const msg = done
          ? `Salut ${first} ! J'ai vu que tu avais lu « ${bookTitle} ». Tu en as pensé quoi ?`
          : `Salut ${first} ! J'ai vu que tu lisais « ${bookTitle} ». Tu en penses quoi pour l'instant ?`;
        return (
          <Link
            key={f.userId}
            href={`/messages/${f.userId}?texte=${encodeURIComponent(msg)}`}
            className="flex items-center gap-2.5 rounded-xl border border-line bg-paper px-2.5 py-2 transition-[transform,border-color] duration-[140ms] ease-[cubic-bezier(0.32,0.72,0,1)] hover:border-violet active:scale-[0.98]"
          >
            <AvatarImg url={f.avatarUrl} name={f.displayName} className="h-8 w-8 shrink-0 text-xs" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12.5px] font-semibold text-ink">{f.displayName}</span>
              <span className="block text-[11px] text-muted">{done ? "L'a lu" : "Le lit en ce moment"}</span>
            </span>
            <span className="shrink-0 text-[11.5px] font-semibold text-violet-deep">{done ? "Son avis" : "Lui demander"}</span>
          </Link>
        );
      })}
    </div>
  );
}

interface MemberEntry {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  rating: number | null;
  review: string | null;
  status: string;
  dateRead: string | null;
  isFollowed: boolean;
  progress: number;
  pages: number;
  /** Nombre de lectures terminées (1re lecture + relectures archivées) */
  reads: number;
  /** Relit le livre en ce moment */
  rereading: boolean;
}

// Certains résumés (import Goodreads, saisie manuelle) contiennent encore des
// balises HTML brutes ou des sauts de ligne qui ne s'affichent pas tels quels.
// On les normalise en texte simple à l'affichage : balises retirées, emphase
// markdown retirée (jamais de gras dans l'UI), sauts de ligne conservés via
// whiteSpace: pre-line au rendu.
function cleanSummaryText(raw: string): string {
  const text = /<[a-z][\s\S]*>/i.test(raw) ? stripHtml(raw) : raw;
  return text
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/* ── Confetti ──────────────────────────────────────────────────────── */
const CONFETTI_COLORS = ["#723fd1", "#d7a33f", "#5e8c61", "#c0563f", "#6e7a5a", "#5a1dca", "#9b5c8f"];

function Confetti() {
  return (
    <div className="pointer-events-none fixed inset-0 z-[100] overflow-hidden">
      {Array.from({ length: 48 }).map((_, i) => (
        <div
          key={i}
          className="confetti-piece"
          style={{
            left: `${(i * 6.37 + (i % 3) * 11) % 100}%`,
            top: "-24px",
            width: `${6 + (i % 6) * 2}px`,
            height: `${6 + (i % 6) * 2}px`,
            borderRadius: i % 3 === 0 ? "50%" : i % 3 === 1 ? "2px" : "0",
            background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
            animationDuration: `${2.2 + (i % 5) * 0.4}s`,
            animationDelay: `${(i * 0.07) % 1.6}s`,
          }}
        />
      ))}
    </div>
  );
}

/* ── Graphique évolution des notes ─────────────────────────────────── */
interface RatingPoint { page: number; rating: number }

function buildChartData(history: { page_at: number; rating: number }[], currentProgress: number): RatingPoint[] {
  if (!history.length) return [];
  const sorted = [...history].sort((a, b) => a.page_at - b.page_at);
  const firstRating = sorted[0].rating;
  const points: RatingPoint[] = [{ page: 0, rating: firstRating }];
  for (const h of sorted) {
    if (h.page_at <= currentProgress) {
      points.push({ page: h.page_at, rating: h.rating });
    }
  }
  const lastInRange = [...sorted].filter(h => h.page_at <= currentProgress).at(-1);
  const lastRating = lastInRange?.rating ?? firstRating;
  if (points[points.length - 1].page < currentProgress) {
    points.push({ page: currentProgress, rating: lastRating });
  }
  return points;
}

function RatingEvolutionChart({ history, currentProgress }: { history: { page_at: number; rating: number }[]; currentProgress: number }) {
  if (!history.length) return null;

  const data = buildChartData(history, currentProgress);

  const CustomTooltip = ({ active, payload }: { active?: boolean; payload?: { payload: RatingPoint }[] }) => {
    if (!active || !payload?.length) return null;
    const d = payload[0].payload;
    return (
      <div className="rounded-xl border border-line bg-card px-2.5 py-1.5 shadow-sm">
        <p className="text-[10px] text-muted">p. {d.page}</p>
        <p className="font-serif text-[12px] font-semibold text-violet-deep">★ {Number(d.rating).toFixed(1)}/5</p>
      </div>
    );
  };

  return (
    <div className="pt-1">
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted">Évolution de ta note</p>
      <ResponsiveContainer width="100%" height={108}>
        <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -26 }}>
          <defs>
            <linearGradient id="ratingGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-violet)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--color-violet)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
          <XAxis
            dataKey="page"
            type="number"
            domain={[0, currentProgress || "auto"]}
            tickCount={4}
            tickFormatter={(v: number) => `${v}`}
            tick={{ fontSize: 9, fill: "var(--color-muted)" }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            domain={[0, 5]}
            ticks={[1, 2, 3, 4, 5]}
            tick={{ fontSize: 9, fill: "var(--color-muted)" }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ stroke: "var(--color-violet)", strokeWidth: 1, strokeDasharray: "4 2" }} />
          <Area
            type="monotone"
            dataKey="rating"
            stroke="var(--color-violet)"
            strokeWidth={1.5}
            fill="url(#ratingGrad)"
            dot={{ fill: "var(--color-violet)", r: 3, strokeWidth: 0 }}
            activeDot={{ r: 5, fill: "var(--color-violet)", strokeWidth: 0 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ── Page principale ───────────────────────────────────────────────── */
export default function BookDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id;
  const isAdmin = isAdminUser(user);
  const id = Number(params.id);

  const [book, setBook] = useState<Book | null>(null);
  const [logs, setLogs] = useState<ReadingLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [showLog, setShowLog] = useState(false);
  const [showSessions, setShowSessions] = useState(false);
  const [clubSheet, setClubSheet] = useState<null | "completed" | "reading" | "to-read">(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [shareCard, setShareCard] = useState<ShareCardInput | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [editingNotes, setEditingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState("");
  const [editingInfo, setEditingInfo] = useState(false);
  const [lendOpen, setLendOpen] = useState(false);
  const [lendTo, setLendTo] = useState("");
  const [lendAt, setLendAt] = useState(todayISO());
  const [infoDraft, setInfoDraft] = useState({ title: "", author: "", year: "", pages: "", summary: "", coverUrl: "", isbn: "", genre: "", series: "", seriesNumber: "" });
  const [enrichingInfo, setEnrichingInfo] = useState(false);
  const [enrichInfoMsg, setEnrichInfoMsg] = useState<string | null>(null);
  const [summaryExpanded, setSummaryExpanded] = useState(false);

  // Social
  const [memberActivity, setMemberActivity] = useState<MemberEntry[]>([]);
  const [selectedMember, setSelectedMember] = useState<MemberEntry | null>(null);

  // Likes de reviews
  const [reviewLikeCount, setReviewLikeCount] = useState(0);
  const [reviewLiked, setReviewLiked] = useState(false);
  const [likeLoading, setLikeLoading] = useState(false);

  // Cover picker dans le formulaire d'édition admin
  const [showCoverPickerEdit, setShowCoverPickerEdit] = useState(false);

  // Confetti + genre picker
  const [showConfetti, setShowConfetti] = useState(false);
  const [showGenrePicker, setShowGenrePicker] = useState(false);
  const [savingGenre, setSavingGenre] = useState(false);

  // Édition multi-genres inline
  const [editingGenre, setEditingGenre] = useState(false);
  const [genreSelection, setGenreSelection] = useState<string[]>([]);
  const [savingGenreEdit, setSavingGenreEdit] = useState(false);

  // Relectures
  const [readSessions, setReadSessions] = useState<ReadSession[]>([]);
  const [addingRelecture, setAddingRelecture] = useState(false);
  const [relectureDraft, setRelectureDraft] = useState({ date_started: "", date_read: "" });
  // Panneau « Relire » : commencer une relecture maintenant, ou noter une relecture passée
  const [relectureMode, setRelectureMode] = useState<"choice" | "past">("choice");
  const [startingReread, setStartingReread] = useState(false);
  const [savingRelecture, setSavingRelecture] = useState(false);

  // Mark as read (no date)
  const [markingRead, setMarkingRead] = useState(false);

  // Historique des notes intermédiaires (graphique)
  const [ratingHistory, setRatingHistory] = useState<{ page_at: number; rating: number }[]>([]);

  // Correction inline de la progression
  const [editingProgress, setEditingProgress] = useState(false);
  const [progressDraft, setProgressDraft] = useState("");
  const [savingProgress, setSavingProgress] = useState(false);

  // Ajouter à ma bibliothèque (non-propriétaire)
  const [showAddModal, setShowAddModal] = useState(false);
  const [addedMsg, setAddedMsg] = useState<string | null>(null);
  const [wishlistAdded, setWishlistAdded] = useState(false);

  const quickAddWishlist = async () => {
    if (!userId || !book) return;
    const { data: existing } = await supabase.from("books").select("id").eq("user_id", userId).ilike("title", titleLike(book.title)).limit(1);
    if (existing && existing.length > 0) { setAddedMsg("Ce livre est déjà dans ta bibliothèque."); setTimeout(() => setAddedMsg(null), 3000); return; }
    const { data: added, error } = await supabase.from("books").insert({ title: book.title, author: book.author, pages: book.pages, progress: 0, status: "to-read", cover_url: book.cover_url ?? null, genre: book.genre ?? null, published_year: book.published_year ?? null, summary: book.summary ?? null, series: book.series ?? null, series_number: book.series_number ?? null, rating: 0, user_id: userId }).select("id").single();
    if (!error) {
      if (added && !book.series) void tagBookSeries(added.id, book.title, book.author); setWishlistAdded(true); setAddedMsg("Ajouté à ta liste Envie de lire."); setTimeout(() => setAddedMsg(null), 3500); }
  };

  // Copie personnelle de l'utilisateur si ce n'est pas son livre
  const [myBook, setMyBook] = useState<Book | null>(null);

  // Notes de session du membre affiché dans la modale
  const [selectedMemberSessionNotes, setSelectedMemberSessionNotes] = useState<
    { date: string; session_notes: string; session_photo_url: string | null }[]
  >([]);

  const load = useCallback(async () => {
    if (!userId) return;

    // Étape A : métadonnées du livre (URL)
    const { data: b } = await supabase.from("books").select("*").eq("id", id).single();
    setBook(b as Book | null);
    if (!b) { setLoading(false); return; }

    const urlBook = b as Book;
    setInfoDraft({
      title: urlBook.title,
      author: urlBook.author,
      year: urlBook.published_year ? String(urlBook.published_year) : "",
      pages: urlBook.pages ? String(urlBook.pages) : "",
      summary: urlBook.summary || "",
      coverUrl: urlBook.cover_url || "",
      isbn: urlBook.isbn13 || "",
      genre: urlBook.genre || "",
      series: urlBook.series || "",
      seriesNumber: urlBook.series_number ? String(urlBook.series_number) : "",
    });

    // Étape B : copie de l'utilisateur connecté (peut être le même livre)
    let ownBook: Book | null = urlBook.user_id === userId ? urlBook : null;
    if (!ownBook) {
      const { data: own } = await supabase
        .from("books")
        .select("*")
        .ilike("title", titleLike(urlBook.title))
        .eq("user_id", userId)
        .maybeSingle();
      ownBook = (own as Book) || null;
    }
    setMyBook(urlBook.user_id === userId ? null : ownBook);
    setNotesDraft(ownBook?.notes || "");

    // Étape C : logs et sessions de lecture (pour la copie de l'user)
    const ownId = ownBook?.id ?? id;
    const [{ data: l }, { data: sess }] = await Promise.all([
      supabase
        .from("reading_logs")
        .select("*")
        .eq("book_id", ownId)
        .eq("user_id", userId)
        .order("date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("book_read_sessions")
        .select("*")
        .eq("book_id", ownId)
        .eq("user_id", userId)
        .order("date_read", { ascending: true }),
    ]);
    setLogs((l as ReadingLog[]) || []);
    setReadSessions((sess as ReadSession[]) || []);

    // Étape C2 : historique des notes intermédiaires
    const { data: rh } = await supabase
      .from("book_ratings_history")
      .select("page_at, rating")
      .eq("book_id", ownId)
      .eq("user_id", userId)
      .not("page_at", "is", null)
      .order("page_at", { ascending: true });
    setRatingHistory((rh ?? []) as { page_at: number; rating: number }[]);

    // Étape D : activité des autres membres
    const { data: otherBooks } = await supabase
      .from("books")
      .select("id, title, author, user_id, rating, notes, status, date_read, progress, pages")
      .ilike("title", titleLike(urlBook.title, true))
      .neq("user_id", userId);

    // La recherche par morceau de titre ramène aussi « Le Messie de Dune » pour « Dune » : on ne
    // garde que le même livre (même titre de base et même tome, auteur compatible), une fiche par membre.
    const wanted = coreTitle(urlBook.title);
    const sameBook = ((otherBooks ?? []) as any[]).filter((ob) => coreTitle(ob.title) === wanted && sameAuthor(ob.author, urlBook.author));
    const perUser = new Map<string, any>();
    for (const ob of sameBook) {
      const cur = perUser.get(ob.user_id);
      if (!cur || (cur.status !== "completed" && ob.status === "completed")) perUser.set(ob.user_id, ob);
    }
    const others = [...perUser.values()];
    // Relectures archivées de chacun (pour afficher « ×2 », « relit »)
    const rereadCount = new Map<number, number>();
    if (others.length) {
      const { data: rs } = await supabase.from("book_read_sessions").select("book_id").in("book_id", others.map((o) => o.id));
      for (const r of (rs ?? []) as { book_id: number }[]) rereadCount.set(r.book_id, (rereadCount.get(r.book_id) ?? 0) + 1);
    }

    if (others.length) {
      const uids = [...new Set(others.map((ob) => ob.user_id))] as string[];
      const [{ data: profiles }, { data: followRows }] = await Promise.all([
        supabase.from("user_profiles").select("id, display_name, avatar_url").in("id", uids),
        supabase.from("user_follows").select("following_id").eq("follower_id", userId),
      ]);
      const followedSet = new Set(((followRows as any[]) || []).map((r) => r.following_id));

      setMemberActivity(
        others
          .filter((ob) => ob.status !== "abandoned")
          .map((ob) => {
            const p = (profiles as any[])?.find((x) => x.id === ob.user_id);
            return {
              userId: ob.user_id,
              displayName: p?.display_name || "Membre",
              avatarUrl: p?.avatar_url || null,
              rating: ob.rating || null,
              review: ob.notes || null,
              status: ob.status,
              dateRead: ob.date_read || null,
              isFollowed: followedSet.has(ob.user_id),
              progress: ob.progress || 0,
              pages: ob.pages || 0,
              reads: (rereadCount.get(ob.id) ?? 0) + (ob.status === "completed" ? 1 : 0),
              rereading: ob.status === "reading" && (rereadCount.get(ob.id) ?? 0) > 0,
            };
          })
          .sort((a, b) => {
            // Abonnés d'abord, puis triés par note décroissante
            if (a.isFollowed !== b.isFollowed) return a.isFollowed ? -1 : 1;
            return (b.rating ?? 0) - (a.rating ?? 0);
          })
      );
    }

    setLoading(false);
  }, [id, userId]);

  useEffect(() => {
    load();
  }, [load]);

  // Charge le statut de like quand un membre est sélectionné (a une review)
  useEffect(() => {
    if (!selectedMember?.review || !userId) {
      setReviewLikeCount(0);
      setReviewLiked(false);
      return;
    }
    const loadLikes = async () => {
      const [{ count }, { data: myLike }] = await Promise.all([
        supabase
          .from("review_likes")
          .select("*", { count: "exact", head: true })
          .eq("book_id", id)
          .eq("reviewer_user_id", selectedMember.userId),
        supabase
          .from("review_likes")
          .select("id")
          .eq("book_id", id)
          .eq("reviewer_user_id", selectedMember.userId)
          .eq("liker_user_id", userId)
          .maybeSingle(),
      ]);
      setReviewLikeCount(count ?? 0);
      setReviewLiked(!!myLike);
    };
    loadLikes();
  }, [selectedMember, userId, id]);

  // Charge les notes de session du membre sélectionné
  useEffect(() => {
    if (!selectedMember || !book) { setSelectedMemberSessionNotes([]); return; }
    const loadSessionNotes = async () => {
      const { data: mb } = await supabase
        .from("books")
        .select("id")
        .ilike("title", titleLike(book.title))
        .eq("user_id", selectedMember.userId)
        .maybeSingle();
      if (!mb) { setSelectedMemberSessionNotes([]); return; }
      const { data: mlogs } = await supabase
        .from("reading_logs")
        .select("date, session_notes, session_photo_url, session_private")
        .eq("book_id", (mb as any).id)
        .or("session_private.is.null,session_private.eq.false")
        .not("session_notes", "is", null)
        .order("date", { ascending: true });
      setSelectedMemberSessionNotes(
        ((mlogs as any[]) || []).filter((l) => l.session_notes)
      );
    };
    loadSessionNotes();
  }, [selectedMember, book]);

  const toggleReviewLike = async () => {
    if (!selectedMember?.review || !userId || likeLoading || selectedMember.userId === userId) return;
    setLikeLoading(true);
    if (reviewLiked) {
      await supabase
        .from("review_likes")
        .delete()
        .eq("book_id", id)
        .eq("reviewer_user_id", selectedMember.userId)
        .eq("liker_user_id", userId);
      setReviewLiked(false);
      setReviewLikeCount((c) => Math.max(0, c - 1));
    } else {
      await supabase.from("review_likes").insert({
        book_id: id,
        reviewer_user_id: selectedMember.userId,
        liker_user_id: userId,
      });
      setReviewLiked(true);
      setReviewLikeCount((c) => c + 1);
      // Notification pour l'auteur de la review
      if (selectedMember.userId !== userId && book) {
        await supabase.from("notifications").insert({
          user_id: selectedMember.userId,
          type: "review_like",
          from_user_id: userId,
          book_id: id,
          book_title: book.title,
        });
        const senderName = user?.user_metadata?.display_name || user?.email?.split("@")[0] || "Quelqu'un";
        notifyUser(selectedMember.userId, "Swena", `${senderName} a aimé ta critique sur «${book.title}»`, `/livre/${id}`, "likes");
      }
    }
    setLikeLoading(false);
  };

  const setRating = async (value: number) => {
    if (!activeBook) return;
    updateActiveBook({ ...activeBook, rating: value });
    await supabase.from("books").update({ rating: value }).eq("id", activeBook.id);
  };

  const saveNotes = async () => {
    if (!activeBook) return;
    await supabase.from("books").update({ notes: notesDraft }).eq("id", activeBook.id);
    updateActiveBook({ ...activeBook, notes: notesDraft });
    setEditingNotes(false);
  };

  // Récupère les infos du livre depuis le web pour pré-remplir le formulaire d'édition.
  const enrichInfoFromWeb = async () => {
    const title = (infoDraft.title || book?.title || "").trim();
    const author = (infoDraft.author || book?.author || "").trim();
    if (!title) { setEnrichInfoMsg("Renseigne au moins le titre."); return; }
    setEnrichingInfo(true);
    setEnrichInfoMsg(null);
    try {
      const [enrichRes, coversRes] = await Promise.all([
        fetch(`/api/books/enrich?title=${encodeURIComponent(title)}&author=${encodeURIComponent(author)}`)
          .then((r) => (r.ok ? r.json() : { summary: null, year: null, genres: [], isbn: null }))
          .catch(() => ({ summary: null as string | null, year: null as number | null, genres: [] as string[], isbn: null as string | null })),
        fetch(`/api/books/covers?title=${encodeURIComponent(title)}&author=${encodeURIComponent(author)}`)
          .then((r) => (r.ok ? r.json() : { covers: [] }))
          .catch(() => ({ covers: [] as string[] })),
      ]);
      const cover = (coversRes.covers && coversRes.covers[0]) || "";
      setInfoDraft((d) => ({
        ...d,
        author: d.author.trim() || author,
        year: enrichRes.year ? String(enrichRes.year) : d.year,
        summary: enrichRes.summary || d.summary,
        isbn: d.isbn.trim() || enrichRes.isbn || "",
        // On conserve la couverture actuelle si elle existe ; on ne la remplit que si vide.
        coverUrl: d.coverUrl || cover,
      }));
      // Genres : ajoutés directement à ceux du livre (liste canonique, étiquette Fiction / Non-Fiction
      // déduite). Visibles et modifiables dans le formulaire avant d'enregistrer.
      const currentGenres = infoDraft.genre.split(", ").filter(Boolean);
      const mergedGenres = normalizeGenres([...currentGenres, ...((enrichRes.genres ?? []) as string[])], { web: true }).genre;
      const newGenres = mergedGenres.split(", ").filter((g) => g && !currentGenres.includes(g));
      if (mergedGenres) setInfoDraft((d) => ({ ...d, genre: mergedGenres }));

      const got = !!enrichRes.summary || !!enrichRes.year || (coversRes.covers?.length ?? 0) > 0 || newGenres.length > 0;
      setEnrichInfoMsg(
        got
          ? `Infos récupérées${newGenres.length ? `, genres ajoutés : ${newGenres.join(", ")}` : ""}. Vérifie puis enregistre. Utilise ✎ pour changer la couverture.`
          : "Aucune information trouvée pour ce titre.",
      );
    } catch {
      setEnrichInfoMsg("Récupération indisponible pour le moment.");
    } finally {
      setEnrichingInfo(false);
    }
  };

  const saveInfo = async () => {
    if (!book) return;
    const year = infoDraft.year ? Number(infoDraft.year) : null;
    const pages = infoDraft.pages ? Number(infoDraft.pages) : book.pages;
    const update = {
      title: infoDraft.title.trim() || book.title,
      author: infoDraft.author.trim() || book.author,
      published_year: year,
      summary: infoDraft.summary.trim() || null,
      cover_url: infoDraft.coverUrl.trim() || null,
      isbn13: infoDraft.isbn.replace(/[^0-9Xx]/g, "") || null,
      genre: infoDraft.genre.trim() || null,
      series: infoDraft.series.trim() || null,
      series_number: infoDraft.series.trim() && infoDraft.seriesNumber ? Number(infoDraft.seriesNumber.replace(",", ".")) : null,
    };
    if (isAdmin) {
      // Admin : métadonnées globales (toutes les copies), pages uniquement sur sa propre copie
      const { data: { session } } = await supabase.auth.getSession();
      await fetch("/api/books/update-metadata", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session?.access_token ?? ""}`,
        },
        body: JSON.stringify({ title: book.title, author: book.author, seriesNumber: book.series_number ?? null, update }),
      });
      if (activeBook) {
        await supabase.from("books").update({ pages }).eq("id", activeBook.id);
      }
    } else if (activeBook) {
      await supabase.from("books").update({ ...update, pages }).eq("id", activeBook.id);
    }
    setBook({ ...book, ...update, pages });
    if (activeBook) updateActiveBook({ ...activeBook, ...update, pages });
    setEditingInfo(false);
  };

  const deleteLog = async (logId: number) => {
    await supabase.from("reading_logs").delete().eq("id", logId);
    load();
  };

  const abandon = async () => {
    if (!activeBook) return;
    if (!confirm(`Marquer « ${book?.title} » comme abandonné ?`)) return;
    await supabase.from("books").update({ status: "abandoned" }).eq("id", activeBook.id);
    router.push("/");
  };

  const pause = async () => {
    if (!activeBook) return;
    await supabase.from("books").update({ status: "paused" }).eq("id", activeBook.id);
    updateActiveBook({ ...activeBook, status: "paused" });
  };

  const resume = async () => {
    if (!activeBook) return;
    await supabase.from("books").update({ status: "reading" }).eq("id", activeBook.id);
    updateActiveBook({ ...activeBook, status: "reading" });
  };

  const remove = async () => {
    if (!activeBook) return;
    if (!confirm(`Supprimer « ${book?.title} » et son historique ?`)) return;
    await supabase.from("reading_logs").delete().eq("book_id", activeBook.id);
    await supabase.from("books").delete().eq("id", activeBook.id);
    router.push("/bibliotheque");
  };

  // Marquer comme lu sans date
  const markAsReadNoDate = async () => {
    if (!activeBook || markingRead) return;
    // Un appui par erreur terminait le livre sans retour possible : on confirme s'il reste des pages
    if (
      activeBook.progress < activeBook.pages &&
      !confirm(`Tu es à la page ${activeBook.progress} sur ${activeBook.pages}. Marquer « ${book?.title} » comme terminé ?`)
    ) return;
    setMarkingRead(true);
    const todayDate = todayISO();
    await supabase
      .from("books")
      .update({ status: "completed", progress: activeBook.pages, date_read: todayDate })
      .eq("id", activeBook.id);
    updateActiveBook({ ...activeBook, status: "completed", progress: activeBook.pages, date_read: todayDate });
    setMarkingRead(false);
    setShowConfetti(true);
    setTimeout(() => setShowConfetti(false), 3800);
    if (!activeBook.genre) setShowGenrePicker(true);
  };

  const saveProgress = async () => {
    if (!activeBook || !userId) return;
    const newPage = parseInt(progressDraft, 10);
    if (isNaN(newPage) || newPage < 0 || newPage > activeBook.pages) return;
    setSavingProgress(true);

    await supabase.from("books").update({ progress: newPage }).eq("id", activeBook.id);

    // Met aussi à jour le dernier log pour rester cohérent avec le journal
    const { data: latestLog } = await supabase
      .from("reading_logs")
      .select("id, end_page, pages_read")
      .eq("user_id", userId)
      .eq("book_id", activeBook.id)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1);

    if (latestLog?.[0]) {
      const delta = newPage - latestLog[0].end_page;
      await supabase.from("reading_logs").update({
        end_page: newPage,
        pages_read: Math.max(0, latestLog[0].pages_read + delta),
      }).eq("id", latestLog[0].id);
    }

    updateActiveBook({ ...activeBook, progress: newPage });
    setSavingProgress(false);
    setEditingProgress(false);
  };

  const saveGenre = async (genre: string) => {
    if (!activeBook || savingGenre) return;
    setSavingGenre(true);
    await supabase.from("books").update({ genre }).eq("id", activeBook.id);
    updateActiveBook({ ...activeBook, genre });
    setSavingGenre(false);
    setShowGenrePicker(false);
  };

  const saveGenreMulti = async () => {
    if (!book || savingGenreEdit) return;
    setSavingGenreEdit(true);
    const genre = genreSelection.length > 0 ? genreSelection.join(", ") : null;
    if (isAdmin) {
      // Admin : le genre s'applique à toutes les copies du livre
      const { data: { session } } = await supabase.auth.getSession();
      await fetch("/api/books/update-metadata", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token ?? ""}` },
        body: JSON.stringify({ title: book.title, update: { genre } }),
      });
    } else if (activeBook) {
      await supabase.from("books").update({ genre }).eq("id", activeBook.id);
    }
    setBook({ ...book, genre });
    if (activeBook) updateActiveBook({ ...activeBook, genre });
    setSavingGenreEdit(false);
    setEditingGenre(false);
  };

  // Relecture passée : la fiche du livre garde toujours la lecture la plus récente, les
  // précédentes vont dans book_read_sessions (on ne perd plus la date de la 1re lecture).
  const addRelecture = async () => {
    if (!activeBook || !userId || !relectureDraft.date_read || savingRelecture) return;
    setSavingRelecture(true);
    const past = { date_started: relectureDraft.date_started || null, date_read: relectureDraft.date_read };
    const newer = !activeBook.date_read || past.date_read > activeBook.date_read;
    if (newer) {
      if (activeBook.date_read) {
        await supabase.from("book_read_sessions").insert({ book_id: activeBook.id, user_id: userId, date_started: activeBook.date_started ?? null, date_read: activeBook.date_read });
      }
      await supabase.from("books").update(past).eq("id", activeBook.id);
      updateActiveBook({ ...activeBook, ...past });
    } else {
      await supabase.from("book_read_sessions").insert({ book_id: activeBook.id, user_id: userId, ...past });
    }
    setSavingRelecture(false);
    setAddingRelecture(false);
    setRelectureDraft({ date_started: "", date_read: "" });
    setRelectureMode("choice");
    load();
  };

  // Relecture maintenant : la lecture terminée est archivée, le livre repasse en cours à la page 0
  const beginReread = async () => {
    if (!activeBook || !userId || startingReread) return;
    setStartingReread(true);
    const ok = await startReread(activeBook.id, userId);
    setStartingReread(false);
    if (!ok) { alert("La relecture n'a pas pu être lancée. Réessaie."); return; }
    setAddingRelecture(false);
    setRelectureMode("choice");
    load();
  };

  // Groupement par jour : pages cumulées, toutes les notes/photos du jour conservées
  const groupedLogs = (() => {
    const map = new Map<string, ReadingLog & { extraNotes: string[]; extraPhotos: string[] }>();
    [...logs]
      .sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? ""))
      .forEach((log) => {
        if (!map.has(log.date)) {
          map.set(log.date, {
            ...log,
            extraNotes: log.session_notes ? [log.session_notes] : [],
            extraPhotos: log.session_photo_url ? [log.session_photo_url] : [],
          });
        } else {
          const e = map.get(log.date)!;
          e.pages_read += log.pages_read;
          e.end_page = Math.max(e.end_page, log.end_page);
          if (log.session_notes) e.extraNotes.push(log.session_notes);
          if (log.session_photo_url) e.extraPhotos.push(log.session_photo_url);
        }
      });
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  })();

  // activeBook = copie de l'user (myBook si navigué depuis un autre profil, book sinon)
  const activeBook = myBook ?? (book?.user_id === userId ? book : null);

  // Met à jour la bonne entrée selon le contexte (own copy vs direct ownership)
  const updateActiveBook = (updated: Book) => {
    if (myBook) setMyBook(updated);
    else setBook(updated);
  };

  if (loading) {
    return (
      <div className="py-24 text-center text-xs font-medium uppercase tracking-wider text-muted">
        Chargement…
      </div>
    );
  }
  if (!book) {
    return (
      <div className="py-24 text-center">
        <p className="font-serif text-lg text-ink">Livre introuvable.</p>
        <Button variant="ghost" onClick={() => router.push("/bibliotheque")} className="mt-4">
          Retour à la bibliothèque
        </Button>
      </div>
    );
  }

  const isOwner = !!activeBook;
  const canEdit = isOwner || isAdmin;
  const p = activeBook ? pct(activeBook) : 0;
  const done = activeBook ? isCompleted(activeBook) : false;
  const abandoned = activeBook ? isAbandoned(activeBook) : false;
  const isPaused = activeBook?.status === "paused";
  // Nombre de pages « typique » : moyenne de toutes les éditions des lecteurs, arrondie à la dizaine
  const typicalPages = (() => {
    const counts = [...memberActivity.map((m) => m.pages), book?.pages ?? 0].filter((n) => n > 0);
    if (counts.length < 2) return null;
    return Math.round(counts.reduce((a, b) => a + b, 0) / counts.length / 10) * 10;
  })();
  const stats = activeBook ? readingStats(activeBook, logs) : { startDate: null, endDate: null, durationDays: null, pagesPerDay: null };
  const rating = activeBook?.rating || 0;

  // Partage façon Letterboxd : carte 9:16 (couverture, avatar, note) pour les stories
  const openShareCard = async () => {
    if (!user?.id || !book) return;
    const { data: prof } = await supabase.from("user_profiles").select("display_name, avatar_url").eq("id", user.id).single();
    setShareCard({ title: book.title, author: book.author ?? "", coverUrl: book.cover_url ?? null, rating, avatarUrl: prof?.avatar_url ?? null, name: prof?.display_name ?? "" });
  };
  // Partage du lien d'invitation avec un mot sur la lecture
  const shareLink = async () => {
    if (!user?.id || !book) return;
    const url = `${window.location.origin}/register?ref=${user.id}`;
    const text = `${rating > 0 ? `J'ai noté « ${book.title} » ${rating}/5` : `Je lis « ${book.title} »`} sur Swena.`;
    try {
      if (navigator.share) await navigator.share({ title: book.title, text, url });
      else await navigator.clipboard.writeText(`${text} ${url}`);
    } catch { /* partage annulé */ }
  };
  const timesRead = 1 + readSessions.length;

  // Stats communauté
  const communityCompleted = memberActivity.filter((m) => m.status === "completed").length + (activeBook && isCompleted(activeBook) ? 1 : 0);
  const communityReading  = memberActivity.filter((m) => m.status === "reading").length  + (activeBook?.status === "reading" ? 1 : 0);
  const communityWant     = memberActivity.filter((m) => m.status === "to-read").length  + (activeBook?.status === "to-read" ? 1 : 0);
  const ratedInClub = memberActivity.filter((m) => (m.rating ?? 0) > 0);
  const allClubRatings = [
    ...ratedInClub.map((m) => m.rating!),
    ...(rating > 0 ? [rating] : []),
  ];
  const clubRaterCount = allClubRatings.length;
  const clubAvgRating =
    clubRaterCount > 0
      ? allClubRatings.reduce((s, r) => s + r, 0) / clubRaterCount
      : 0;
  const membersWithReview = memberActivity.filter((m) => !!m.review);
  const cleanSummary = book.summary ? cleanSummaryText(book.summary) : "";

  return (
    <div className="animate-fadeIn -mx-5 md:-mx-10">
      {showConfetti && <Confetti />}

      {/* Bandeau décoratif : couverture floutée en arrière-plan (façon Letterboxd) */}
      <div className="relative h-32 overflow-hidden bg-card md:h-44 md:rounded-t-3xl">
        {book.cover_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={book.cover_url}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full scale-125 object-cover opacity-50 blur-2xl"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-paper/20 via-paper/75 to-paper" />
        <button
          onClick={() => router.back()}
          className="absolute left-5 top-4 flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-card text-lg text-ink md:left-10"
          aria-label="Retour"
        >
          ‹
        </button>
      </div>

      {/* Cover+achat / titre+résumé / panneau latéral — colonnes façon Letterboxd, même principe mobile et desktop */}
      <div className="grid grid-cols-[100px_1fr] items-start gap-x-4 gap-y-6 px-5 pt-6 md:grid-cols-[220px_1fr_300px] md:gap-8 md:px-10">

        {/* Couverture + achat — une seule colonne, jamais coupée en deux lignes */}
        <div className="col-start-1 flex flex-col items-start gap-3">
          <Cover
            id={book.id}
            title={book.title}
            coverUrl={book.cover_url}
            className="h-[145px] w-[100px] md:h-[280px] md:w-[192px]"
            rounded="rounded-[3px]"
            priority
          />


          {canEdit && (
            <button
              onClick={() => { setEditingInfo(true); setEnrichInfoMsg(null); }}
              className="text-[11px] font-medium text-violet-deep underline decoration-violet/40 underline-offset-2"
            >
              Modifier les informations
            </button>
          )}
        </div>

        {/* Titre, auteur, infos, genres, résumé */}
        <div className="col-start-2 flex flex-col items-start gap-3 text-left md:row-span-2">
          <div>
            {book.series && (
              <p className="mb-1 text-[11.5px] font-bold uppercase tracking-wide text-violet-deep">
                {book.series}{tomeLabel(book.series_number) ? ` · ${tomeLabel(book.series_number)}` : ""}
              </p>
            )}
            <h1 className="font-serif text-2xl font-extrabold italic text-ink md:text-[34px] md:leading-tight">{book.title}</h1>
            <p className="mt-1 text-sm text-ink-2 md:text-base">
              {splitAuthors(book.author).length === 0 ? book.author : splitAuthors(book.author).map((a, i, arr) => (
                <span key={a}>
                  <Link href={authorHref(a)} className="underline decoration-line decoration-1 underline-offset-[3px] transition-colors hover:text-violet-deep hover:decoration-violet/50">
                    {a}
                  </Link>
                  {i < arr.length - 2 ? ", " : i === arr.length - 2 ? " et " : ""}
                </span>
              ))}
            </p>
            {book.user_id === user?.id && book.owned_physical && (
              <div className="mt-2 flex flex-col items-start gap-2">
                {book.lent_to ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card px-3 py-2 text-[12px] text-ink-2">
                    <span>Prêté à <span className="font-semibold text-ink">{book.lent_to}</span>{book.lent_at ? ` le ${new Date(book.lent_at + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}` : ""}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        const { error } = await supabase.from("books").update({ lent_to: null, lent_at: null }).eq("id", book.id);
                        if (!error) setBook({ ...book, lent_to: null, lent_at: null });
                      }}
                      className="font-semibold text-violet-deep hover:underline"
                    >
                      Il est revenu
                    </button>
                  </div>
                ) : lendOpen ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input value={lendTo} onChange={(e) => setLendTo(e.target.value)} placeholder="Prêté à…" className="w-40 rounded-lg border border-line bg-input px-2.5 py-1.5 text-[12.5px] text-ink outline-none focus:border-violet" />
                    <DatePicker value={lendAt} onChange={setLendAt} />
                    <button
                      type="button"
                      disabled={!lendTo.trim()}
                      onClick={async () => {
                        const { error } = await supabase.from("books").update({ lent_to: lendTo.trim(), lent_at: lendAt }).eq("id", book.id);
                        if (!error) { setBook({ ...book, lent_to: lendTo.trim(), lent_at: lendAt }); setLendOpen(false); setLendTo(""); }
                      }}
                      className="rounded-full bg-violet px-3 py-1.5 text-[12px] font-semibold text-white disabled:opacity-40"
                    >
                      Noter le prêt
                    </button>
                  </div>
                ) : (
                  <button type="button" onClick={() => setLendOpen(true)} className="text-[11.5px] font-semibold text-muted hover:text-violet-deep">Je l'ai prêté</button>
                )}
              </div>
            )}
            {(book.published_year || book.pages || typicalPages) && (
              <p className="mt-1.5 text-[11.5px] text-muted">
                {book.published_year ? book.published_year : null}
                {book.published_year && book.pages ? " · " : null}
                {typicalPages ? `environ ${typicalPages} pages` : book.pages ? `${book.pages} pages` : null}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 md:justify-start">
            {book.genre
              ? book.genre.split(", ").filter(Boolean).map((g) => (
                  <Pill key={g} tone="sage">{g}</Pill>
                ))
              : null}
            {stats.durationDays != null && (
              <Pill tone="violet">Lu en {stats.durationDays} jour{stats.durationDays > 1 ? "s" : ""}</Pill>
            )}
            {canEdit && (
              <button
                onClick={() => {
                  setGenreSelection((activeBook?.genre ?? book.genre)?.split(", ").filter(Boolean) || []);
                  setEditingGenre((v) => !v);
                }}
                className="rounded-full border border-dashed border-violet/40 px-2.5 py-0.5 text-[10.5px] font-medium text-muted transition-colors hover:border-violet hover:text-violet-deep"
              >
                {editingGenre ? "✕ Fermer" : (activeBook?.genre ?? book.genre) ? "Modifier le genre" : "+ Genre"}
              </button>
            )}
          </div>

          {/* Panneau d'édition des genres (multi-sélection) */}
          {editingGenre && (
            <div className="w-full rounded-2xl border border-violet/20 bg-violet-soft p-4 flex flex-col gap-3 text-left">
              <p className="text-[12.5px] font-medium text-ink-2">
                Sélectionne le ou les genres :
              </p>
              <div className="flex flex-wrap gap-2">
                {GENRES.map((g) => {
                  const active = genreSelection.includes(g);
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() =>
                        setGenreSelection((prev) =>
                          active ? prev.filter((x) => x !== g) : [...prev, g]
                        )
                      }
                      className={`rounded-full border px-3 py-1.5 text-[11.5px] font-medium transition-colors ${
                        active
                          ? "border-violet bg-violet text-cream"
                          : "border-line bg-input text-ink hover:border-violet/40 hover:text-violet-deep"
                      }`}
                    >
                      {g}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setEditingGenre(false)} className="flex-1 py-2 text-sm">
                  Annuler
                </Button>
                <Button onClick={saveGenreMulti} disabled={savingGenreEdit} className="flex-1 py-2 text-sm">
                  {savingGenreEdit ? "…" : "Enregistrer"}
                </Button>
              </div>
            </div>
          )}

          {/* Résumé — tronqué en fondu façon Letterboxd tant qu'il n'est pas déplié */}
          {cleanSummary && (() => {
            const isLong = cleanSummary.length > 260;
            return (
              <div className="flex flex-col gap-2 text-left">
                <h2 className="font-serif text-[15px] font-medium text-ink">Résumé</h2>
                <div className="relative">
                  <p
                    className={`text-[13px] leading-relaxed text-ink-2 ${!summaryExpanded && isLong ? "max-h-[92px] overflow-hidden" : ""}`}
                    style={{ whiteSpace: "pre-line" }}
                  >
                    {cleanSummary}
                  </p>
                  {!summaryExpanded && isLong && (
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-9 bg-gradient-to-t from-paper to-transparent" />
                  )}
                </div>
                {isLong && (
                  <button
                    type="button"
                    onClick={() => setSummaryExpanded((v) => !v)}
                    className="self-start text-[11.5px] font-medium text-violet-deep"
                  >
                    {summaryExpanded ? "Réduire" : "Lire la suite"}
                  </button>
                )}
              </div>
            );
          })()}
        </div>

        {/* Panneau latéral — le club et ce livre (note, chiffres, membres), puis ma relation au livre */}
        <div className="col-span-2 flex flex-col gap-3 md:col-span-1 md:col-start-3 md:row-span-2">
          {(memberActivity.length > 0 || communityCompleted > 0 || clubRaterCount > 0) && (
            <div data-tour="book-club" className="flex flex-col gap-2.5 border-b border-line pb-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-serif text-[15px] font-medium text-ink">Le club et ce livre</h2>
                {clubRaterCount > 0 && (
                  <p className="flex items-baseline gap-1 whitespace-nowrap">
                    <span className="text-gold text-sm leading-none">★</span>
                    <span className="font-serif text-base font-bold text-ink">{clubAvgRating.toFixed(1).replace(".", ",")}</span>
                    <span className="text-[11px] text-muted">/ 5 · {clubRaterCount} lecteur{clubRaterCount > 1 ? "s" : ""}</span>
                  </p>
                )}
              </div>
              <div className="grid grid-cols-3 divide-x divide-line text-center">
                {([
                  { count: communityCompleted, label: "ont lu", key: "completed" },
                  { count: communityReading, label: "en cours", key: "reading" },
                  { count: communityWant, label: "veulent lire", key: "to-read" },
                ] as const).map(({ count, label, key }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => count > 0 && setClubSheet(key)}
                    disabled={count === 0}
                    className="group flex flex-col rounded-lg py-0.5 transition-colors enabled:hover:bg-violet-soft/50 enabled:active:bg-violet-soft"
                  >
                    <span className="font-serif text-lg font-black leading-tight text-ink">{count}</span>
                    <span className="text-[10px] text-muted group-enabled:group-hover:text-violet-deep">{label}{count > 0 ? " ›" : ""}</span>
                  </button>
                ))}
              </div>
              {memberActivity.length > 0 && (
                <div className="-mx-2 flex gap-3 overflow-x-auto px-2 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {memberActivity.map((m) => (
                    <button key={m.userId} onClick={() => setSelectedMember(m)} className="flex shrink-0 flex-col items-center gap-0.5">
                      <div className="relative">
                        <AvatarImg
                          url={m.avatarUrl}
                          name={m.displayName}
                          className={`h-9 w-9 text-[11px] font-semibold ring-2 ring-offset-1 ${
                            m.status === "completed" ? "ring-success/60" : m.status === "reading" ? "ring-violet/50" : "ring-line"
                          }`}
                        />
                        {m.isFollowed && (
                          <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-violet text-[7px] text-white">✓</span>
                        )}
                      </div>
                      <span className="max-w-[44px] truncate text-[9.5px] text-muted">{m.displayName.split(" ")[0]}</span>
                      {(m.rereading || m.reads > 1) && (
                        <span className="rounded-full bg-violet-soft px-1.5 text-[8.5px] font-bold leading-[14px] text-violet-deep" title={m.rereading ? "Relecture en cours" : `Lu ${m.reads} fois`}>
                          {m.rereading ? "relit" : `×${m.reads}`}
                        </span>
                      )}
                      {(m.rating ?? 0) > 0 && (
                        <span className="text-[9px] font-bold leading-none text-gold">{"★".repeat(Math.max(1, Math.round(m.rating!)))}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {isOwner ? (
            <div data-tour="book-actions" className="flex flex-col gap-3 border-b border-line pb-4">
              {/* Actions : une rangée de pastilles, façon Letterboxd */}
              <div className="flex gap-2">
                {!done && !abandoned && !isPaused && (
                  <>
                    <button onClick={markAsReadNoDate} disabled={markingRead} className="flex h-[58px] flex-1 flex-col items-center justify-center gap-1 rounded-xl border border-line bg-paper text-[11px] font-medium text-ink-2 transition-colors hover:border-success/50 hover:text-success active:scale-[0.97]">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]"><path d="M20 6 9 17l-5-5"/></svg>
                      {markingRead ? "…" : "Lu"}
                    </button>
                    <button onClick={pause} className="flex h-[58px] flex-1 flex-col items-center justify-center gap-1 rounded-xl border border-line bg-paper text-[11px] font-medium text-ink-2 transition-colors hover:border-violet/50 hover:text-violet-deep active:scale-[0.97]">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]"><path d="M8 5v14M16 5v14"/></svg>
                      Pause
                    </button>
                    <button onClick={abandon} className="flex h-[58px] flex-1 flex-col items-center justify-center gap-1 rounded-xl border border-line bg-paper text-[11px] font-medium text-ink-2 transition-colors hover:border-danger/40 hover:text-danger active:scale-[0.97]">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]"><circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/></svg>
                      Abandon
                    </button>
                  </>
                )}
                {done && (
                  <div className="flex h-[58px] flex-1 flex-col items-center justify-center gap-1 rounded-xl border border-success-soft bg-success-soft text-[11px] font-semibold text-success">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]"><path d="M20 6 9 17l-5-5"/></svg>
                    Lu{timesRead > 1 ? ` · ${timesRead} fois` : ""}
                  </div>
                )}
                {isPaused && (
                  <>
                    <button onClick={resume} className="flex h-[58px] flex-1 flex-col items-center justify-center gap-1 rounded-xl border border-violet/40 bg-violet-soft text-[11px] font-semibold text-violet-deep active:scale-[0.97]">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]"><path d="M7 4.8v14.4a.6.6 0 0 0 .9.5l11.6-7.2a.6.6 0 0 0 0-1L7.9 4.3a.6.6 0 0 0-.9.5z"/></svg>
                      Reprendre
                    </button>
                    <button onClick={abandon} className="flex h-[58px] flex-1 flex-col items-center justify-center gap-1 rounded-xl border border-line bg-paper text-[11px] font-medium text-ink-2 hover:border-danger/40 hover:text-danger active:scale-[0.97]">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]"><circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/></svg>
                      Abandon
                    </button>
                  </>
                )}
                {abandoned && (
                  <div className="flex h-[58px] flex-1 flex-col items-center justify-center gap-1 rounded-xl border border-danger-soft bg-danger-soft text-[11px] font-semibold text-danger">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]"><circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/></svg>
                    Abandonné
                  </div>
                )}
                <button
                  data-tour="book-more"
                  onClick={() => setMoreOpen((v) => !v)}
                  aria-label="Plus d'actions"
                  aria-expanded={moreOpen}
                  className="flex h-[58px] w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-paper text-ink-2 transition-colors hover:border-violet/50 hover:text-violet-deep"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]"><circle cx="5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="19" cy="12" r="1.2" fill="currentColor"/></svg>
                </button>
              </div>
              {moreOpen && (
                <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
                  <button onClick={() => void openShareCard()} className="text-[12.5px] font-semibold text-violet-deep hover:underline">
                    Partager en story
                  </button>
                  <button onClick={() => void shareLink()} className="text-[12.5px] font-semibold text-violet-deep hover:underline">
                    Partager
                  </button>
                  <button onClick={remove} className="text-[12px] font-medium text-danger hover:underline">
                    Supprimer ce livre
                  </button>
                </div>
              )}

              {/* Ma note : étoiles à toucher, centrées */}
              <div className="flex items-center justify-center">
                {[1, 2, 3, 4, 5].map((st) => (
                  <button key={st} onClick={() => setRating(st)} className="px-[3px] text-[30px] leading-none" aria-label={`${st} étoile${st > 1 ? "s" : ""}`}>
                    <span style={{ color: st <= Math.round(rating) ? "var(--color-gold)" : "#dad2c2" }}>★</span>
                  </button>
                ))}
              </div>
              {book.user_id === user?.id && (
                <ReadSupportRow
                  format={(book.read_format as ReadFormat | null) ?? null}
                  onFormat={async (f) => {
                    const prev = book.read_format ?? null;
                    setBook({ ...book, read_format: f });
                    const { error } = await supabase.from("books").update({ read_format: f }).eq("id", book.id);
                    if (error) setBook({ ...book, read_format: prev });
                  }}
                  owned={!!book.owned_physical}
                  onOwned={async (v) => {
                    const prev = !!book.owned_physical;
                    setBook({ ...book, owned_physical: v });
                    const { error } = await supabase.from("books").update({ owned_physical: v }).eq("id", book.id);
                    if (error) setBook({ ...book, owned_physical: prev });
                  }}
                />
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4">
              <h2 className="font-serif text-[15px] font-medium text-ink">Ta bibliothèque</h2>
              <p className="text-[12px] text-ink-2">Ajoute ce livre pour suivre ta lecture.</p>
              <button
                onClick={quickAddWishlist}
                className={`flex h-10 items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition-colors ${
                  wishlistAdded
                    ? "border-violet bg-violet text-cream"
                    : "border-violet/40 bg-violet-soft text-violet-deep hover:bg-violet hover:text-cream"
                }`}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill={wishlistAdded ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>
                </svg>
                {wishlistAdded ? "Dans ma liste" : "Envie de lire"}
              </button>
              <Button onClick={() => setShowAddModal(true)} className="w-full py-2.5">
                + Ajouter à ma bibliothèque
              </Button>
              <AskFriends friends={memberActivity.filter((m) => m.isFollowed && (m.status === "completed" || m.status === "reading"))} bookTitle={book.title} />
            </div>
          )}

        </div>
      </div>

      {/* Contenu principal restant : ma lecture / ma review / mes sessions */}
      <div className="flex flex-col gap-5 px-5 pt-6 md:px-10">
          {/* Ma lecture — visible uniquement par le propriétaire */}
          {isOwner && (
          <div className="flex flex-col gap-3 border-b border-line pb-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-[15px] font-medium text-ink">Ma lecture</h2>
              {isOwner && (
                <button data-tour="book-log" onClick={() => setShowLog(true)} className="text-xs font-medium text-violet-deep">
                  Noter une session
                </button>
              )}
            </div>
            {(stats.startDate || stats.endDate || stats.durationDays || stats.pagesPerDay) && (
              <div className="flex justify-between">
                <Stat label="Commencé" value={formatDate(stats.startDate)} />
                <Stat label={done ? "Terminé" : "Dernière"} value={formatDate(stats.endDate)} />
                <Stat label="Durée" value={stats.durationDays ? `${stats.durationDays} j` : "—"} accent="text-violet-deep" />
                <Stat label="Rythme" value={stats.pagesPerDay ? `${stats.pagesPerDay} p./j` : "—"} accent="text-sage" />
              </div>
            )}
            <ProgressBar value={p / 100} color={done ? "var(--color-success)" : "var(--color-violet)"} />

            {editingProgress ? (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={activeBook!.pages}
                  value={progressDraft}
                  onChange={(e) => setProgressDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") saveProgress(); if (e.key === "Escape") setEditingProgress(false); }}
                  autoFocus
                  className="w-20 rounded-lg border border-violet bg-input px-2 py-1 text-center text-sm font-bold text-ink outline-none"
                />
                <span className="text-[11px] text-muted">/ {activeBook!.pages} pages</span>
                <button
                  onClick={saveProgress}
                  disabled={savingProgress}
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-violet text-[11px] font-bold text-cream disabled:opacity-60"
                >
                  ✓
                </button>
                <button
                  onClick={() => setEditingProgress(false)}
                  className="flex h-6 w-6 items-center justify-center rounded-full border border-line text-[11px] text-muted"
                >
                  ✕
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <p className={`text-[11px] font-medium ${done ? "text-success" : "text-muted"}`}>
                  {done ? "Terminé · " : ""}
                  {activeBook!.progress} / {activeBook!.pages} pages
                </p>
                {!done && (
                  <button
                    onClick={() => { setProgressDraft(String(activeBook!.progress)); setEditingProgress(true); }}
                    title="Corriger la page"
                    className="flex h-5 w-5 items-center justify-center rounded-full text-muted transition-colors hover:bg-violet-soft hover:text-violet-deep"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                    </svg>
                  </button>
                )}
              </div>
            )}

            {/* Graphique évolution des notes : seulement pour ceux qui notent au fil de la lecture */}
            {ratingHistory.length > 0 && (
              <div className="border-t border-line pt-3">
                <RatingEvolutionChart history={ratingHistory} currentProgress={activeBook!.progress} />
              </div>
            )}

            {/* Historique des lectures : relectures archivées puis la lecture actuelle, dans l'ordre */}
            {(() => {
              const cur = activeBook!;
              const reading = !done && cur.status === "reading";
              const entries = [
                ...readSessions.map((s) => ({ key: `s-${s.id}`, start: s.date_started, end: s.date_read as string | null, now: false, goodreads: false })),
                ...((done && (cur.date_started || cur.date_read)) || (reading && readSessions.length > 0)
                  ? [{ key: "cur", start: cur.date_started ?? null, end: done ? cur.date_read ?? null : null, now: reading, goodreads: cur.import_source === "goodreads" && readSessions.length === 0 }]
                  : []),
              ];
              if (!entries.length || (entries.length === 1 && !done)) return null;
              return (
                <div className="flex flex-col gap-1.5">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">Lectures</p>
                  {entries.map((e, i) => (
                    <div key={e.key} className="flex items-center gap-2 py-0.5">
                      <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${e.now ? "border border-violet text-violet-deep" : "bg-violet text-cream"}`}>{i + 1}</span>
                      <div className="min-w-0 flex-1">
                        {e.start && <span className="text-[11px] text-muted">{formatDate(e.start)} →{" "}</span>}
                        <span className="text-[11.5px] font-medium text-ink">
                          {e.now ? "en cours" : e.end ? formatDate(e.end) : "Date inconnue"}
                        </span>
                        {i > 0 && (
                          <span className="ml-1.5 rounded-md bg-violet-soft px-1.5 py-0.5 text-[9.5px] font-medium text-violet-deep">Relecture</span>
                        )}
                        {e.goodreads && (
                          <span className="ml-1.5 rounded-md bg-[#f4f0e8] dark:bg-card px-1.5 py-0.5 text-[9.5px] font-medium text-muted">Goodreads</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}

            {/* Relire : maintenant (le livre repasse en cours) ou noter une relecture passée */}
            {isOwner && done && (
              <div>
                {!addingRelecture ? (
                  <button
                    onClick={() => { setAddingRelecture(true); setRelectureMode("choice"); }}
                    className="text-[12px] font-semibold text-violet-deep hover:underline"
                  >
                    ↺ Relire ce livre
                  </button>
                ) : relectureMode === "choice" ? (
                  <div className="flex flex-col gap-2.5 rounded-2xl border border-violet/20 bg-violet-soft p-3.5">
                    <p className="text-[12.5px] font-semibold text-ink">Relire ce livre</p>
                    <Button onClick={beginReread} disabled={startingReread} className="py-2.5 text-sm">
                      {startingReread ? "…" : "Commencer une relecture maintenant"}
                    </Button>
                    <p className="-mt-1 text-[11px] leading-snug text-muted">
                      Le livre repasse en cours à la page 0. Ta lecture précédente reste dans l&apos;historique, avec ta note et ta review.
                    </p>
                    <div className="flex gap-2">
                      <Button variant="ghost" onClick={() => setRelectureMode("past")} className="flex-1 py-2 text-[12.5px]">
                        Noter une relecture passée
                      </Button>
                      <Button variant="ghost" onClick={() => setAddingRelecture(false)} className="py-2 text-[12.5px]">
                        Annuler
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3 rounded-2xl border border-violet/20 bg-violet-soft p-3.5">
                    <p className="text-[12.5px] font-semibold text-ink">Relecture déjà terminée</p>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <p className="mb-1 text-[10.5px] font-medium text-muted">Début (optionnel)</p>
                        <input
                          type="date"
                          value={relectureDraft.date_started}
                          onChange={(e) => setRelectureDraft({ ...relectureDraft, date_started: e.target.value })}
                          className="w-full rounded-xl border border-line bg-input px-3 py-2 text-base text-ink outline-none focus:border-violet md:text-sm"
                        />
                      </div>
                      <div>
                        <p className="mb-1 text-[10.5px] font-medium text-muted">Fin (requis)</p>
                        <input
                          type="date"
                          value={relectureDraft.date_read}
                          onChange={(e) => setRelectureDraft({ ...relectureDraft, date_read: e.target.value })}
                          className="w-full rounded-xl border border-line bg-input px-3 py-2 text-base text-ink outline-none focus:border-violet md:text-sm"
                        />
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="ghost" onClick={() => { setRelectureMode("choice"); setRelectureDraft({ date_started: "", date_read: "" }); }} className="flex-1 py-2 text-sm">
                        ‹ Retour
                      </Button>
                      <Button onClick={addRelecture} disabled={savingRelecture || !relectureDraft.date_read} className="flex-1 py-2 text-sm">
                        {savingRelecture ? "…" : "Enregistrer"}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          )}

          {/* Avis et citations, rangés ensemble façon Letterboxd, sous « Ma lecture » */}
      <BookReviewsQuotes
        embedded
        bookId={id}
        title={book.title}
        members={memberActivity}
        ownBook={isOwner && activeBook ? { id: activeBook.id, title: activeBook.title, author: activeBook.author, cover_url: activeBook.cover_url } : null}
      />

          <BookSaga bookId={book.id} series={book.series} author={book.author} number={book.series_number} />

          {/* Ma review (visible uniquement par le propriétaire) */}
          {isOwner && <div className="flex flex-col gap-2 rounded-2xl border border-amber-soft bg-amber-soft p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-[15px] font-medium text-ink">Ma review</h2>
              {!editingNotes && (
                <button onClick={() => setEditingNotes(true)} className="text-xs font-medium text-amber-label">
                  {activeBook!.notes ? "Modifier" : "Ajouter"}
                </button>
              )}
            </div>
            {editingNotes ? (
              <div className="flex flex-col gap-2">
                <RichTextEditor
                  value={notesDraft}
                  onChange={setNotesDraft}
                  placeholder="Ta critique globale du livre, tes citations préférées… (visible par les membres du club)"
                  autoFocus
                />
                <div className="flex gap-2">
                  <Button onClick={saveNotes} className="px-4 py-2">Enregistrer</Button>
                  <Button
                    variant="ghost"
                    onClick={() => { setNotesDraft(activeBook!.notes || ""); setEditingNotes(false); }}
                    className="px-4 py-2"
                  >
                    Annuler
                  </Button>
                </div>
              </div>
            ) : activeBook!.notes ? (
              activeBook!.notes.startsWith("<") ? (
                <div
                  className="prose-review font-serif text-[13.5px] leading-relaxed text-ink-2"
                  dangerouslySetInnerHTML={{ __html: activeBook!.notes }}
                />
              ) : (
                <p className="font-serif text-[13.5px] leading-relaxed text-ink-2" style={{ whiteSpace: "pre-line" }}>
                  {activeBook!.notes}
                </p>
              )
            ) : (
              <p className="text-[13px] text-ink-2">Aucune review pour le moment.</p>
            )}
          </div>}

          {/* Sessions de lecture : un résumé, la liste complète s'ouvre dans une fenêtre */}
          {groupedLogs.length > 0 && (
            <button
              type="button"
              onClick={() => setShowSessions(true)}
              className="flex items-center gap-3 rounded-2xl border border-line bg-card p-3.5 text-left transition-colors hover:border-violet/40"
            >
              <div className="min-w-0 flex-1">
                <h2 className="font-serif text-[15px] font-medium text-ink">
                  Mes sessions <span className="font-sans text-xs font-normal text-muted">({groupedLogs.length})</span>
                </h2>
                <p className="mt-0.5 text-[12px] text-muted">
                  {logs.reduce((n, l) => n + l.pages_read, 0)} pages · dernière le {formatDateLong(groupedLogs[0].date)}
                </p>
              </div>
              <span className="text-[12.5px] font-semibold text-violet-deep">Voir tout ›</span>
            </button>
          )}
      </div>

      {/* Le club : qui a lu, qui lit, qui veut lire */}
      {clubSheet && (() => {
        const me: ReadonlyArray<MemberEntry> = activeBook && ((clubSheet === "completed" && isCompleted(activeBook)) || (clubSheet !== "completed" && activeBook.status === clubSheet))
          ? [{ userId: userId ?? "", displayName: "Toi", avatarUrl: null, rating: activeBook.rating || null, review: null, status: activeBook.status, dateRead: activeBook.date_read ?? null, isFollowed: false, progress: activeBook.progress, pages: activeBook.pages, reads: readSessions.length + (isCompleted(activeBook) ? 1 : 0), rereading: activeBook.status === "reading" && readSessions.length > 0 }]
          : [];
        const list = [...me, ...memberActivity.filter((m) => m.status === clubSheet)];
        const tabs = [
          { key: "completed", label: "Ont lu", n: communityCompleted },
          { key: "reading", label: "En cours", n: communityReading },
          { key: "to-read", label: "Veulent lire", n: communityWant },
        ] as const;
        return (
          <div className="fixed inset-0 z-[90] flex items-end justify-center bg-ink/40 md:items-center" onClick={() => setClubSheet(null)}>
            <div className="animate-slideUp flex max-h-[88dvh] w-full max-w-lg flex-col rounded-t-3xl bg-paper shadow-2xl md:rounded-3xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between gap-3 px-5 pt-4">
                <h3 className="font-serif text-lg font-black text-ink">Le club et ce livre</h3>
                <button type="button" onClick={() => setClubSheet(null)} className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-card text-sm text-ink-2" aria-label="Fermer">✕</button>
              </div>
              <div className="mt-3 flex gap-5 border-b border-line px-5">
                {tabs.map((t) => (
                  <button key={t.key} type="button" onClick={() => setClubSheet(t.key)} className={`relative pb-2 text-[13px] font-semibold transition-colors ${clubSheet === t.key ? "text-ink" : "text-muted hover:text-ink-2"}`}>
                    {t.label}<span className="ml-1 font-normal text-muted">{t.n}</span>
                    {clubSheet === t.key && <span className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-violet" />}
                  </button>
                ))}
              </div>
              <div className="flex flex-col overflow-y-auto px-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-2">
                {list.length === 0 && <p className="py-8 text-center text-[13px] text-muted">Personne pour le moment.</p>}
                {list.map((m) => {
                  const pc = m.pages > 0 ? Math.min(100, Math.round((m.progress / m.pages) * 100)) : 0;
                  return (
                    <Link key={m.userId + clubSheet} href={m.displayName === "Toi" ? "/compte" : `/membre/${m.userId}`} onClick={() => setClubSheet(null)} className="flex items-center gap-3 border-b border-line/70 py-3 last:border-b-0">
                      <AvatarImg url={m.avatarUrl} name={m.displayName} className="h-10 w-10 shrink-0 text-[12px] font-semibold" />
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2 text-[13.5px] font-semibold text-ink">
                          <span className="truncate">{m.displayName}</span>
                          {m.isFollowed && <span className="rounded-full bg-violet-soft px-1.5 py-0.5 text-[9px] font-semibold text-violet-deep">abonné</span>}
                        </p>
                        {clubSheet === "reading" ? (
                          <div className="mt-1.5 flex items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-violet-light"><div className="h-full rounded-full bg-violet" style={{ width: `${pc}%` }} /></div>
                            <span className="shrink-0 text-[11px] text-muted">{m.pages > 0 ? `p. ${m.progress} / ${m.pages} · ${pc} %` : `p. ${m.progress}`}</span>
                          </div>
                        ) : clubSheet === "completed" ? (
                          m.dateRead && <p className="text-[11px] text-muted">Lu le {formatDate(m.dateRead)}</p>
                        ) : (
                          <p className="text-[11px] text-muted">Dans sa liste « envie de lire »</p>
                        )}
                      </div>
                      {clubSheet === "completed" && (m.rating ?? 0) > 0 && (
                        <span className="shrink-0 text-right">
                          <span className="block text-[12px] font-bold leading-none text-gold">{"★".repeat(Math.max(1, Math.round(m.rating!)))}</span>
                          <span className="text-[11px] font-semibold text-ink">{m.rating!.toFixed(1).replace(".", ",")}</span>
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}


      {/* Toutes les sessions de lecture */}
      {showSessions && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-ink/40 md:items-center" onClick={() => setShowSessions(false)}>
          <div className="animate-slideUp flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-3xl bg-paper shadow-2xl md:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <h3 className="font-serif text-lg font-black text-ink">
                Mes sessions <span className="ml-1 font-sans text-xs font-normal text-muted">{groupedLogs.length}</span>
              </h3>
              <button type="button" onClick={() => setShowSessions(false)} className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-card text-sm text-ink-2" aria-label="Fermer">✕</button>
            </div>
            <div className="flex flex-col gap-3 overflow-y-auto px-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-4">
              {groupedLogs.map((log) => (
                <div key={log.date} className="flex items-center gap-3 rounded-2xl border border-line bg-card p-3.5">
                  <div className="flex flex-1 flex-col gap-2.5">
                    <p className="text-[12px] font-medium capitalize text-muted">{formatDateLong(log.date)}</p>
                    <div className="flex gap-2">
                      <div className="flex-1 rounded-xl bg-violet-soft px-3 py-2">
                        <p className="text-[9px] font-medium uppercase tracking-wide text-violet-deep">Lu ce jour</p>
                        <p className="font-serif text-base font-black text-violet-deep">+{log.pages_read}</p>
                      </div>
                      <div className="flex-1 rounded-xl bg-input px-3 py-2">
                        <p className="text-[9px] font-medium uppercase tracking-wide text-ink-2">Arrêté p.</p>
                        <p className="font-serif text-base font-black text-ink">{log.end_page}</p>
                      </div>
                    </div>
                    {log.extraNotes.map((note, ni) => (
                      note.startsWith("<") ? (
                        <div key={ni} className="prose-review rounded-xl bg-violet-soft px-3 py-2 font-serif text-[12.5px] leading-relaxed text-ink" dangerouslySetInnerHTML={{ __html: note }} />
                      ) : (
                        <p key={ni} className="rounded-xl bg-violet-soft px-3 py-2 font-serif text-[12.5px] leading-relaxed text-ink" style={{ whiteSpace: "pre-line" }}>{note}</p>
                      )
                    ))}
                    {log.extraPhotos.map((url, pi) => (
                      <button key={pi} type="button" onClick={() => setLightboxUrl(url)} className="group relative block w-full overflow-hidden rounded-xl border border-line bg-card">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt="Photo de session" className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => { logs.filter((l) => l.date === log.date).forEach((l) => deleteLog(l.id)); }}
                    className="ml-1 shrink-0 self-start text-muted hover:text-danger"
                    aria-label="Supprimer"
                  >✕</button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {isOwner && <LogReadingModal
        open={showLog}
        onClose={() => setShowLog(false)}
        books={[book]}
        defaultBookId={book.id}
        onSaved={(msg) => {
          load();
          if (msg.includes("terminé")) {
            setShowConfetti(true);
            setTimeout(() => setShowConfetti(false), 3800);
            if (!book.genre) setTimeout(() => setShowGenrePicker(true), 700);
          }
        }}
      />}

      {!isOwner && (
        <AddToLibraryModal
          open={showAddModal}
          onClose={() => setShowAddModal(false)}
          book={{ title: book.title, author: book.author, pages: book.pages, cover_url: book.cover_url, genre: book.genre, published_year: book.published_year, summary: book.summary, series: book.series, series_number: book.series_number }}
          onAdded={(msg) => { setAddedMsg(msg); setTimeout(() => setAddedMsg(null), 4000); }}
        />
      )}

      {addedMsg && (
        <div className="fixed bottom-[calc(env(safe-area-inset-bottom)+6.5rem)] left-1/2 z-[70] -translate-x-1/2 rounded-2xl border border-[#a78bfa]/45 bg-[#252131] px-4 py-2.5 text-sm font-medium text-[#fdfbf7] shadow-[0_8px_28px_rgba(0,0,0,0.4)] md:bottom-6">
          {addedMsg}
        </div>
      )}

      {canEdit && (
        <Modal
          open={editingInfo}
          onClose={() => { setEditingInfo(false); setEnrichInfoMsg(null); }}
          title="Modifier les informations"
          footer={
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => { setEditingInfo(false); setEnrichInfoMsg(null); }} className="flex-1 py-2.5">
                Annuler
              </Button>
              <Button onClick={saveInfo} className="flex-1 py-2.5">Enregistrer</Button>
            </div>
          }
        >
          <div className="flex flex-col gap-3">
            {/* Couverture : aperçu + bouton picker */}
            <div className="flex items-center gap-3">
              <div className="relative shrink-0">
                <Cover
                  id={0}
                  title={infoDraft.title || book.title}
                  coverUrl={infoDraft.coverUrl || null}
                  className="h-[90px] w-[62px]"
                  rounded="rounded-[3px]"
                />
                <button
                  type="button"
                  onClick={() => setShowCoverPickerEdit(true)}
                  className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-violet text-xs text-cream shadow-md"
                  title="Choisir une couverture"
                >
                  ✎
                </button>
              </div>
              <div className="min-w-0 flex-1">
                <p className="mb-1 text-[10.5px] font-medium text-muted">
                  URL couverture (ou utilise ✎)
                </p>
                <input
                  value={infoDraft.coverUrl}
                  onChange={(e) => setInfoDraft({ ...infoDraft, coverUrl: e.target.value })}
                  placeholder="https://…"
                  className="w-full rounded-xl border border-line bg-input px-3 py-2 text-xs text-ink outline-none focus:border-violet"
                />
              </div>
            </div>
            <input
              value={infoDraft.title}
              onChange={(e) => setInfoDraft({ ...infoDraft, title: e.target.value })}
              placeholder="Titre"
              className="w-full rounded-xl border border-line bg-input px-3 py-2 text-sm text-ink outline-none focus:border-violet"
            />
            <input
              value={infoDraft.author}
              onChange={(e) => setInfoDraft({ ...infoDraft, author: e.target.value })}
              placeholder="Auteur"
              className="w-full rounded-xl border border-line bg-input px-3 py-2 text-sm text-ink outline-none focus:border-violet"
            />
            <div className="flex gap-2">
              <input
                value={infoDraft.series}
                onChange={(e) => setInfoDraft({ ...infoDraft, series: e.target.value })}
                placeholder="Saga (ex. Harry Potter)"
                className="min-w-0 flex-[2] rounded-xl border border-line bg-input px-3 py-2 text-sm text-ink outline-none focus:border-violet"
              />
              <input
                value={infoDraft.seriesNumber}
                onChange={(e) => setInfoDraft({ ...infoDraft, seriesNumber: e.target.value })}
                placeholder="Tome"
                inputMode="decimal"
                className="min-w-0 flex-1 rounded-xl border border-line bg-input px-3 py-2 text-sm text-ink outline-none focus:border-violet"
              />
            </div>

            {/* Enrichissement automatique depuis le web */}
            <button
              type="button"
              onClick={enrichInfoFromWeb}
              disabled={enrichingInfo || (infoDraft.title || book.title).trim().length < 2}
              className="flex items-center justify-center gap-2 rounded-xl border border-violet/40 bg-violet-soft py-2 text-[12px] font-semibold text-violet-deep transition-colors hover:border-violet disabled:opacity-50"
            >
              {enrichingInfo ? (
                <>
                  <svg className="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeOpacity="0.3" />
                    <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                  </svg>
                  Recherche en cours…
                </>
              ) : (
                <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 3v2M12 19v2M5 12H3M21 12h-2M6.3 6.3 4.9 4.9M19.1 19.1l-1.4-1.4M17.7 6.3l1.4-1.4M4.9 19.1l1.4-1.4" />
                    <circle cx="12" cy="12" r="3.5" />
                  </svg>
                  Récupérer les infos depuis le web
                </>
              )}
            </button>
            {enrichInfoMsg && <p className="text-[10.5px] font-medium text-muted">{enrichInfoMsg}</p>}

            {/* Genres du livre : ajoutés par « Récupérer les infos », modifiables à la main */}
            <div className="flex flex-col gap-2 rounded-xl border border-line bg-paper p-3">
              <p className="text-[10.5px] font-medium text-muted">Genres</p>
              <div className="flex flex-wrap gap-1.5">
                {GENRES.map((g) => {
                  const picked = infoDraft.genre.split(", ").filter(Boolean);
                  const active = picked.includes(g);
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => {
                        const next = active ? picked.filter((x) => x !== g) : [...picked, g];
                        const order = new Map(GENRES.map((x, i) => [x, i]));
                        next.sort((a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99));
                        setInfoDraft((d) => ({ ...d, genre: next.join(", ") }));
                      }}
                      className={`rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition-colors ${
                        active ? "border-violet bg-violet text-cream" : "border-line bg-input text-ink hover:border-violet/40"
                      }`}
                    >
                      {g}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-2">
              <input
                value={infoDraft.year}
                onChange={(e) => setInfoDraft({ ...infoDraft, year: e.target.value })}
                placeholder="Année (ex. 2021)"
                type="number"
                className="w-full rounded-xl border border-line bg-input px-3 py-2 text-sm text-ink outline-none focus:border-violet"
              />
              <input
                value={infoDraft.pages}
                onChange={(e) => setInfoDraft({ ...infoDraft, pages: e.target.value })}
                placeholder="Pages (votre éd.)"
                type="number"
                min={1}
                className="w-full rounded-xl border border-line bg-input px-3 py-2 text-sm text-ink outline-none focus:border-violet"
              />
            </div>
            <input
              value={infoDraft.isbn}
              onChange={(e) => setInfoDraft({ ...infoDraft, isbn: e.target.value })}
              placeholder="ISBN (ex. 9782253006329)"
              inputMode="numeric"
              className="w-full rounded-xl border border-line bg-input px-3 py-2 text-sm text-ink outline-none focus:border-violet"
            />
            <textarea
              value={infoDraft.summary}
              onChange={(e) => setInfoDraft({ ...infoDraft, summary: e.target.value })}
              placeholder="Résumé…"
              rows={4}
              className="w-full rounded-xl border border-line bg-input px-3 py-2 text-sm text-ink outline-none focus:border-violet"
            />
            {isAdmin && !isOwner && (
              <p className="rounded-xl bg-violet-soft px-3 py-2 text-[10.5px] font-medium text-violet-deep">
                ⚡ Mode admin — les modifications s&apos;appliquent à toutes les copies
              </p>
            )}
          </div>
        </Modal>
      )}

      {showCoverPickerEdit && (
        <CoverPickerModal
          title={infoDraft.title || book.title}
          author={infoDraft.author || book.author}
          currentCover={infoDraft.coverUrl || null}
          onPick={(url) => {
            setInfoDraft((d) => ({ ...d, coverUrl: url }));
            setShowCoverPickerEdit(false);
          }}
          onClose={() => setShowCoverPickerEdit(false)}
        />
      )}

      {/* Modale review d'un membre */}
      {selectedMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 pt-4 pb-24 [touch-action:none]"
          onClick={() => setSelectedMember(null)}
        >
          <div
            className="animate-slideUp w-full max-w-sm rounded-2xl bg-card p-5 flex flex-col gap-4 max-h-[85dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* En-tête membre */}
            <div className="flex items-center gap-3">
              <Link href={`/membre/${selectedMember.userId}`} onClick={() => setSelectedMember(null)}>
                <AvatarImg url={selectedMember.avatarUrl} name={selectedMember.displayName} className="h-11 w-11 text-xs font-semibold" />
              </Link>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">{selectedMember.displayName}</p>
                <p className="text-[11px] text-muted">
                  {selectedMember.status === "completed" ? "A terminé ce livre" : "En cours de lecture"}
                </p>
              </div>
              {(selectedMember.rating ?? 0) > 0 && (
                <div className="shrink-0 text-right">
                  <p className="text-base text-gold">{"★".repeat(Math.round(selectedMember.rating!))}</p>
                  <p className="text-xs font-semibold text-ink">{selectedMember.rating!.toFixed(1).replace(".", ",")} /5</p>
                </div>
              )}
            </div>

            {/* Review globale — bloc ambre */}
            <div className="rounded-xl border border-amber-soft bg-amber-soft p-3.5">
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-label">Review globale</p>
              {selectedMember.review ? (
                <>
                  {selectedMember.review.startsWith("<") ? (
                    <div
                      className="prose-review font-serif text-[13.5px] italic leading-relaxed text-ink-2"
                      dangerouslySetInnerHTML={{ __html: selectedMember.review }}
                    />
                  ) : (
                    <p className="font-serif text-[13.5px] italic leading-relaxed text-ink-2" style={{ whiteSpace: "pre-line" }}>
                      « {selectedMember.review} »
                    </p>
                  )}
                  {selectedMember.userId !== userId && (
                    <button
                      onClick={toggleReviewLike}
                      disabled={likeLoading}
                      className={`mt-3 flex items-center gap-2 rounded-xl border px-3 py-2 text-[12px] font-semibold transition-colors ${
                        reviewLiked
                          ? "border-danger/30 bg-danger-soft text-danger"
                          : "border-line bg-paper text-muted hover:border-danger/30 hover:text-danger"
                      }`}
                    >
                      <span className="text-sm">{reviewLiked ? "♥" : "♡"}</span>
                      {reviewLikeCount > 0 ? `${reviewLikeCount} j'aime` : "J'aime"}
                    </button>
                  )}
                </>
              ) : (
                <p className="text-[13px] italic text-ink-2">Pas encore de review pour ce livre.</p>
              )}
            </div>

            {/* Notes de session — bloc violet */}
            {selectedMemberSessionNotes.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                  Notes de session ({selectedMemberSessionNotes.length})
                </p>
                {selectedMemberSessionNotes.map((note, i) => (
                  <div key={i} className="rounded-xl bg-violet-soft p-3">
                    <p className="mb-1 text-[10px] font-medium text-muted">{formatDate(note.date)}</p>
                    {note.session_notes?.startsWith("<") ? (
                      <div className="prose-review font-serif text-[13px] leading-relaxed text-ink-2" dangerouslySetInnerHTML={{ __html: note.session_notes }} />
                    ) : (
                      <p className="font-serif text-[13px] leading-relaxed text-ink-2" style={{ whiteSpace: "pre-line" }}>
                        {note.session_notes}
                      </p>
                    )}
                    {note.session_photo_url && (
                      <button
                        type="button"
                        onClick={() => setLightboxUrl(note.session_photo_url!)}
                        className="group relative mt-2 block w-full overflow-hidden rounded-lg border border-line bg-card"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={note.session_photo_url} alt="" className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <Button variant="ghost" onClick={() => setSelectedMember(null)} className="w-full py-2.5">
              Fermer
            </Button>
          </div>
        </div>
      )}

      {/* Sélecteur de genre post-complétion */}
      {showGenrePicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 pt-4 pb-24 [touch-action:none]">
          <div className="animate-slideUp w-full max-w-sm rounded-2xl bg-card p-5 flex flex-col gap-4">
            <div className="text-center">
              <p className="text-3xl">📚</p>
              <h3 className="mt-2 font-serif text-lg font-bold text-ink">Quel genre ?</h3>
              <p className="mt-0.5 text-xs text-muted">Aide à mieux organiser ta bibliothèque</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {GENRES.map((g) => (
                <button
                  key={g}
                  onClick={() => saveGenre(g)}
                  disabled={savingGenre}
                  className="rounded-full border border-line bg-input px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-violet hover:bg-violet-soft disabled:opacity-50"
                >
                  {g}
                </button>
              ))}
            </div>
            <Button variant="ghost" onClick={() => setShowGenrePicker(false)} className="w-full py-2.5">
              Passer
            </Button>
          </div>
        </div>
      )}

      <Lightbox src={lightboxUrl} onClose={() => setLightboxUrl(null)} />
      {shareCard && <ShareBookModal card={shareCard} onClose={() => setShareCard(null)} />}
    </div>
  );
}

function Stat({ label, value, accent = "text-ink" }: { label: string; value: string; accent?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className={`font-serif text-[17px] font-semibold ${accent}`}>{value}</span>
      <span className="text-[10.5px] font-medium uppercase tracking-wide text-muted">{label}</span>
    </div>
  );
}
