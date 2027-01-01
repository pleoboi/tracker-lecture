"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth-context";
import type { Book, ReadingLog } from "../../lib/types";
import { loadGoals, updateGoal, DEFAULT_GOALS, type Goals } from "../../lib/settings";
import { fetchAllReadingLogsForChampionDays, computeChampionDays } from "../../lib/championDays";
import {
  GoalIndicator,
  ObjectiveChart,
  StatCard,
  RatingsChart,
  type FriendLine,
} from "../../components/DashboardWidgets";
import { ratingBucket, ratingRange } from "../../lib/books";
import { DateRangePicker, buildRange, DEFAULT_RANGE, type DateRange } from "../../components/DateRangePicker";
import PodiumModal from "../../components/PodiumModal";
import ReadingStreak from "../../components/ReadingStreak";
import PaperStats from "../../components/PaperStats";
import SupportStats from "../../components/SupportStats";
import BookSheet, { BOOK_PANEL, type SheetState } from "../../components/BookSheet";
import WrappedStory, { IconGlyph } from "../../components/WrappedStory";
import WrappedYearCard from "../../components/wrapped-year/WrappedYearCard";
import { getMonthlyWrapped, type WrappedStats } from "../../lib/wrapped";
import {
  GenreBreakdown,
  FictionDonut,
  PageCountHistogram,
  AuthorDeepDive,
  CriticalDivergence,
  PublicationTimeline,
} from "../../components/AdvancedStats";

const MONTHS = ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Aoû", "Sep", "Oct", "Nov", "Déc"];
const MS_DAY = 86_400_000;
const VIOLET = "var(--color-violet)";
const VIOLET_LT = "var(--color-violet-light)";
const VIOLET_DEEP = "var(--color-violet-deep)";
const FRIEND_COLOR = "#e07246";

