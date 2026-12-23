"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth-context";
import type { Book, ReadingLog } from "../../lib/types";
import { pct, todayISO, shiftISO } from "../../lib/books";
import { Cover, ProgressBar, Button, AvatarImg } from "../../components/ui";
import AddBookModal from "../../components/AddBookModal";
import LogReadingModal from "../../components/LogReadingModal";
import PodiumModal from "../../components/PodiumModal";
import InstallBanner from "../../components/InstallBanner";
import { championScope } from "../../lib/championScope";
import ShareInviteCard from "../../components/ShareInviteCard";
import FeedbackCard from "../../components/FeedbackCard";
import { ChampionFrost } from "../../components/ChampionWinterVariants";
import ChallengeModal, { type ChallengeSummary } from "../../components/ChallengeModal";
import Lightbox from "../../components/Lightbox";
import FriendsQuotes from "../../components/FriendsQuotes";
import { isHtmlNote, noteToHtml } from "../../lib/noteHtml";
import WrappedStory, { IconGlyph } from "../../components/WrappedStory";
import { getMonthlyWrapped, type WrappedStats } from "../../lib/wrapped";
import { notifyUser } from "../../lib/push.client";
import { maskPrivateSessions } from "../../lib/privacy";
import HomeBadges from "../../components/HomeBadges";

const today = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
}).format(new Date());

// Cache session (survit à une navigation SPA aller-retour, pas au-delà) pour
// éviter que le teaser Wrapped / les challenges actifs disparaissent le temps
// d'un rechargement réseau lent sur mobile — on affiche la dernière valeur
// connue pendant que la vraie requête tourne en arrière-plan.
function readSessionCache<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function writeSessionCache<T>(key: string, value: T) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* stockage indisponible (navigation privée, quota) — tant pis */
  }
}
function clearSessionCache(key: string) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(key);
  } catch { /* ignore */ }
}

// Phrases d'accroche Swena : une par jour, et celle du soir après 21 h
const TAGLINES = [
  "Chaque page ouvre un monde.",
  "Cultive ton imaginaire.",
  "L'évasion au quotidien.",
  "Le plaisir de tourner la page.",
  "Des histoires plein la tête.",
];
function tagline() {
  const now = new Date();
  if (now.getHours() >= 21 || now.getHours() < 5) return "Encore une page avant de dormir.";
  const day = Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000);
  return TAGLINES[day % TAGLINES.length];
}

function greeting() {
  const h = new Date().getHours();
  if (h < 6) return "Bonne nuit";
  if (h < 12) return "Bonjour";
  if (h < 18) return "Bon après-midi";
  return "Bonsoir";
}

interface Profile {
  id: string;
  display_name: string;
  avatar_url?: string | null;
}

interface ActivityLog extends ReadingLog {
  memberName: string;
  memberAvatar?: string | null;
  bookTitle: string;
  bookCover: string | null;
  bookAuthor: string;
  bookId: number;
  isMe?: boolean;
  isCompletion?: boolean;
  bookRating?: number | null;
  bookReview?: string | null;
  eventType?: "start"; // undefined = session normale
  allNotes?: string[];  // toutes les notes de session du jour pour ce livre
  allPhotos?: string[]; // toutes les photos du jour pour ce livre
  bookPages?: number;
}

interface Champion {
  userId: string;
  name: string;
  pages: number;
}

