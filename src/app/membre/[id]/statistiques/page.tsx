"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { supabase } from "../../../../lib/supabase";
import { maskPrivateSessions } from "../../../../lib/privacy";
import { useAuth } from "../../../../lib/auth-context";
import type { Book, ReadingLog } from "../../../../lib/types";
import { isCompleted } from "../../../../lib/books";
import { ObjectiveChart, RatingsChart } from "../../../../components/DashboardWidgets";
import {
  GenreBreakdown,
  FictionDonut,
  PageCountHistogram,
  AuthorDeepDive,
  CriticalDivergence,
  PublicationTimeline,
} from "../../../../components/AdvancedStats";
import BookSheet, { type SheetState } from "../../../../components/BookSheet";
import PaperStats from "../../../../components/PaperStats";
import ChampionRankingModal from "../../../../components/ChampionRankingModal";
import SupportStats from "../../../../components/SupportStats";
import ReadingStreak from "../../../../components/ReadingStreak";
import MemberSectionHeader from "../../../../components/MemberSectionHeader";
import { fetchAllReadingLogsForChampionDays, computeChampionDays } from "../../../../lib/championDays";

const MONTHS = ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Aoû", "Sep", "Oct", "Nov", "Déc"];
const VIOLET = "var(--color-violet)";
const VIOLET_LT = "var(--color-violet-light)";