function GoalSetupCard({ label, onSet }: { label: string; onSet: (v: number) => void }) {
  const [value, setValue] = useState("");
  const [editing, setEditing] = useState(false);

  if (!editing) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line bg-card p-5 text-center">
        <p className="font-serif text-[15px] font-medium text-ink">{label}</p>
        <p className="text-xs text-muted">Pas d&apos;objectif défini pour cette année.</p>
        <button
          onClick={() => setEditing(true)}
          className="rounded-xl bg-violet-soft px-4 py-2 text-xs font-semibold text-violet-deep"
        >
          Définir un objectif
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-5">
      <p className="font-serif text-[15px] font-medium text-ink">{label}</p>
      <div className="flex items-center gap-2">
        <input
          type="number"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { const v = Number(value); if (v > 0) { onSet(v); setEditing(false); } } }}
          placeholder="Ex : 15 000"
          autoFocus
          className="flex-1 rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-violet"
        />
        <button onClick={() => { const v = Number(value); if (v > 0) { onSet(v); setEditing(false); } }} className="rounded-xl bg-violet px-4 py-2 text-xs font-semibold text-cream">Valider</button>
        <button onClick={() => setEditing(false)} className="rounded-xl border border-line px-3 py-2 text-xs font-medium text-muted">Annuler</button>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const userId = user?.id;
  const now = new Date();

  const [dateRange, setDateRange] = useState<DateRange>(DEFAULT_RANGE);
  const dateFrom = dateRange.from;
  const dateTo = dateRange.to;
  const isYTD = dateRange.preset === "ytd";

  const [goals, setGoals] = useState<Goals>(DEFAULT_GOALS);
  const [logs, setLogs] = useState<ReadingLog[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);

  // Lien « Définir mon objectif » d'un badge : on descend aux objectifs une fois la page prête
  useEffect(() => {
    if (loading || window.location.hash !== "#objectifs") return;
    const t = setTimeout(() => document.querySelector('[data-tour="stats-goals"]')?.scrollIntoView({ block: "center", behavior: "smooth" }), 400);
    return () => clearTimeout(t);
  }, [loading]);
  const [championDays, setChampionDays] = useState(0);
  const [showAllAuthors, setShowAllAuthors] = useState(false);
  const [sheet, setSheet] = useState<SheetState>(null);
  const pick = (title: string, list: Book[]) => { if (list.length) setSheet({ title, books: list }); };
  const [showPodium, setShowPodium] = useState(false);
  const [wrapped, setWrapped] = useState<WrappedStats | null>(null);
  const [wrappedLoading, setWrappedLoading] = useState(false);
  const [wrappedEmpty, setWrappedEmpty] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const displayName = user?.user_metadata?.display_name || user?.email?.split("@")[0] || "Toi";

  const [mutualProfiles, setMutualProfiles] = useState<{ id: string; name: string }[]>([]);
  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(null);
  const [friendName, setFriendName] = useState("");
  const [friendLogs, setFriendLogs] = useState<{ date: string; pages_read: number; book_id?: number | null }[]>([]);
  const [friendBooks, setFriendBooks] = useState<{ id: number; date_read: string | null }[]>([]);

  const loadAll = useCallback(async () => {
    if (!userId) return;
    const [g, { data: l }, { data: b }, allLogs, { data: profile }] = await Promise.all([
      loadGoals(userId),
      supabase.from("reading_logs").select("*").eq("user_id", userId),
      supabase.from("books").select("*").eq("user_id", userId),
      fetchAllReadingLogsForChampionDays(),
      supabase.from("user_profiles").select("avatar_url").eq("id", userId).single(),
    ]);
    setGoals(g);
    setLogs((l as ReadingLog[]) || []);
    setBooks((b as Book[]) || []);
    setAvatarUrl((profile as { avatar_url?: string | null } | null)?.avatar_url ?? null);

    setChampionDays(computeChampionDays(allLogs, userId));
    setLoading(false);
  }, [userId]);

  useEffect(() => { loadAll(); }, [loadAll]);

  useEffect(() => {
    if (!userId) return;
    const load = async () => {
      const { data: f1 } = await supabase.from("user_follows").select("following_id").eq("follower_id", userId);
      const followingIds = ((f1 || []) as { following_id: string }[]).map((f) => f.following_id);
      if (!followingIds.length) return;
      const { data: f2 } = await supabase.from("user_follows").select("follower_id").eq("following_id", userId).in("follower_id", followingIds);
      const mutualIds = [...new Set(((f2 || []) as { follower_id: string }[]).map((f) => f.follower_id))];
      if (!mutualIds.length) return;
      const { data: p } = await supabase.from("user_profiles").select("id, display_name").in("id", mutualIds);
      setMutualProfiles(((p || []) as { id: string; display_name: string }[]).map((pr) => ({ id: pr.id, name: pr.display_name })));
    };
    load();
  }, [userId]);

  useEffect(() => {
    if (!selectedFriendId) { setFriendLogs([]); setFriendBooks([]); setFriendName(""); return; }
    setFriendName(mutualProfiles.find((p) => p.id === selectedFriendId)?.name || "Ami");
    const load = async () => {
      const [{ data: l }, { data: b }] = await Promise.all([
        supabase.from("reading_logs").select("date, pages_read, book_id").eq("user_id", selectedFriendId),
        supabase.from("books").select("id, date_read").eq("user_id", selectedFriendId).eq("status", "completed"),
      ]);
      setFriendLogs((l as { date: string; pages_read: number; book_id?: number | null }[]) || []);
      setFriendBooks((b as { id: number; date_read: string | null }[]) || []);
    };
    load();
  }, [selectedFriendId, mutualProfiles]); // eslint-disable-line react-hooks/exhaustive-deps

  const setGoal = async (key: keyof Goals, value: number) => {
    if (!userId) return;
    setGoals((prev) => ({ ...prev, [key]: value }));
    await updateGoal(key, value, userId);
    // Débloque immédiatement le badge "Objectif fixé" plutôt que d'attendre le
    // prochain changement de page (throttle de GlobalBadgeChecker).
    fetch("/api/badges/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    })
      .then((r) => r.json())
      .then((data: { awarded?: { id: string }[] }) => {
        if (data.awarded?.length) {
          window.dispatchEvent(new CustomEvent("swena:badges-awarded", { detail: data.awarded }));
        }
      })
      .catch(() => {});
  };

  // Supprime un objectif (erreur de chiffre, plus d'actualité) : la progression n'est pas touchée
  const removeGoal = async (key: keyof Goals) => {
    if (!userId) return;
    setGoals((prev) => ({ ...prev, [key]: null }));
    await updateGoal(key, null, userId);
  };

  // ── Calculs ──────────────────────────────────────────────────────────────────
  const pagesByMonth = Array(12).fill(0);
  const booksByMonth = Array(12).fill(0);
  const dayPages = new Map<string, number>();

  logs.forEach((log) => {
    if (log.date >= dateFrom && log.date <= dateTo) {
      const m = new Date(log.date + "T00:00:00").getMonth();
      pagesByMonth[m] += log.pages_read || 0;
      dayPages.set(log.date, (dayPages.get(log.date) || 0) + (log.pages_read || 0));
    }
  });

  books.forEach((book) => {
    if (book.status !== "completed") return;
    let cs: string | null = book.date_read ?? null;
    if (!cs) {
      const last = logs.filter((l) => l.book_id === book.id && l.date >= dateFrom && l.date <= dateTo).sort((a, b) => b.date.localeCompare(a.date))[0];
      if (last) cs = last.date;
    }
    if (cs && cs >= dateFrom && cs <= dateTo) booksByMonth[new Date(cs + "T00:00:00").getMonth()]++;
  });

  const totalPages = pagesByMonth.reduce((a, b) => a + b, 0);
  const totalBooks = booksByMonth.reduce((a, b) => a + b, 0);

  const rangeEndDate = new Date(dateTo + "T23:59:59");
  const rangeStartDate = new Date(dateFrom + "T00:00:00");
  const effectiveEnd = now < rangeEndDate ? now : rangeEndDate;
  const rangeElapsedDays = Math.max(1, Math.floor((effectiveEnd.getTime() - rangeStartDate.getTime()) / MS_DAY) + 1);
  const avgPerDay = Math.round(totalPages / rangeElapsedDays);
  const recordDay = Math.max(0, ...Array.from(dayPages.values()));

  const dayOfYear = Math.floor((now.getTime() - new Date(now.getFullYear() + "-01-01T00:00:00").getTime()) / MS_DAY) + 1;
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const pagesThisMonth = pagesByMonth[now.getMonth()];
  const booksThisMonth = booksByMonth[now.getMonth()];
  const yearPeriod = (cur: number, goal: number) => ({ cur, goal, expected: goal * (dayOfYear / 365) });
  const monthPeriod = (cur: number, goal: number) => ({ cur, goal, expected: goal * (now.getDate() / daysInMonth) });

  // Mois présents dans la plage → X-axis restreint
  const chartMonths: { name: string; m: number }[] = [];
  {
    const cur = new Date(rangeStartDate.getFullYear(), rangeStartDate.getMonth(), 1);
    while (cur <= rangeEndDate && chartMonths.length < 12) {
      chartMonths.push({ name: MONTHS[cur.getMonth()], m: cur.getMonth() });
      cur.setMonth(cur.getMonth() + 1);
    }
  }

  let chartPagesData: { name: string; value: number }[];
  let chartBooksData: { name: string; value: number }[];

  // Regroupe les livres terminés par une clé de date (année, ou jour du mois courant).
  const completionDateOf = (book: Book): string | null => {
    if (book.status !== "completed") return null;
    let cs: string | null = book.date_read ?? null;
    if (!cs) { const last = logs.filter((l) => l.book_id === book.id).sort((a, b) => b.date.localeCompare(a.date))[0]; if (last) cs = last.date; }
    return cs;
  };

  if (dateRange.preset === "month") {
    const y = now.getFullYear();
    const mo = now.getMonth() + 1;
    const dayBooksMap = new Map<string, number>();
    books.forEach((book) => {
      const cs = completionDateOf(book);
      if (cs && cs >= dateFrom && cs <= dateTo) dayBooksMap.set(cs, (dayBooksMap.get(cs) || 0) + 1);
    });
    chartPagesData = Array.from({ length: now.getDate() }, (_, i) => {
      const d = `${y}-${String(mo).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
      return { name: String(i + 1), value: dayPages.get(d) || 0 };
    });
    chartBooksData = Array.from({ length: now.getDate() }, (_, i) => {
      const d = `${y}-${String(mo).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
      return { name: String(i + 1), value: dayBooksMap.get(d) || 0 };
    });
  } else if (dateRange.preset === "all") {
    // Trop d'historique pour un axe mensuel — on agrège par année, à partir de la
    // première activité réelle (pas de 2000, qui serait vide).
    const pagesByYear = new Map<number, number>();
    logs.forEach((l) => {
      if (l.date < dateFrom || l.date > dateTo) return;
      const y = new Date(l.date + "T00:00:00").getFullYear();
      pagesByYear.set(y, (pagesByYear.get(y) || 0) + (l.pages_read || 0));
    });
    const booksByYear = new Map<number, number>();
    books.forEach((book) => {
      const cs = completionDateOf(book);
      if (!cs || cs < dateFrom || cs > dateTo) return;
      const y = new Date(cs + "T00:00:00").getFullYear();
      booksByYear.set(y, (booksByYear.get(y) || 0) + 1);
    });
    const years = new Set([...pagesByYear.keys(), ...booksByYear.keys()]);
    const sortedYears = years.size ? [...years].sort((a, b) => a - b) : [now.getFullYear()];
    chartPagesData = sortedYears.map((y) => ({ name: String(y), value: pagesByYear.get(y) || 0 }));
    chartBooksData = sortedYears.map((y) => ({ name: String(y), value: booksByYear.get(y) || 0 }));
  } else {
    chartPagesData = chartMonths.map(({ name, m }) => ({ name, value: pagesByMonth[m] }));
    chartBooksData = chartMonths.map(({ name, m }) => ({ name, value: booksByMonth[m] }));
  }

  // Friend data
  const friendPagesByMonth = Array(12).fill(0);
  const friendDayPages = new Map<string, number>();
  friendLogs.forEach((log) => {
    if (log.date >= dateFrom && log.date <= dateTo) {
      friendPagesByMonth[new Date(log.date + "T00:00:00").getMonth()] += log.pages_read || 0;
      friendDayPages.set(log.date, (friendDayPages.get(log.date) || 0) + (log.pages_read || 0));
    }
  });

  const friendBooksByMonth = Array(12).fill(0);
  const friendDayBooks = new Map<string, number>();
  friendBooks.forEach((book) => {
    let cs: string | null = book.date_read;
    if (!cs) { const last = friendLogs.filter((l) => l.book_id === book.id).sort((a, b) => b.date.localeCompare(a.date))[0]; if (last) cs = last.date; }
    if (cs && cs >= dateFrom && cs <= dateTo) {
      friendBooksByMonth[new Date(cs + "T00:00:00").getMonth()]++;
      friendDayBooks.set(cs, (friendDayBooks.get(cs) || 0) + 1);
    }
  });

  const friendTotalPages = friendPagesByMonth.reduce((a, b) => a + b, 0);
  const friendTotalBooks = friendBooksByMonth.reduce((a, b) => a + b, 0);
  const friendAvgPerDay = Math.round(friendTotalPages / rangeElapsedDays);

  const mkDailyFriend = (dayMap: Map<string, number>) =>
    Array.from({ length: now.getDate() }, (_, i) => {
      const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
      return { name: String(i + 1), value: dayMap.get(d) || 0 };
    });

  const friendPagesByYear = new Map<number, number>();
  const friendBooksByYear = new Map<number, number>();
  if (dateRange.preset === "all") {
    friendLogs.forEach((log) => {
      if (log.date < dateFrom || log.date > dateTo) return;
      const y = new Date(log.date + "T00:00:00").getFullYear();
      friendPagesByYear.set(y, (friendPagesByYear.get(y) || 0) + (log.pages_read || 0));
    });
    friendBooks.forEach((book) => {
      let cs: string | null = book.date_read;
      if (!cs) { const last = friendLogs.filter((l) => l.book_id === book.id).sort((a, b) => b.date.localeCompare(a.date))[0]; if (last) cs = last.date; }
      if (!cs || cs < dateFrom || cs > dateTo) return;
      const y = new Date(cs + "T00:00:00").getFullYear();
      friendBooksByYear.set(y, (friendBooksByYear.get(y) || 0) + 1);
    });
  }

  const friendPageLineData = dateRange.preset === "month"
    ? mkDailyFriend(friendDayPages)
    : dateRange.preset === "all"
      ? chartPagesData.map(({ name }) => ({ name, value: friendPagesByYear.get(Number(name)) || 0 }))
      : chartMonths.map(({ name, m }) => ({ name, value: friendPagesByMonth[m] }));

  const friendBooksLineData = dateRange.preset === "month"
    ? mkDailyFriend(friendDayBooks)
    : dateRange.preset === "all"
      ? chartBooksData.map(({ name }) => ({ name, value: friendBooksByYear.get(Number(name)) || 0 }))
      : chartMonths.map(({ name, m }) => ({ name, value: friendBooksByMonth[m] }));

  // Solo par défaut : lignes d'amis uniquement quand un ami est explicitement sélectionné
  const activePagesLines: FriendLine[] | undefined = selectedFriendId
    ? [{ name: friendName || "Ami", color: FRIEND_COLOR, data: friendPageLineData }]
    : undefined;

  const activeBooksLines: FriendLine[] | undefined = selectedFriendId
    ? [{ name: friendName || "Ami", color: FRIEND_COLOR, data: friendBooksLineData }]
    : undefined;

  const currentMonthIdx = isYTD ? chartMonths.findIndex(({ m }) => m === now.getMonth()) : -1;

  // Notes
  const ratingCounts = Array(10).fill(0);
  let ratingSum = 0, ratedCount = 0;
  books.forEach((b) => {
    const r = b.rating || 0;
    if (r > 0) { ratingCounts[ratingBucket(r)]++; ratingSum += r; ratedCount++; }
  });
  const ratingAvg = ratedCount > 0 ? ratingSum / ratedCount : 0;

  // Auteurs
  const authorMap = new Map<string, number>();
  books.forEach((book) => {
    if (book.status !== "completed") return;
    let cs: string | null = book.date_read ?? null;
    if (!cs) { const last = logs.filter((l) => l.book_id === book.id).sort((a, b) => b.date.localeCompare(a.date))[0]; if (last) cs = last.date; }
    if (!cs || cs < dateFrom || cs > dateTo) return;
    authorMap.set(book.author.trim(), (authorMap.get(book.author.trim()) || 0) + 1);
  });
  const authorRanking = Array.from(authorMap.entries()).sort((a, b) => b[1] - a[1]);
  const authorBooks = (author: string) => books.filter((b) => {
    if (b.status !== "completed" || b.author.trim() !== author) return false;
    const cs = completionDateOf(b);
    return !!cs && cs >= dateFrom && cs <= dateTo;
  });
  const top5Authors = authorRanking.slice(0, 5);
  const extraAuthors = authorRanking.slice(5);
  const maxAuthorBooks = top5Authors[0]?.[1] ?? 1;

  // La suite "Analyse approfondie" (genres, fiction/non-fiction, pages, auteurs…)
  // ignorait complètement la période sélectionnée et affichait toujours tout
  // l'historique. On la fait maintenant porter uniquement sur les livres
  // terminés dans la plage choisie (les livres non terminés ne comptent de
  // toute façon pas dans ces analyses).
  const booksInRange = books.filter((b) => {
    if (b.status !== "completed") return true;
    const cs = completionDateOf(b);
    return !!cs && cs >= dateFrom && cs <= dateTo;
  });
  const completedInRangeCount = booksInRange.filter((b) => b.status === "completed").length;
  // En dessous de 3 livres terminés sur la période, les graphiques (genres,
  // fiction/non-fiction, auteurs…) n'ont rien de significatif à montrer.
  const showDeepAnalysis = completedInRangeCount >= 3;

  const openLastWrapped = async () => {
    if (!userId || wrappedLoading) return;
    setWrappedLoading(true);
    setWrappedEmpty(false);
    const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const stats = await getMonthlyWrapped(userId, prevMonthDate.getFullYear(), prevMonthDate.getMonth() + 1);
    setWrappedLoading(false);
    if (stats) setWrapped(stats);
    else { setWrappedEmpty(true); setTimeout(() => setWrappedEmpty(false), 3000); }
  };

  const periodLabel = dateRange.preset === "month" ? "ce mois"
    : dateRange.preset === "3m" ? "ces 3 mois"
    : dateRange.preset === "all" ? "au total"
    : dateRange.preset === "custom" ? "sur la période"
    : "cette année";
  const rangeLabel = isYTD ? `YTD ${now.getFullYear()}`
    : dateRange.preset === "3m" ? "3 derniers mois"
    : dateRange.preset === "all" ? "Depuis le début"
    : dateRange.preset === "custom" ? `${dateFrom} → ${dateTo}`
    : now.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });

  // Évite l'import inutilisé
  void buildRange;

  return (
    <div className="animate-fadeIn flex flex-col gap-5 pt-4">
      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-serif text-3xl font-black text-ink">Statistiques</h1>
            <p className="text-xs font-medium text-muted">{rangeLabel}</p>
          </div>
          {mutualProfiles.length > 0 && (
            <div data-tour="stats-vs" className="flex shrink-0 items-center gap-1 rounded-full border border-line bg-card px-2.5 py-1 text-[11px]">
              {/* Le menu natif est posé, invisible, sur un petit libellé : iOS lui impose 16 px et la largeur
                  du nom le plus long, ce qui étirait la page. Ici, seul le libellé donne la taille. */}
              <div className="relative flex items-center gap-1 rounded-full focus-within:outline focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-violet">
                <span className="text-[10px] font-bold text-muted">VS</span>
                <span className="max-w-[72px] truncate font-medium text-ink">{mutualProfiles.find((p) => p.id === selectedFriendId)?.name ?? "Choisir"}</span>
                <svg viewBox="0 0 24 24" className="h-3 w-3 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
                <select
                  aria-label="Comparer avec un ami"
                  value={selectedFriendId || ""}
                  onChange={(e) => setSelectedFriendId(e.target.value || null)}
                  className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
                >
                  <option value="">Choisir…</option>
                  {mutualProfiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              {selectedFriendId && <button onClick={() => setSelectedFriendId(null)} aria-label="Retirer la comparaison" className="pl-1 text-[11px] text-muted hover:text-danger">✕</button>}
            </div>
          )}
        </div>
        <div data-tour="stats-range"><DateRangePicker value={dateRange} onChange={setDateRange} /></div>
      </header>

      {loading ? (
        <div className="py-20 text-center text-xs font-medium uppercase tracking-wider text-muted">Chargement…</div>
      ) : (
        <>
          <div data-tour="stats-cards" className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label={`Pages ${periodLabel}`} value={totalPages.toLocaleString("fr-FR")} accent="var(--color-ink)"
              vs={selectedFriendId ? { label: friendName, value: friendTotalPages.toLocaleString("fr-FR") } : undefined} />
            <StatCard label={`Livres ${periodLabel}`} value={String(totalBooks)}
              onClick={() => pick("Livres terminés", booksInRange.filter((b) => b.status === "completed"))}
              unit={isYTD && goals.reading_books_year !== null ? `/ ${goals.reading_books_year}` : undefined} accent={VIOLET_DEEP}
              vs={selectedFriendId ? { label: friendName, value: String(friendTotalBooks) } : undefined} />
            <StatCard label="Moyenne / jour" value={String(avgPerDay)} unit="pages" accent="var(--color-ink)"
              vs={selectedFriendId ? { label: friendName, value: `${friendAvgPerDay} p.` } : undefined} />
            <StatCard label="Journée record" value={String(recordDay)} unit="pages" accent="var(--color-ink)" />
          </div>

          <ReadingStreak dates={logs.map((l) => l.date)} logs={logs} books={books} />

          <div className="grid gap-4 md:grid-cols-2">
            <ObjectiveChart key={`pages-${selectedFriendId ?? "solo"}`} title="Pages lues" type="area" data={chartPagesData}
              objective={isYTD && goals.reading_pages_year !== null ? Math.round(goals.reading_pages_year / 12) : null}
              unit="p." color={VIOLET} lightColor={VIOLET_LT} currentMonth={currentMonthIdx}
              onObjectiveChange={isYTD && goals.reading_pages_year !== null ? (v) => setGoal("reading_pages_year", v * 12) : undefined}
              friendLines={activePagesLines} />
            <ObjectiveChart key={`books-${selectedFriendId ?? "solo"}`} title="Livres lus" type="area" data={chartBooksData}
              objective={isYTD && goals.reading_books_year !== null ? Math.max(1, Math.round(goals.reading_books_year / 12)) : null}
              unit="livres" color={VIOLET} lightColor={VIOLET_LT} currentMonth={currentMonthIdx}
              onObjectiveChange={isYTD && goals.reading_books_year !== null ? (v) => setGoal("reading_books_year", v * 12) : undefined}
              friendLines={activeBooksLines} />
          </div>

          <button
            data-tour="stats-champion"
            onClick={() => setShowPodium(true)}
            className={`relative w-full p-4 text-left transition-transform active:scale-[0.99] ${BOOK_PANEL}`}
          >
            <div className="relative flex items-center gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-violet-soft text-violet-deep">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
                  <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
                  <path d="M4 22h16" />
                  <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
                  <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
                  <path d="M18 2H6v7a6 6 0 0 0 12 0V2z" />
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-serif text-[15px] font-semibold text-ink">Trophées Champion du jour</p>
                <p className="text-xs text-muted">Jours où tu as lu le plus de pages parmi tous les membres</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-serif text-3xl font-black text-ink">{championDays}</p>
                <p className="text-[11px] font-medium text-muted">{championDays > 1 ? "jours" : "jour"}</p>
                <p className="mt-0.5 text-[9.5px] text-muted">Voir le podium →</p>
              </div>
            </div>
          </button>

          <WrappedYearCard />

          <button
            onClick={openLastWrapped}
            disabled={wrappedLoading}
            className={`relative w-full p-4 text-left transition-transform active:scale-[0.99] disabled:opacity-60 ${BOOK_PANEL}`}
          >
            <div className="relative flex items-center gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-violet-soft p-2.5">
                <IconGlyph variant="sparkle" accent="var(--color-violet-deep)" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-serif text-[15px] font-semibold text-ink">Ton Wrapped du mois</p>
                <p className="text-xs text-muted">Retrouve le récap en stories de ton mois précédent</p>
              </div>
              <p className="shrink-0 text-[11px] font-medium text-muted">
                {wrappedLoading ? "…" : wrappedEmpty ? "Rien à afficher" : "Revoir →"}
              </p>
            </div>
          </button>

          {top5Authors.length > 0 && (
            <div className={`flex flex-col gap-3 p-4 ${BOOK_PANEL}`}>
              <h2 className="font-serif text-[15px] font-medium text-ink">Classement par auteur</h2>
              <div className="flex flex-col gap-3">
                {top5Authors.map(([author, count], i) => (
                  <button key={author} type="button" onClick={() => pick(author, authorBooks(author))} className="flex items-center gap-3 text-left transition-transform active:scale-[0.98]">
                    <span className="w-5 shrink-0 text-center text-xs font-bold text-muted">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[13px] font-medium text-ink">{author}</span>
                        <span className="shrink-0 text-xs font-bold text-violet-deep">{count} livre{count > 1 ? "s" : ""}</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-violet-light">
                        <div className="h-full rounded-full bg-violet transition-all duration-500" style={{ width: `${(count / maxAuthorBooks) * 100}%` }} />
                      </div>
                    </div>
                  </button>
                ))}
              </div>
              {extraAuthors.length > 0 && (
                <>
                  {showAllAuthors && (
                    <div className="flex flex-wrap gap-1.5 border-t border-line pt-3">
                      {extraAuthors.map(([author, count]) => (
                        <button key={author} type="button" onClick={() => pick(author, authorBooks(author))}
                          className="rounded-full border border-line px-2.5 py-1 text-[12px] text-ink-2 transition-transform active:scale-95">
                          {author}{count > 1 && <span className="ml-1 font-bold text-ink">{count}</span>}
                        </button>
                      ))}
                    </div>
                  )}
                  <button onClick={() => setShowAllAuthors((v) => !v)}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-violet-soft px-4 py-2 text-xs font-semibold text-violet-deep">
                    {showAllAuthors ? "Réduire ↑" : `Voir tous les auteurs (${extraAuthors.length} de plus)`}
                  </button>
                </>
              )}
            </div>
          )}

          {isYTD && (
            <div data-tour="stats-goals" className="grid gap-4 md:grid-cols-2">
              {goals.reading_pages_year !== null
                ? <GoalIndicator title="Objectif pages" accent="var(--color-violet)" unit="p." year={yearPeriod(totalPages, goals.reading_pages_year)} month={monthPeriod(pagesThisMonth, goals.reading_pages_year / 12)} onChange={(v) => setGoal("reading_pages_year", v)} onRemove={() => removeGoal("reading_pages_year")} />
                : <GoalSetupCard label="Objectif pages" onSet={(v) => setGoal("reading_pages_year", v)} />}
              {goals.reading_books_year !== null
                ? <GoalIndicator title="Objectif livres" accent="var(--color-violet)" unit="livres" year={yearPeriod(totalBooks, goals.reading_books_year)} month={monthPeriod(booksThisMonth, goals.reading_books_year / 12)} onChange={(v) => setGoal("reading_books_year", v)} onRemove={() => removeGoal("reading_books_year")} />
                : <GoalSetupCard label="Objectif livres" onSet={(v) => setGoal("reading_books_year", v)} />}
            </div>
          )}

          <RatingsChart counts={ratingCounts} average={ratingAvg} total={ratedCount}
            onBarClick={(i) => pick(`Notés ${ratingRange(i)}`, books.filter((b) => (b.rating ?? 0) > 0 && ratingBucket(b.rating ?? 0) === i))} />
          <PaperStats books={books} onPick={pick} />

          {showDeepAnalysis ? (
            <>
              {/* ── Suite analytique avancée ─────────────────────────────── */}
              <div className="flex items-center gap-2">
                <div className="h-px flex-1 bg-line" />
                <span className="text-[9.5px] font-bold uppercase tracking-widest text-muted">Analyse approfondie</span>
                <div className="h-px flex-1 bg-line" />
              </div>

              <GenreBreakdown books={booksInRange} onPick={pick} />

              <FictionDonut books={booksInRange} onPick={pick} />
              <SupportStats books={booksInRange} onPick={pick} />
              <PageCountHistogram books={booksInRange} onPick={pick} />

              <AuthorDeepDive books={booksInRange} onPick={pick} />

              <CriticalDivergence books={booksInRange} onPick={pick} />

              <PublicationTimeline books={booksInRange} onPick={pick} />
            </>
          ) : completedInRangeCount > 0 ? (
            <p className="py-4 text-center text-[11.5px] text-muted">
              Pas assez de livres terminés sur cette période pour une analyse détaillée (genres, auteurs…).
            </p>
          ) : null}
        </>
      )}

      <BookSheet sheet={sheet} onClose={() => setSheet(null)} linkable />
      {showPodium && <PodiumModal onClose={() => setShowPodium(false)} />}
      {wrapped && (
        <WrappedStory
          stats={wrapped}
          profile={{ displayName, avatarUrl }}
          onClose={() => setWrapped(null)}
        />
      )}
    </div>
  );
}