export default function AccueilPage() {
  const { user } = useAuth();
  const userId = user?.id;
  const displayName =
    user?.user_metadata?.display_name || user?.email?.split("@")[0] || "";

  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAllReading, setShowAllReading] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Club activity
  const [activity, setActivity] = useState<ActivityLog[]>([]);
  const [activityLoading, setActivityLoading] = useState(true);
  const [todayChampion, setTodayChampion] = useState<Champion | null>(null);
  const [yesterdayChampion, setYesterdayChampion] = useState<Champion | null>(null);
  const [showPodium, setShowPodium] = useState(false);
  const [selectedChallenge, setSelectedChallenge] = useState<ChallengeSummary | null>(null);
  const [likeMap, setLikeMap] = useState<Map<string, { count: number; liked: boolean }>>(new Map());

  // Wrapped du mois précédent — teaser cliquable sur l'accueil
  const [wrapped, setWrapped] = useState<WrappedStats | null>(null);
  const [showWrapped, setShowWrapped] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  // Members
  const [members, setMembers] = useState<Profile[]>([]);
  const [hasFollows, setHasFollows] = useState(false);

  // Challenges actifs
  const [activeChallenges, setActiveChallenges] = useState<
    { id: string; title: string; metric: string; target_value: number | null; reward_points: number; start_date: string; end_date: string; myScore: number }[]
  >([]);

  // Mini-modal note / review
  const [noteModal, setNoteModal] = useState<{
    type: "review" | "session";
    text: string;
    member: string;
    date?: string;
    photoUrl?: string | null;
    bookId: number;
    reviewerUserId: string;
    bookTitle: string;
    logId: number;
  } | null>(null);
  const [noteLiked, setNoteLiked] = useState(false);
  const [noteLikeCount, setNoteLikeCount] = useState(0);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [noteLikeLoading, setNoteLikeLoading] = useState(false);
  // Commentaires de la session ouverte dans la modale
  const [comments, setComments] = useState<
    { id: number; user_id: string; content: string; created_at: string; name: string; avatar: string | null }[]
  >([]);
  const [commentText, setCommentText] = useState("");
  const [commentSending, setCommentSending] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    const { data: booksData } = await supabase
      .from("books")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    setBooks((booksData as Book[]) || []);
    setLoading(false);
  }, [userId]);

  const clubLoadedOnce = useRef(false);
  const loadClub = useCallback(async () => {
    if (!userId) return;
    // Écran d'attente seulement la toute première fois : ensuite l'activité reste affichée pendant la mise à jour
    if (!clubLoadedOnce.current) setActivityLoading(true);

    const todayStr = todayISO();
    const yesterdayStr = shiftISO(-1);
    const threeDaysAgoDate = shiftISO(-3); // YYYY-MM-DD — date effective de lecture

    // Étape 1 : profils, champion du jour (non filtré), champion d'hier, et liste des suivis
    const [{ data: profilesData }, { data: todayAllLogs }, { data: followData }, { data: yesterdayAllLogs }, inScope] = await Promise.all([
      supabase.from("user_profiles").select("id, display_name, avatar_url"),
      supabase.from("reading_logs").select("user_id, pages_read").eq("date", todayStr).eq("estimated", false),
      supabase.from("user_follows").select("following_id").eq("follower_id", userId),
      supabase.from("reading_logs").select("user_id, pages_read").eq("date", yesterdayStr).eq("estimated", false),
      championScope(userId),
    ]);

    const followingIds = ((followData || []) as { following_id: string }[]).map((f) => f.following_id);
    setHasFollows(followingIds.length > 0);
    const allowedIds = [userId, ...followingIds];

    // Étape 2 : logs et livres filtrés par les utilisateurs suivis (+ soi-même)
    const [{ data: logsData }, { data: recentBooksData }] = await Promise.all([
      supabase
        .from("reading_logs")
        .select("*")
        .in("user_id", allowedIds)
        .eq("estimated", false)
        .gte("date", threeDaysAgoDate)
        .order("date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("books")
        .select("id, title, cover_url, author, user_id, created_at")
        .in("user_id", allowedIds)
        .eq("status", "reading")
        .gte("created_at", threeDaysAgoDate)
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    const logs = maskPrivateSessions((logsData as ReadingLog[]) || [], userId);
    const profiles = (profilesData as Profile[]) || [];

    setMembers(profiles.filter((p) => p.id !== userId));

    // Calcul du champion du jour (toutes sessions confondues)
    const pagesByUser = new Map<string, number>();
    ((todayAllLogs as { user_id: string; pages_read: number }[]) || []).filter((l) => inScope(l.user_id)).forEach((l) => {
      pagesByUser.set(l.user_id, (pagesByUser.get(l.user_id) || 0) + l.pages_read);
    });
    const sorted = [...pagesByUser.entries()].sort((a, b) => b[1] - a[1]);
    const profileMap2 = new Map(profiles.map((p) => [p.id, p.display_name]));
    if (sorted.length > 0 && sorted[0][1] > 0) {
      const [champId, champPages] = sorted[0];
      setTodayChampion({
        userId: champId,
        name: profileMap2.get(champId) ?? (champId === userId ? displayName : "Membre"),
        pages: champPages,
      });
    } else {
      setTodayChampion(null);
    }

    // Champion d'hier
    const pagesByUserYesterday = new Map<string, number>();
    ((yesterdayAllLogs as { user_id: string; pages_read: number }[]) || []).filter((l) => inScope(l.user_id)).forEach((l) => {
      pagesByUserYesterday.set(l.user_id, (pagesByUserYesterday.get(l.user_id) || 0) + l.pages_read);
    });
    const sortedYesterday = [...pagesByUserYesterday.entries()].sort((a, b) => b[1] - a[1]);
    if (sortedYesterday.length > 0 && sortedYesterday[0][1] > 0) {
      const [yId, yPages] = sortedYesterday[0];
      setYesterdayChampion({
        userId: yId,
        name: profileMap2.get(yId) ?? (yId === userId ? displayName : "Membre"),
        pages: yPages,
      });
    } else {
      setYesterdayChampion(null);
    }

    const profileNameMap = new Map(profiles.map((p) => [p.id, p.display_name]));
    const profileAvatarMap = new Map(profiles.map((p) => [p.id, p.avatar_url ?? null]));

    // ── Sessions de lecture ──────────────────────────────────────────────────
    let enriched: ActivityLog[] = [];

    if (logs.length > 0) {
      // ── Groupement par user+livre+jour : cumul pages, toutes notes/photos réunies ──
      const logGroupMap = new Map<string, ReadingLog & { allNotes: string[]; allPhotos: string[] }>();
      [...logs]
        .sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? "")) // chrono asc pour collecter dans l'ordre
        .forEach((l) => {
          const key = `${l.user_id}_${l.book_id}_${l.date}`;
          if (!logGroupMap.has(key)) {
            logGroupMap.set(key, {
              ...l,
              allNotes: l.session_notes ? [l.session_notes] : [],
              allPhotos: l.session_photo_url ? [l.session_photo_url] : [],
            });
          } else {
            const e = logGroupMap.get(key)!;
            e.pages_read += l.pages_read || 0;
            e.end_page = Math.max(e.end_page, l.end_page);
            e.created_at = l.created_at; // garde le plus récent
            if (l.session_notes) e.allNotes.push(l.session_notes);
            if (l.session_photo_url) e.allPhotos.push(l.session_photo_url);
          }
        });
      const aggregatedLogs = Array.from(logGroupMap.values()).sort((a, b) => {
        const d = (b.date ?? "").localeCompare(a.date ?? "");
        if (d !== 0) return d;
        return (b.created_at ?? "").localeCompare(a.created_at ?? "");
      });

      const bookIds = [...new Set(aggregatedLogs.map((l) => l.book_id))];
      const { data: bookData } = await supabase
        .from("books")
        .select("id, title, cover_url, author, status, rating, notes, pages")
        .in("id", bookIds);

      type BookPreview = Pick<Book, "id" | "title" | "cover_url" | "author"> & {
        status: string;
        rating: number | null;
        notes: string | null;
        pages: number | null;
      };

      const bookMap = new Map(
        ((bookData as BookPreview[]) || []).map((b) => [b.id, b])
      );

      const latestLogKey = new Map<string, string>();
      aggregatedLogs.forEach((l) => {
        const key = `${l.user_id}_${l.book_id}`;
        const ts = l.created_at ?? l.date;
        if (!latestLogKey.has(key) || ts > latestLogKey.get(key)!) {
          latestLogKey.set(key, ts);
        }
      });

      enriched = aggregatedLogs
        .map((log) => {
          const bk = bookMap.get(log.book_id);
          if (!bk) return null;
          const key = `${log.user_id}_${log.book_id}`;
          const isLatest = (log.created_at ?? log.date) === latestLogKey.get(key);
          const isCompletion = bk.status === "completed" && isLatest;
          const isMe = log.user_id === userId;
          return {
            ...log,
            memberName: isMe
              ? displayName || profileNameMap.get(log.user_id ?? "") || "Moi"
              : (profileNameMap.get(log.user_id ?? "") ?? "Membre"),
            memberAvatar: profileAvatarMap.get(log.user_id ?? "") ?? null,
            bookTitle: bk.title,
            bookCover: bk.cover_url ?? null,
            bookAuthor: bk.author,
            bookId: bk.id,
            isMe,
            isCompletion,
            bookRating: isCompletion ? (bk.rating ?? null) : null,
            bookReview: isCompletion ? (bk.notes ?? null) : null,
            allNotes: (log as any).allNotes ?? [],
            allPhotos: (log as any).allPhotos ?? [],
            bookPages: bk.pages ?? 0,
          };
        })
        .filter(Boolean) as ActivityLog[];
    }

    // ── Débuts de lecture (livres commencés sans log encore) ────────────────
    type RecentBook = { id: number; title: string; cover_url: string | null; author: string; user_id: string; created_at: string };
    const loggedPairs = new Set(logs.map((l) => `${l.user_id}_${l.book_id}`));

    const startEvents: ActivityLog[] = ((recentBooksData as RecentBook[]) || [])
      .filter((b) => !loggedPairs.has(`${b.user_id}_${b.id}`))
      .map((b) => {
        const isMe = b.user_id === userId;
        return {
          id: -(b.id * 100 + 1),
          user_id: b.user_id,
          book_id: b.id,
          pages_read: 0,
          end_page: 0,
          date: b.created_at.split("T")[0],
          created_at: b.created_at,
          memberName: isMe
            ? displayName || profileNameMap.get(b.user_id) || "Moi"
            : (profileNameMap.get(b.user_id) ?? "Membre"),
          memberAvatar: profileAvatarMap.get(b.user_id) ?? null,
          bookTitle: b.title,
          bookCover: b.cover_url ?? null,
          bookAuthor: b.author,
          bookId: b.id,
          isMe,
          eventType: "start" as const,
        };
      });

    // Fusion : date effective DESC, puis created_at DESC pour égalités
    const allEvents = [...enriched, ...startEvents]
      .sort((a, b) => {
        const d = (b.date ?? "").localeCompare(a.date ?? "");
        if (d !== 0) return d;
        return (b.created_at ?? "").localeCompare(a.created_at ?? "");
      })
      .slice(0, 20);

    setActivity(allEvents);
    clubLoadedOnce.current = true;
    setActivityLoading(false);

    // Fetch likes for real logs (start events have negative ids)
    const realLogIds = allEvents
      .filter((e) => typeof e.id === "number" ? e.id > 0 : true)
      .map((e) => String(e.id));
    if (realLogIds.length > 0) {
      const { data: likesData } = await supabase
        .from("session_likes")
        .select("log_id, liker_id")
        .in("log_id", realLogIds);
      const map = new Map<string, { count: number; liked: boolean }>();
      for (const row of (likesData ?? []) as { log_id: string; liker_id: string }[]) {
        const cur = map.get(row.log_id) ?? { count: 0, liked: false };
        map.set(row.log_id, { count: cur.count + 1, liked: cur.liked || row.liker_id === userId });
      }
      setLikeMap(map);
    }
  }, [userId]);

  useEffect(() => {
    load();
    loadClub();
  }, [load, loadClub]);

  // Teaser du Wrapped du mois précédent, sur l'accueil.
  // Les données du mois précédent sont figées (le mois est terminé) : si un
  // cache existe déjà et que la requête revient vide, c'est plus probablement
  // un raté réseau qu'une vraie disparition des données — on garde le cache
  // affiché plutôt que de vider la carte.
  useEffect(() => {
    if (!userId) return;
    const cacheKey = `swena_wrapped_teaser_${userId}`;
    const cached = readSessionCache<WrappedStats>(cacheKey);
    if (cached) setWrapped(cached);
    (async () => {
      const { data: profile } = await supabase.from("user_profiles").select("avatar_url").eq("id", userId).single();
      setAvatarUrl((profile as { avatar_url?: string | null } | null)?.avatar_url ?? null);

      const now = new Date();
      const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const stats = await getMonthlyWrapped(userId, prevMonthDate.getFullYear(), prevMonthDate.getMonth() + 1);
      if (stats) {
        setWrapped(stats);
        writeSessionCache(cacheKey, stats);
      } else if (!cached) {
        setWrapped(null);
      }
    })();
  }, [userId]);

  const handleLike = useCallback(async (log: ActivityLog) => {
    if (!userId || log.user_id === userId) return;
    const logId = String(log.id);
    const cur = likeMap.get(logId) ?? { count: 0, liked: false };
    const wasLiked = cur.liked;
    // Optimistic update
    setLikeMap((prev) => new Map(prev).set(logId, {
      count: wasLiked ? Math.max(0, cur.count - 1) : cur.count + 1,
      liked: !wasLiked,
    }));
    if (wasLiked) {
      const { error } = await supabase.from("session_likes").delete().eq("log_id", logId).eq("liker_id", userId);
      if (error) setLikeMap((prev) => new Map(prev).set(logId, cur)); // rollback
    } else {
      const { error } = await supabase.from("session_likes").insert({ log_id: logId, liker_id: userId });
      if (error) {
        setLikeMap((prev) => new Map(prev).set(logId, cur)); // rollback
      } else if (log.user_id) {
        // Notification au propriétaire de la session
        await supabase.from("notifications").insert({
          user_id: log.user_id,
          from_user_id: userId,
          type: "session_like",
          book_id: log.bookId,
          book_title: log.bookTitle,
        });
        notifyUser(log.user_id, "Swena", `${displayName} a aimé ton activité sur «${log.bookTitle || "ton livre"}»`, log.bookId ? `/livre/${log.bookId}` : undefined, "likes");
      }
    }
  }, [userId, likeMap]);

  // Challenges actifs. On distingue une réponse vide (aucun challenge en
  // cours → on vide réellement) d'une erreur réseau transitoire (on garde le
  // cache / l'état affiché plutôt que de laisser un grand vide).
  useEffect(() => {
    if (!userId) return;
    const cacheKey = `swena_active_challenges_${userId}`;
    const cached = readSessionCache<typeof activeChallenges>(cacheKey);
    if (cached) setActiveChallenges(cached);
    const today = todayISO();
    (async () => {
      const { data: parts, error: partsErr } = await supabase
        .from("challenge_participants")
        .select("challenge_id")
        .eq("user_id", userId)
        .eq("status", "accepted");
      if (partsErr) return;
      if (!parts?.length) { setActiveChallenges([]); clearSessionCache(cacheKey); return; }
      const ids = (parts as { challenge_id: string }[]).map((p) => p.challenge_id);
      const { data: chs, error: chsErr } = await supabase
        .from("challenges")
        .select("id, title, metric, target_value, reward_points, start_date, end_date")
        .in("id", ids)
        .lte("start_date", today)
        .gte("end_date", today);
      if (chsErr) return;
      if (!chs?.length) { setActiveChallenges([]); clearSessionCache(cacheKey); return; }
      const enriched = await Promise.all(
        (chs as { id: string; title: string; metric: string; target_value: number; reward_points: number; start_date: string; end_date: string }[]).map(async (c) => {
          let myScore = 0;
          if (c.metric === "pages") {
            const { data } = await supabase
              .from("reading_logs")
              .select("pages_read")
              .eq("user_id", userId)
              .gte("date", c.start_date)
              .lte("date", c.end_date);
            myScore = ((data ?? []) as { pages_read: number }[]).reduce((s, l) => s + (l.pages_read ?? 0), 0);
          } else if (c.metric === "books") {
            const { count } = await supabase
              .from("books")
              .select("id", { count: "exact", head: true })
              .eq("user_id", userId)
              .eq("status", "completed")
              .gte("date_read", c.start_date)
              .lte("date_read", c.end_date);
            myScore = count ?? 0;
          } else {
            const { count } = await supabase
              .from("reading_logs")
              .select("id", { count: "exact", head: true })
              .eq("user_id", userId)
              .gte("date", c.start_date)
              .lte("date", c.end_date);
            myScore = count ?? 0;
          }
          return { ...c, myScore };
        })
      );
      setActiveChallenges(enriched);
      writeSessionCache(cacheKey, enriched);
    })();
  }, [userId]);

  // Écoute les mises à jour déclenchées depuis AppShell (ex. session enregistrée
  // via le bouton « + »). On recharge aussi le feed d'activité, pas seulement les livres.
  useEffect(() => {
    const onUpdate = () => { load(); loadClub(); };
    window.addEventListener("books-updated", onUpdate);
    return () => window.removeEventListener("books-updated", onUpdate);
  }, [load, loadClub]);

  // IntersectionObserver — révélation des éléments .reveal au scroll
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("visible");
          io.unobserve(e.target);
        }
      }),
      { threshold: 0.08, rootMargin: "0px 0px -20px 0px" }
    );
    const seen = new WeakSet<Element>();
    const scan = () => document.querySelectorAll<HTMLElement>(".reveal:not(.visible)").forEach((el) => {
      if (!seen.has(el)) { seen.add(el); io.observe(el); }
    });
    scan();
    // Les blocs qui arrivent après coup (teaser Wrapped, challenges…) sont aussi observés :
    // sans ça ils restaient invisibles et laissaient un grand vide dans la page.
    const mo = new MutationObserver(scan);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { mo.disconnect(); io.disconnect(); };
  }, []);

  const showToast = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 3500);
  };

  // Like + commentaires — chargés à l'ouverture de la modale.
  // Type "session" → like sur la session (session_likes) et commentaires (session_comments).
  // Type "review"  → like sur la review du livre (review_likes), pas de commentaires.
  useEffect(() => {
    if (!noteModal || !userId) {
      setNoteLiked(false); setNoteLikeCount(0); setComments([]); setCommentText("");
      return;
    }
    const fetchAll = async () => {
      if (noteModal.type === "session") {
        const logIdStr = String(noteModal.logId);
        const [{ count }, { data: mine }] = await Promise.all([
          supabase.from("session_likes").select("*", { count: "exact", head: true })
            .eq("log_id", logIdStr),
          supabase.from("session_likes").select("id")
            .eq("log_id", logIdStr).eq("liker_id", userId).maybeSingle(),
        ]);
        setNoteLikeCount(count ?? 0);
        setNoteLiked(!!mine);

        // Commentaires de la session, enrichis du nom + avatar
        const { data: rows } = await supabase
          .from("session_comments")
          .select("id, user_id, content, created_at")
          .eq("log_id", noteModal.logId)
          .order("created_at", { ascending: true });
        const list = (rows as { id: number; user_id: string; content: string; created_at: string }[]) || [];
        const ids = [...new Set(list.map((c) => c.user_id))];
        const profMap = new Map<string, { name: string; avatar: string | null }>();
        if (ids.length > 0) {
          const { data: profs } = await supabase
            .from("user_profiles").select("id, display_name, avatar_url").in("id", ids);
          ((profs as { id: string; display_name: string; avatar_url: string | null }[]) || [])
            .forEach((p) => profMap.set(p.id, { name: p.display_name || "Membre", avatar: p.avatar_url }));
        }
        setComments(list.map((c) => ({
          ...c,
          name: profMap.get(c.user_id)?.name ?? "Membre",
          avatar: profMap.get(c.user_id)?.avatar ?? null,
        })));
      } else {
        const [{ count }, { data: mine }] = await Promise.all([
          supabase.from("review_likes").select("*", { count: "exact", head: true })
            .eq("book_id", noteModal.bookId).eq("reviewer_user_id", noteModal.reviewerUserId),
          supabase.from("review_likes").select("id")
            .eq("book_id", noteModal.bookId).eq("reviewer_user_id", noteModal.reviewerUserId)
            .eq("liker_user_id", userId).maybeSingle(),
        ]);
        setNoteLikeCount(count ?? 0);
        setNoteLiked(!!mine);
        setComments([]);
      }
      setCommentText("");
    };
    fetchAll();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noteModal?.logId, noteModal?.type, noteModal?.bookId, noteModal?.reviewerUserId, userId]);

  const toggleNoteLike = async () => {
    if (!noteModal || !userId || noteModal.reviewerUserId === userId || noteLikeLoading) return;
    setNoteLikeLoading(true);
    if (noteModal.type === "session") {
      const logIdStr = String(noteModal.logId);
      if (noteLiked) {
        await supabase.from("session_likes").delete()
          .eq("log_id", logIdStr).eq("liker_id", userId);
        setNoteLiked(false);
        setNoteLikeCount((n) => Math.max(0, n - 1));
      } else {
        await supabase.from("session_likes").insert({ log_id: logIdStr, liker_id: userId });
        setNoteLiked(true);
        setNoteLikeCount((n) => n + 1);
        await supabase.from("notifications").insert({
          user_id: noteModal.reviewerUserId,
          type: "session_like",
          from_user_id: userId,
          book_id: noteModal.bookId,
          book_title: noteModal.bookTitle,
        });
        notifyUser(
          noteModal.reviewerUserId,
          "Swena",
          `${displayName} a aimé ton activité sur «${noteModal.bookTitle || "ton livre"}»`,
          noteModal.bookId ? `/livre/${noteModal.bookId}` : undefined,
          "likes",
        );
      }
    } else {
      if (noteLiked) {
        await supabase.from("review_likes").delete()
          .eq("book_id", noteModal.bookId).eq("reviewer_user_id", noteModal.reviewerUserId)
          .eq("liker_user_id", userId);
        setNoteLiked(false);
        setNoteLikeCount((n) => Math.max(0, n - 1));
      } else {
        await supabase.from("review_likes").upsert(
          { book_id: noteModal.bookId, reviewer_user_id: noteModal.reviewerUserId, liker_user_id: userId },
          { onConflict: "book_id,reviewer_user_id,liker_user_id" }
        );
        setNoteLiked(true);
        setNoteLikeCount((n) => n + 1);
        await supabase.from("notifications").insert({
          user_id: noteModal.reviewerUserId,
          type: "review_like",
          from_user_id: userId,
          book_id: noteModal.bookId,
          book_title: noteModal.bookTitle,
        });
        notifyUser(
          noteModal.reviewerUserId,
          "Swena",
          `${displayName} a aimé ta critique sur «${noteModal.bookTitle || "ton livre"}»`,
          noteModal.bookId ? `/livre/${noteModal.bookId}` : undefined,
          "likes",
        );
      }
    }
    setNoteLikeLoading(false);
  };

  const sendComment = async () => {
    if (!noteModal || !userId || commentSending) return;
    const content = commentText.trim();
    if (!content) return;
    setCommentSending(true);
    const { data, error } = await supabase
      .from("session_comments")
      .insert({ log_id: noteModal.logId, user_id: userId, content })
      .select("id, user_id, content, created_at")
      .single();
    if (!error && data) {
      const row = data as { id: number; user_id: string; content: string; created_at: string };
      setComments((prev) => [
        ...prev,
        { ...row, name: displayName || "Moi", avatar: user?.user_metadata?.avatar_url ?? null },
      ]);
      setCommentText("");
      // Notifie le propriétaire de la session (sauf si c'est soi-même)
      if (noteModal.reviewerUserId !== userId) {
        await supabase.from("notifications").insert({
          user_id: noteModal.reviewerUserId,
          type: "session_comment",
          from_user_id: userId,
          book_id: noteModal.bookId,
          book_title: noteModal.bookTitle,
        });
        notifyUser(
          noteModal.reviewerUserId,
          "Swena",
          `${displayName} a commenté ta note de lecture sur «${noteModal.bookTitle || "ton livre"}»`,
          noteModal.bookId ? `/livre/${noteModal.bookId}` : undefined,
          "comments",
        );
      }
    }
    setCommentSending(false);
  };

  const deleteComment = async (id: number) => {
    await supabase.from("session_comments").delete().eq("id", id);
    setComments((prev) => prev.filter((c) => c.id !== id));
  };

  const reading = books.filter((b) => b.status === "reading");
  const displayedReading = showAllReading ? reading : reading.slice(0, 3);
  const hasMore = reading.length > 3;

  // ── Pull-to-refresh ─────────────────────────────────────────────────────────
  const touchStartY = useRef(0);
  const [pullProgress, setPullProgress] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const PULL_THRESHOLD = 72;

  const onTouchStart = (e: React.TouchEvent) => {
    if (window.scrollY === 0) touchStartY.current = e.touches[0].clientY;
    else touchStartY.current = 0;
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (!touchStartY.current) return;
    const delta = e.touches[0].clientY - touchStartY.current;
    if (delta > 0) setPullProgress(Math.min(delta / PULL_THRESHOLD, 1.3));
    else { touchStartY.current = 0; setPullProgress(0); }
  };

  const onTouchEnd = async () => {
    if (pullProgress >= 1 && !isRefreshing) {
      setIsRefreshing(true);
      setPullProgress(0);
      touchStartY.current = 0;
      await Promise.all([load(), loadClub()]);
      setIsRefreshing(false);
    } else {
      setPullProgress(0);
      touchStartY.current = 0;
    }
  };

  return (
    <div
      className="flex flex-col gap-7 pt-4"
    >
      <InstallBanner />

      {/* Pull-to-refresh indicator */}
      <div
        className="flex items-center justify-center -mt-4 overflow-hidden"
        style={{
          height: isRefreshing ? 36 : pullProgress > 0 ? Math.min(pullProgress, 1) * 36 : 0,
          transition: pullProgress === 0 ? "height 0.25s ease" : "none",
          marginBottom: isRefreshing || pullProgress > 0 ? -16 : -36,
        }}
      >
        <div
          className="flex items-center gap-2 text-muted text-[11px]"
          style={{ opacity: isRefreshing ? 1 : Math.min(pullProgress, 1) }}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            style={{ transform: isRefreshing ? "none" : `rotate(${pullProgress * 360}deg)` }}
          >
            <path d="M23 4v6h-6M1 20v-6h6" />
            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
          </svg>
          <span>{isRefreshing ? "Actualisation…" : pullProgress >= 1 ? "Relâcher" : "Actualiser"}</span>
        </div>
      </div>
      {/* Header */}
      <header className="reveal flex items-start justify-between" style={{ "--delay": "0s" } as React.CSSProperties}>
        <div className="flex flex-col gap-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{today}</p>
          <h1 className="font-serif text-[2rem] font-black leading-tight text-ink">
            {greeting()}{displayName ? `, ${displayName}` : ""}
          </h1>
          <p className="text-[15px] font-medium italic text-ink-2">{tagline()}</p>
        </div>
        {/* CTA desktop uniquement (mobile = bouton + dans la nav) */}
        <div className="hidden gap-2 md:flex">
          <Button variant="ghost" data-tour="page-log" onClick={() => setShowLog(true)} className="text-sm">
            ✏️ Noter ma lecture
          </Button>
          <Button variant="ghost" data-tour="page-add" onClick={() => setShowAdd(true)} className="text-sm">
            ＋ Livre
          </Button>
        </div>
      </header>

      {toast && (
        <div className="rounded-xl border border-success-soft bg-success-soft px-4 py-3 text-xs font-semibold text-success">
          {toast}
        </div>
      )}

      {/* En cours */}
      {loading ? (
        <div className="reveal py-20 text-center text-xs font-medium uppercase tracking-wider text-muted" style={{ "--delay": "0.08s" } as React.CSSProperties}>
          Chargement…
        </div>
      ) : reading.length === 0 ? (
        <div className="reveal rounded-2xl border border-dashed border-line bg-card p-8 text-center" style={{ "--delay": "0.08s" } as React.CSSProperties}>
          <p className="font-serif text-lg text-ink">Aucune lecture en cours</p>
          <p className="mt-1 text-sm text-muted">Ajoute ton premier livre pour démarrer.</p>
          <Button onClick={() => setShowAdd(true)} className="mt-4">
            ＋ Ajouter un livre
          </Button>
        </div>
      ) : (
        <section className="reveal flex flex-col gap-3" style={{ "--delay": "0.08s" } as React.CSSProperties}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="font-serif text-lg font-semibold italic text-ink">En cours</h2>
              <span className="font-sans text-sm text-muted">({reading.length})</span>
            </div>
            <Link href="/bibliotheque" className="text-[11px] font-semibold text-violet-deep transition-opacity hover:opacity-70">
              Bibliothèque →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {displayedReading.map((b, i) => (
              <div key={b.id} className="reveal" style={{ "--delay": `${0.05 * i}s` } as React.CSSProperties}>
                <BookCard book={b} />
              </div>
            ))}
          </div>
          {hasMore && (
            <button
              onClick={() => setShowAllReading((v) => !v)}
              className="mt-1 text-center text-xs font-medium text-violet-deep"
            >
              {showAllReading
                ? "Voir moins ↑"
                : `Voir ${reading.length - 3} de plus ↓`}
            </button>
          )}
        </section>
      )}

      {/* Activité du club */}
      <section className="reveal flex flex-col gap-3" style={{ "--delay": "0.16s" } as React.CSSProperties}>
        <h2 className="font-serif text-lg font-semibold italic text-ink">Activité du club</h2>

        {/* Champion du jour — le matin, tant que personne n'a lu, on met en avant le champion d'hier */}
        {(todayChampion || yesterdayChampion) && (
          <div className="w-full">
            {todayChampion ? (
              <ChampionFrost
                champion={todayChampion}
                yesterday={yesterdayChampion}
                onOpen={() => setShowPodium(true)}
              />
            ) : (
              <ChampionFrost
                champion={yesterdayChampion!}
                yesterday={null}
                label="Champion d'hier"
                note="Personne n'a encore lu aujourd'hui : la place est à prendre."
                onOpen={() => setShowPodium(true)}
              />
            )}
          </div>
        )}

        {!hasFollows && !activityLoading && (
          <Link
            href="/membres"
            className="flex items-center gap-3 rounded-2xl border border-violet/30 bg-violet-soft px-4 py-3"
          >
            <span className="text-lg">👥</span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-violet-deep">Suis des membres pour voir leur activité</p>
              <p className="text-[11px] text-muted">Visite les profils → &quot;S&apos;abonner&quot;</p>
            </div>
            <span className="shrink-0 text-xs font-medium text-violet-deep">Voir →</span>
          </Link>
        )}

        {activityLoading ? (
          <div className="py-8 text-center text-xs font-medium text-muted">Chargement…</div>
        ) : activity.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-card p-6 text-center">
            <p className="text-sm text-muted">Pas encore d&apos;activité dans le club.</p>
          </div>
        ) : (() => {
          const todayStr = todayISO();
          const yesterdayStr = shiftISO(-1);
          const dayGroups: { dateKey: string; label: string; logs: ActivityLog[] }[] = [];
          for (const log of activity) {
            const dk = log.date ?? "";
            const label = dk === todayStr ? "Aujourd'hui" : dk === yesterdayStr ? "Hier"
              : dk ? new Date(dk + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : "";
            const last = dayGroups[dayGroups.length - 1];
            if (last && last.dateKey === dk) last.logs.push(log);
            else dayGroups.push({ dateKey: dk, label, logs: [log] });
          }
          return (
            <div className="flex gap-4 overflow-x-auto pb-2 [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {dayGroups.map(({ dateKey, label, logs: dayLogs }) => (
                <div key={dateKey} className="flex shrink-0 flex-col gap-2">
                  <span className="text-[9px] font-semibold uppercase tracking-widest text-muted">{label}</span>
                  <div className="flex gap-3">
                    {dayLogs.map((log) => (
                      <ActivityCarouselItem
                        key={log.id}
                        log={log}
                        isChampion={todayChampion?.userId === log.user_id}
                        likeData={likeMap.get(String(log.id))}
                        currentUserId={userId}
                        onLike={() => handleLike(log)}
                        onNoteClick={(type, text, photoUrl, date, bookId, reviewerUserId, bookTitle, logId) =>
                          setNoteModal({ type, text, member: log.memberName, date, photoUrl, bookId, reviewerUserId, bookTitle, logId })
                        }
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          );
        })()}
      </section>

      {/* Citations partagées par les amis */}
      {userId && <FriendsQuotes userId={userId} />}

      {/* Wrapped du mois précédent */}
      {wrapped && (
        <section className="reveal flex flex-col gap-3" style={{ "--delay": "0.2s" } as React.CSSProperties}>
          <button
            onClick={() => setShowWrapped(true)}
            className="relative w-full overflow-hidden rounded-2xl p-4 text-left shadow-md transition-opacity hover:opacity-90"
            style={{ background: "#AA8CE2" }}
          >
            <div className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full bg-[#723FD1]/25" />
            <div className="pointer-events-none absolute -bottom-5 right-10 h-20 w-20 rounded-full bg-[#723FD1]/15" />
            <div className="relative flex items-center gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#723FD1] p-2.5">
                <IconGlyph variant="sparkle" accent="#E9ECEF" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-serif text-[15px] font-semibold text-[#1C1720]">Ton Wrapped de {wrapped.monthLabel.split(" ")[0]}</p>
                <p className="text-xs text-[#1C1720]/70">
                  {wrapped.hasBooks !== false && (
                    <>
                      {wrapped.totalPages.toLocaleString("fr-FR")} pages lues
                      {wrapped.booksCompleted.length > 0 && `, ${wrapped.booksCompleted.length} livre${wrapped.booksCompleted.length > 1 ? "s" : ""} terminé${wrapped.booksCompleted.length > 1 ? "s" : ""}`}
                    </>
                  )}
                  {wrapped.manga && (
                    <>
                      {wrapped.hasBooks !== false ? " · " : ""}
                      {[
                        wrapped.manga.chapters ? `${wrapped.manga.chapters} ch.` : null,
                        wrapped.manga.volumes ? `${wrapped.manga.volumes} tome${wrapped.manga.volumes > 1 ? "s" : ""}` : null,
                      ].filter(Boolean).join(" + ")}{" "}
                      de manga
                    </>
                  )}
                </p>
              </div>
              <p className="shrink-0 text-[11px] font-bold text-[#723FD1]">Revoir →</p>
            </div>
          </button>
        </section>
      )}

      {/* Challenges actifs */}
      {activeChallenges.length > 0 && (
        <section className="reveal flex flex-col gap-3" style={{ "--delay": "0.24s" } as React.CSSProperties}>
          <h2 className="font-serif text-lg font-semibold italic text-ink">Challenges actifs</h2>
          <div className="flex gap-3 overflow-x-auto pb-1 [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {activeChallenges.map((c) => {
              const daysLeft = Math.max(0, Math.ceil((new Date(c.end_date).getTime() - Date.now()) / 86400000));
              const metricLabel = c.metric === "pages" ? "pages" : c.metric === "books" ? "livres" : "sessions";
              const hasTarget = !!c.target_value;
              const progress = hasTarget ? Math.min(1, c.myScore / c.target_value!) : 0;
              const urgent = daysLeft <= 3;
              return (
                <button
                  key={c.id}
                  onClick={() => setSelectedChallenge(c)}
                  className="flex w-[220px] shrink-0 flex-col gap-3 rounded-2xl border border-violet/40 bg-card p-4 text-left shadow-sm transition-opacity hover:opacity-90"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="line-clamp-2 font-serif text-[13.5px] font-semibold leading-tight text-ink">{c.title}</p>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${urgent ? "bg-danger-soft text-danger" : "bg-violet-soft text-violet-deep"}`}>
                      {daysLeft === 0 ? "dernier jour" : `${daysLeft} j.`}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-serif text-[26px] font-black leading-none text-violet-deep">{c.myScore.toLocaleString("fr-FR")}</span>
                    <span className="text-[11px] text-muted">
                      {hasTarget ? `/ ${c.target_value!.toLocaleString("fr-FR")} ${metricLabel}` : metricLabel}
                    </span>
                  </div>
                  {hasTarget && (
                    <div className="flex flex-col gap-1">
                      <ProgressBar value={progress} color={progress >= 1 ? "var(--color-success)" : "var(--color-violet)"} />
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] font-medium text-muted">
                          {progress >= 1 ? "Objectif atteint ✓" : `${Math.round(progress * 100)}%`}
                        </p>
                        {c.reward_points > 0 && (
                          <p className="text-[10px] font-bold text-violet-deep">+{c.reward_points} pts</p>
                        )}
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {selectedChallenge && (
        <ChallengeModal
          challenge={selectedChallenge}
          currentUserId={userId}
          onClose={() => setSelectedChallenge(null)}
        />
      )}

      {/* Membres du club */}
      {members.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-lg font-medium text-ink">Membres</h2>
            <Link href="/membres" className="text-xs font-medium text-violet-deep">
              Voir tout →
            </Link>
          </div>
          <div className="flex gap-3 no-scrollbar overflow-x-auto pb-1 [-webkit-overflow-scrolling:touch]">
            {members.map((m) => (
              <Link
                key={m.id}
                href={`/membre/${m.id}`}
                className="flex shrink-0 flex-col items-center gap-1.5"
              >
                <AvatarImg url={m.avatar_url} name={m.display_name} className="h-12 w-12 text-base" />
                <span className="max-w-[56px] truncate text-center text-[10.5px] font-medium text-muted">
                  {m.display_name}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Badges : ceux de tes amis, et les prochains à décrocher */}
      {userId && <HomeBadges userId={userId} />}

      {/* Partage du lien d'inscription, tout en bas de l'accueil */}
      <div className="mt-6">
        <ShareInviteCard userId={userId} universe="books" />
        <FeedbackCard userId={userId} universe="books" />
      </div>

      <AddBookModal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        onAdded={(m) => { showToast(m); load(); loadClub(); }}
      />
      <LogReadingModal
        open={showLog}
        onClose={() => setShowLog(false)}
        books={books.filter((b) => b.status === "reading")}
        onSaved={(m) => { setShowLog(false); showToast(m); load(); loadClub(); }}
      />
      {showPodium && <PodiumModal initialDate={todayChampion ? undefined : shiftISO(-1)} onClose={() => setShowPodium(false)} />}

      {showWrapped && wrapped && (
        <WrappedStory
          stats={wrapped}
          profile={{ displayName: displayName || "Toi", avatarUrl }}
          onClose={() => setShowWrapped(false)}
        />
      )}

      {/* Mini-modale note / review (style Letterboxd) */}
      {noteModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 pt-4 pb-24 [touch-action:none]"
          onClick={() => setNoteModal(null)}
        >
          <div
            className="flex w-full max-w-sm flex-col overflow-hidden rounded-2xl bg-card max-h-full"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header fixe */}
            <div className="flex shrink-0 items-center justify-between px-5 pt-5 pb-3">
              <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                noteModal.type === "review"
                  ? "bg-amber-soft text-amber-label"
                  : "bg-violet-soft text-violet-deep"
              }`}>
                {noteModal.type === "review" ? "Review globale" : "Note de session"}
              </span>
              <div className="text-right">
                <p className="text-[11px] font-semibold text-ink">{noteModal.member}</p>
                {noteModal.date && (
                  <p className="text-[10px] text-muted">
                    {new Date(noteModal.date).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}
                  </p>
                )}
              </div>
            </div>

            {/* Contenu scrollable */}
            <div className="flex flex-col gap-3 overflow-y-auto px-5 pb-3 [touch-action:pan-y]">
              {noteModal.text?.trim() && (
                noteModal.text.startsWith("<") ? (
                  <div className="prose-review font-serif text-[14px] leading-relaxed text-ink" dangerouslySetInnerHTML={{ __html: noteModal.text }} />
                ) : (
                  <p className="font-serif text-[14px] leading-relaxed text-ink" style={{ whiteSpace: "pre-line" }}>
                    {noteModal.text}
                  </p>
                )
              )}
              {noteModal.photoUrl && (
                <button
                  type="button"
                  onClick={() => setLightboxUrl(noteModal.photoUrl!)}
                  className="group relative block w-full overflow-hidden rounded-xl border border-line bg-card"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={noteModal.photoUrl}
                    alt=""
                    className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <span className="pointer-events-none absolute bottom-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M15 3h6v6" />
                      <path d="M9 21H3v-6" />
                      <path d="M21 3l-7 7" />
                      <path d="M3 21l7-7" />
                    </svg>
                  </span>
                </button>
              )}

              {/* Commentaires (sessions uniquement) */}
              {noteModal.type === "session" && (
                <div className="mt-1 flex flex-col gap-2 border-t border-line pt-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                    {comments.length > 0 ? `Commentaires (${comments.length})` : "Commentaires"}
                  </p>
                  {comments.length === 0 ? (
                    <p className="text-[12px] text-muted">Sois le premier à commenter.</p>
                  ) : (
                    comments.map((c) => (
                      <div key={c.id} className="flex items-start gap-2">
                        <AvatarImg url={c.avatar} name={c.name} className="mt-0.5 h-6 w-6 shrink-0 text-[9px]" />
                        <div className="min-w-0 flex-1 rounded-xl bg-input px-3 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-[11px] font-semibold text-ink">{c.name}</span>
                            {c.user_id === userId && (
                              <button
                                onClick={() => deleteComment(c.id)}
                                className="shrink-0 text-[10px] font-medium text-muted hover:text-danger"
                              >
                                Supprimer
                              </button>
                            )}
                          </div>
                          <p className="mt-0.5 whitespace-pre-line break-words text-[12.5px] leading-relaxed text-ink-2">
                            {c.content}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Footer fixe */}
            <div className="flex shrink-0 flex-col gap-2 border-t border-line px-5 py-4">
              {/* Champ commentaire (sessions uniquement) */}
              {noteModal.type === "session" && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") sendComment(); }}
                    placeholder="Ajouter un commentaire…"
                    maxLength={500}
                    className="min-w-0 flex-1 rounded-xl border border-line bg-input px-3 py-2 text-[12.5px] text-ink outline-none placeholder:text-muted focus:border-violet"
                  />
                  <button
                    onClick={sendComment}
                    disabled={commentSending || !commentText.trim()}
                    className="shrink-0 rounded-xl bg-violet px-3 py-2 text-[12px] font-semibold text-cream transition-opacity disabled:opacity-40"
                  >
                    {commentSending ? "…" : "Envoyer"}
                  </button>
                </div>
              )}

              {noteModal.reviewerUserId !== userId ? (
                <button
                  onClick={toggleNoteLike}
                  disabled={noteLikeLoading}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                    noteLiked
                      ? "border-danger/30 bg-danger-soft text-danger"
                      : "border-line bg-card text-muted hover:border-danger/30 hover:text-danger"
                  }`}
                >
                  <span className="text-sm">{noteLiked ? "♥" : "♡"}</span>
                  {noteLikeCount > 0 ? `${noteLikeCount} j'aime` : "J'aime"} cette {noteModal.type === "review" ? "critique" : "activité"}
                </button>
              ) : (
                noteLikeCount > 0 && (
                  <p className="flex items-center gap-1.5 px-1 text-[12px] font-medium text-muted">
                    <span className="text-danger">♥</span>
                    {noteLikeCount} j&apos;aime sur cette {noteModal.type === "review" ? "critique" : "activité"}
                  </p>
                )
              )}
              <button
                onClick={() => setNoteModal(null)}
                className="w-full rounded-xl border border-line bg-card py-2.5 text-[12px] font-medium text-muted hover:text-ink"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      <Lightbox src={lightboxUrl} onClose={() => setLightboxUrl(null)} />
    </div>
  );
}


function BookCard({ book }: { book: Book }) {
  const p = pct(book);
  return (
    <Link href={`/livre/${book.id}`} className="card-lift bezel block">
      <div className="bezel-inner flex items-center gap-3.5 p-3">
        <Cover
          id={book.id}
          title={book.title}
          coverUrl={book.cover_url}
          className="h-[80px] w-[56px] shrink-0"
          rounded="rounded-[3px]"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div>
            <h3 className="truncate font-serif text-[15px] font-semibold text-ink">{book.title}</h3>
            <p className="truncate text-[11.5px] text-muted">{book.author}</p>
          </div>
          <div className="nums flex items-center justify-between text-[11px]">
            <span className="font-medium text-ink-2">p. {book.progress} / {book.pages}</span>
            <span className="font-bold text-violet-deep">{p}%</span>
          </div>
          <ProgressBar value={p / 100} className="h-1.5" />
        </div>
      </div>
    </Link>
  );
}

function ActivityCarouselItem({
  log,
  isChampion,
  likeData,
  currentUserId,
  onLike,
  onNoteClick,
}: {
  log: ActivityLog;
  isChampion?: boolean;
  likeData?: { count: number; liked: boolean };
  currentUserId?: string;
  onLike?: (logId: string) => void;
  onNoteClick?: (type: "review" | "session", text: string, photoUrl: string | null | undefined, date: string, bookId: number, reviewerUserId: string, bookTitle: string, logId: number) => void;
}) {
  const todayStr = todayISO();
  const showBadge = isChampion && log.date === todayStr;

  const actionLabel = log.eventType === "start"
    ? { text: "Commencé", color: "text-violet-deep" }
    : log.isCompletion
    ? {
        text: (log.bookRating ?? 0) > 0 ? `★ ${log.bookRating!.toFixed(1)}` : "✓ Lu",
        color: (log.bookRating ?? 0) > 0 ? "text-[#c9a227]" : "text-success",
      }
    : { text: `+${log.pages_read} p.`, color: "text-ink-2" };

  const avatarLink = log.user_id
    ? (children: React.ReactNode) => <Link href={`/membre/${log.user_id}`} className="flex items-center gap-1.5 overflow-hidden">{children}</Link>
    : (children: React.ReactNode) => <div className="flex items-center gap-1.5 overflow-hidden">{children}</div>;

  const hasReview = !!log.bookReview;
  const hasSessionText = (log.allNotes?.length ?? 0) > 0 || !!log.session_notes;
  const hasSessionPhoto = (log.allPhotos?.length ?? 0) > 0 || !!log.session_photo_url;
  // Une photo seule doit aussi être partagée aux abonnés comme une note.
  const hasSessionNote = hasSessionText || hasSessionPhoto;

  return (
    <div className="flex w-[128px] shrink-0 flex-col gap-2">
      {/* Couverture cliquable */}
      <Link
        href={`/livre/${log.book_id}`}
        className="group relative block overflow-hidden rounded-[4px] shadow-sm transition-[transform,box-shadow] duration-[220ms] [transition-timing-function:cubic-bezier(0.32,0.72,0,1)] active:scale-[0.96] hover:scale-[1.04] hover:shadow-[0_8px_20px_color-mix(in_srgb,var(--color-violet)_20%,transparent)]"
      >
        <Cover
          id={log.book_id}
          title={log.bookTitle}
          coverUrl={log.bookCover}
          className="aspect-[3/4] w-full"
          rounded="rounded-[4px]"
        />
        {/* Badge champion */}
        {showBadge && (
          <span className="absolute left-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-[#7c3aed] to-[#4f46e5] shadow-sm">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fde68a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
              <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
              <path d="M4 22h16" />
              <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
              <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
              <path d="M18 2H6v7a6 6 0 0 0 12 0V2z" />
            </svg>
          </span>
        )}
      </Link>

      {/* Titre + Auteur */}
      <div className="flex flex-col gap-0.5">
        <p className="line-clamp-2 text-[11px] font-semibold leading-snug text-ink">
          {log.bookTitle}
        </p>
        <p className="truncate text-[10px] text-muted">{log.bookAuthor}</p>
      </div>

      {/* Action + icônes de notes (style Letterboxd) */}
      <div className="flex items-center justify-between gap-1">
        <div className="flex flex-col gap-0.5 min-w-0">
          <p className={`text-[11px] font-semibold leading-tight ${actionLabel.color}`}>
            {actionLabel.text}
          </p>
        </div>
        {(hasReview || hasSessionNote) && (
          <div className="flex shrink-0 flex-col gap-0.5">
            {hasReview && (
              <button
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onNoteClick?.("review", log.bookReview!, null, log.date, log.bookId, log.user_id!, log.bookTitle, log.id);
                }}
                className="flex h-[18px] w-[18px] items-center justify-center rounded bg-[#e4c97e] text-[9px] font-bold text-[#7a5c00]"
                title="Voir la review"
              >
                ≡
              </button>
            )}
            {hasSessionNote && (
              <button
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onNoteClick?.(
                    "session",
                    (log.allNotes && log.allNotes.length > 1)
                      ? (log.allNotes.some(isHtmlNote) ? log.allNotes.map(noteToHtml).join("<hr />") : log.allNotes.join("\n\n— \n\n"))
                      : (log.allNotes?.[0] ?? log.session_notes ?? ""),
                    log.allPhotos?.[0] ?? log.session_photo_url ?? null,
                    log.date, log.bookId, log.user_id!, log.bookTitle, log.id
                  );
                }}
                className="flex h-[18px] w-[18px] items-center justify-center rounded bg-violet-soft text-violet-deep"
                title={hasSessionPhoto ? "Voir la photo et la note de session" : "Voir la note de session"}
              >
                {hasSessionPhoto ? (
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                    <circle cx="12" cy="13" r="4" />
                  </svg>
                ) : (
                  <span className="text-[9px] font-bold">≡</span>
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Barre de progression — sessions de lecture uniquement */}
      {log.eventType !== "start" && !log.isCompletion && (log.bookPages ?? 0) > 0 && log.end_page > 0 && (
        <div className="flex flex-col gap-0.5">
          <div className="h-[3px] w-full overflow-hidden rounded-full bg-line">
            <div
              className="h-full rounded-full bg-violet"
              style={{ width: `${Math.min(100, (log.end_page / log.bookPages!) * 100)}%` }}
            />
          </div>
          <p className="text-[8.5px] text-muted">
            p.{log.end_page} / {log.bookPages}
          </p>
        </div>
      )}

      {/* Avatar + pseudo + like */}
      <div className="flex items-center justify-between gap-1">
        {avatarLink(
          <>
            <AvatarImg url={log.memberAvatar} name={log.memberName} className="h-4 w-4 shrink-0 text-[7px]" />
            <span className="truncate text-[10px] font-medium text-muted">{log.memberName}</span>
          </>
        )}
        {log.eventType !== "start" && (
          log.user_id !== currentUserId ? (
            <button
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); onLike?.(String(log.id)); }}
              className="flex shrink-0 items-center gap-1 transition-transform active:scale-90"
            >
              {likeData && likeData.count > 0 ? (
                <>
                  <span
                    className={`text-[18px] leading-none ${likeData.liked ? "" : "text-muted"}`}
                    style={likeData.liked ? { color: "#e05c7a" } : undefined}
                  >
                    {likeData.liked ? "♥" : "♡"}
                  </span>
                  <span
                    className={`text-[11px] ${likeData.liked ? "font-bold" : "font-medium text-muted"}`}
                    style={likeData.liked ? { color: "#e05c7a" } : undefined}
                  >
                    {likeData.count}
                  </span>
                </>
              ) : (
                <span className="text-[18px] leading-none text-line">♡</span>
              )}
            </button>
          ) : likeData && likeData.count > 0 ? (
            <span className="flex shrink-0 items-center gap-1">
              <span className="text-[18px] leading-none" style={{ color: "#e05c7a" }}>♥</span>
              <span className="text-[11px] font-bold" style={{ color: "#e05c7a" }}>{likeData.count}</span>
            </span>
          ) : null
        )}
      </div>
    </div>
  );
}