export default function MemberStatistiquesPage() {
  const params = useParams();
  const { user } = useAuth();
  const memberId = params.id as string;
  const isOwn = user?.id === memberId;

  const [firstName, setFirstName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [books, setBooks] = useState<Book[]>([]);
  const [logs, setLogs] = useState<ReadingLog[]>([]);
  const [championDays, setChampionDays] = useState(0);
  const [showRanking, setShowRanking] = useState(false);
  const [sessionPhotos, setSessionPhotos] = useState<{ url: string; date: string; bookTitle: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [sheet, setSheet] = useState<SheetState>(null);
  const pick = (title: string, list: Book[]) => { if (list.length) setSheet({ title, books: list }); };

  useEffect(() => {
    (async () => {
      const [{ data: prof }, { data: bs }, { data: ls }, allLogs, { data: logsWithPhotos }] = await Promise.all([
        supabase.from("user_profiles").select("display_name").eq("id", memberId).single(),
        supabase.from("books").select("*").eq("user_id", memberId),
        supabase.from("reading_logs").select("*").eq("user_id", memberId),
        fetchAllReadingLogsForChampionDays(),
        supabase
          .from("reading_logs")
          .select("session_photo_url, session_private, date, book_id")
          .eq("user_id", memberId)
          .not("session_photo_url", "is", null)
          .order("date", { ascending: false })
          .limit(12),
      ]);
      const dn = (prof as { display_name?: string } | null)?.display_name ?? "";
      setDisplayName(dn);
      setFirstName(dn.split(" ")[0]);
      const booksData = (bs as Book[]) || [];
      setBooks(booksData);
      setLogs(maskPrivateSessions((ls as ReadingLog[]) || [], user?.id, memberId));

      type PhotoRow = { session_photo_url: string | null; session_private?: boolean | null; date: string; book_id: number };
      const photosRaw = maskPrivateSessions((logsWithPhotos as PhotoRow[]) || [], user?.id, memberId);
      const bookMap = new Map(booksData.map((b) => [b.id, b.title]));
      setSessionPhotos(
        photosRaw
          .filter((r) => r.session_photo_url)
          .map((r) => ({ url: r.session_photo_url!, date: r.date, bookTitle: bookMap.get(r.book_id) ?? "" }))
      );

      setChampionDays(computeChampionDays(allLogs, memberId));
      setLoading(false);
    })();
  }, [memberId]);

  const completed = books.filter(isCompleted);
  const totalPages = logs.reduce((s, l) => s + (l.pages_read || 0), 0);

  const ratingCounts = Array(10).fill(0);
  let ratingSum = 0;
  let ratedCount = 0;
  completed.forEach((b) => {
    const r = b.rating || 0;
    if (r > 0) {
      const bucket = Math.min(9, Math.max(0, Math.round(r * 2) - 1));
      ratingCounts[bucket] += 1;
      ratingSum += r;
      ratedCount += 1;
    }
  });
  const ratingAvg = ratedCount > 0 ? ratingSum / ratedCount : 0;

  const now = new Date();
  const pagesByMonth = Array(12).fill(0);
  logs.forEach((l) => {
    const d = new Date(l.date);
    if (d.getFullYear() === now.getFullYear()) pagesByMonth[d.getMonth()] += l.pages_read || 0;
  });
  const chartData = pagesByMonth.map((v, i) => ({ name: MONTHS[i], value: v }));

  return (
    <div className="animate-fadeIn flex flex-col gap-5 pt-4">
      <MemberSectionHeader memberId={memberId} firstName={firstName} title="Statistiques" />

      {loading ? (
        <div className="py-24 text-center text-xs font-medium uppercase tracking-wider text-muted">Chargement…</div>
      ) : (
        <>
          <ChampionRankingModal open={showRanking} onClose={() => setShowRanking(false)} />
          {/* Champion du jour */}
          {championDays > 0 && (
            <button
              type="button"
              onClick={() => setShowRanking(true)}
              className="relative block w-full overflow-hidden rounded-2xl p-4 text-left shadow-md transition-transform active:scale-[0.99]"
              style={{ background: "linear-gradient(135deg, #723fd1 0%, #6d28d9 55%, #5a1dca 100%)" }}
            >
              <div className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full bg-white/10" />
              <div className="pointer-events-none absolute -bottom-5 right-10 h-20 w-20 rounded-full bg-white/5" />
              <div className="relative flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fde68a" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
                    <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
                    <path d="M4 22h16" />
                    <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
                    <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
                    <path d="M18 2H6v7a6 6 0 0 0 12 0V2z" />
                  </svg>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-white/90">
                    {isOwn ? "Tes trophées Champion du jour" : "Trophées Champion du jour"}
                  </p>
                  <p className="text-[11px] text-white/55">
                    Jours où {isOwn ? "tu as" : displayName + " a"} lu le plus de pages
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-serif text-2xl font-black text-yellow-200">{championDays}</p>
                  <p className="text-[10.5px] font-medium text-white/60">{championDays > 1 ? "jours" : "jour"}</p>
                  <p className="mt-0.5 text-[9.5px] text-white/50">Classement →</p>
                </div>
              </div>
            </button>
          )}

          <ReadingStreak dates={logs.map((l) => l.date)} isOwn={isOwn} logs={logs} books={books} />

          {/* Histogramme des notes */}
          {ratedCount > 0 && (
            <RatingsChart counts={ratingCounts} average={ratingAvg} total={ratedCount} />
          )}

          {isOwn && <PaperStats books={books} onPick={pick} />}

          {/* Pages / mois */}
          {totalPages > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="font-serif text-lg font-medium text-ink">Pages lues en {now.getFullYear()}</h2>
              <ObjectiveChart
                title=""
                type="area"
                data={chartData}
                objective={null}
                unit="p."
                color={VIOLET}
                lightColor={VIOLET_LT}
                currentMonth={now.getMonth()}
              />
            </section>
          )}

          {/* Stats avancées */}
          {completed.length >= 3 && (
            <>
              <GenreBreakdown books={books} onPick={pick} />
              <FictionDonut books={books} onPick={pick} />
              {isOwn && <SupportStats books={books} onPick={pick} />}
              <PageCountHistogram books={books} onPick={pick} />
              <AuthorDeepDive books={books} onPick={pick} />
              <CriticalDivergence books={books} onPick={pick} />
              <PublicationTimeline books={books} onPick={pick} />
            </>
          )}

          {totalPages === 0 && completed.length === 0 && (
            <div className="rounded-2xl border border-dashed border-line bg-card p-8 text-center">
              <p className="font-serif text-base text-ink">Pas encore de statistiques.</p>
              <p className="mt-1 text-sm text-muted">Les graphiques apparaissent dès les premières lectures.</p>
            </div>
          )}
        </>
      )}
      <BookSheet sheet={sheet} onClose={() => setSheet(null)} linkable={isOwn} />
    </div>
  );
}
