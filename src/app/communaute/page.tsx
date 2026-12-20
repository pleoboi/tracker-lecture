"use client";

import { useRef, useState, useEffect, useCallback, useMemo } from "react";
import { canonicalBook } from "@/lib/canonicalBook";
import { titleLike } from "@/lib/bookMatch";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth-context";
import { notifyUser } from "../../lib/push.client";
import type { BookClub, BookClubMember, BookClubInvite } from "../../lib/bookclubs";
import { clubThemeVar } from "../../lib/bookclubs";
import { Cover, AvatarImg } from "../../components/ui";
import AddToLibraryModal, { type BookRef } from "../../components/AddToLibraryModal";
import { searchBooks } from "../../lib/googleBooks";
import type { Book } from "../../lib/types";
import { tagBookSeries } from "../../lib/seriesTag";
import { GENRES } from "../../components/BibliothequeView";
import { loadCatalog, mostRead, topRated, sagas, topAuthors, shortReads, longReads, recentlyAdded, becauseYouRead, myTopGenres, inGenre, authorPhotos, type CatalogBook } from "../../lib/explore";
import { Row, RowSkeleton, BookTile, RankTile, SagaTile, AuthorTile, Scroller, TILE_TITLE } from "../../components/explore/ExploreUI";
import ExploreSearch from "../../components/explore/ExploreSearch";

const GENRE_SET = new Set(GENRES);
/** Les mangas ont leur propre espace : jamais proposés dans Explorer. */
const MANGA_RE = /\bmanga|manhwa|manhua|webtoon/i;

interface ActivityItem {
  key: string;
  type: "completed" | "reading";
  bookId: number;
  title: string;
  coverUrl: string | null;
  userName: string;
  userAvatar: string | null;
  date: string;
}

interface LeaderEntry {
  userId: string;
  name: string;
  avatarUrl: string | null;
  score: number;
}

interface RecoItem {
  id: string;
  fromName: string;
  fromAvatar: string | null;
  title: string;
  author: string;
  coverUrl: string | null;
  message: string | null;
}

interface InviteWithClub extends BookClubInvite {
  club: BookClub;
  inviterName: string;
}

// ── Prochaines lectures suggérées — personnalisation par genre/auteur préféré ──
const GENRE_TO_QUERY: Record<string, string> = {
  "Roman": "literary fiction bestseller", "Fiction": "fiction novel", "Non-Fiction": "nonfiction",
  "Classique": "classic literature", "Nouvelle": "short stories novella",
  "Thriller": "thriller suspense crime", "Policier": "detective mystery crime", "Crime": "crime true crime",
  "Mystère": "mystery suspense", "Science-Fiction": "science fiction", "Fantasy": "fantasy magic",
  "Biographie": "biography autobiography", "Témoignage": "memoir true story", "Histoire": "history historical",
  "Essai": "essays nonfiction", "Poésie": "poetry", "BD / Roman graphique": "graphic novel comics",
  "Manga": "manga japanese", "Comics": "comics superhero graphic",
  "Développement personnel": "self-help personal development", "Science": "popular science",
  "Psychologie": "psychology", "Philosophie": "philosophy", "Aventure": "adventure", "Romance": "romance",
  "Humour": "humor comedy satire", "Jeunesse": "young adult fiction", "Économie": "economics business",
  "Sciences humaines": "sociology anthropology", "Sciences politiques": "political history",
  "Sport": "sports biography", "Cinéma": "cinema film movies", "Musique": "music biography",
  "Drame": "drama literary fiction", "Suspense": "suspense psychological thriller", "Théâtre": "theater plays drama",
  "Thriller psychologique": "psychological thriller", "Dystopie": "dystopian fiction", "Young Adult": "young adult fiction",
  "LGBTQ+": "lgbtq fiction", "Littérature contemporaine": "contemporary literary fiction",
};

interface NextReadItem {
  key: string;
  title: string;
  author: string;
  coverUrl: string | null;
  genre: string | null;
  year: number | null;
  summary: string | null;
  source: "community" | "external";
  peerCount?: number;
  bookId?: number;
}

const ARTICLES = new Set(["le", "la", "les", "l", "un", "une", "des", "du", "de", "the", "a", "an"]);

function dedupeKey(b: { title: string; author: string | null }) {
  return `${b.title.toLowerCase().trim()}__${(b.author || "").toLowerCase().trim()}`;
}

function fuzzyKey(title: string, author: string): string {
  const surname = (author || "").toLowerCase().replace(/,/g, " ").split(/\s+/).filter(Boolean).pop() ?? "";
  const normTitle = title
    .toLowerCase()
    .replace(/[''"""«»\-—–:,!?.()[\]]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !ARTICLES.has(w))
    .slice(0, 4)
    .join(" ");
  return `${surname}_${normTitle}`;
}

function ClubCard({ club, badge, href }: { club: BookClub; badge?: string; href: string }) {
  return (
    <Link
      href={href}
      className="flex flex-col overflow-hidden rounded-2xl border border-line bg-card transition-transform active:scale-[0.98]"
    >
      <div
        className="flex aspect-[4/3] w-full items-center justify-center"
        style={{ backgroundColor: club.cover_url ? undefined : `color-mix(in srgb, ${clubThemeVar(club.theme_color)} 22%, transparent)` }}
      >
        {club.cover_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={club.cover_url} alt={club.name} className="h-full w-full object-cover" />
        ) : (
          <span className="font-serif text-2xl font-black" style={{ color: clubThemeVar(club.theme_color) }}>
            {club.name[0]?.toUpperCase()}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1 p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate font-serif text-[14px] font-bold text-ink">{club.name}</p>
          {badge && (
            <span className="shrink-0 rounded-full bg-violet-soft px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-violet-deep">
              {badge}
            </span>
          )}
        </div>
        <p className="text-[11px] text-muted">
          {club.member_count} membre{club.member_count > 1 ? "s" : ""}
          {club.genres.length > 0 && ` · ${club.genres.slice(0, 2).join(", ")}`}
        </p>
      </div>
    </Link>
  );
}

/** Rangée « En ce moment dans le rayon X ». */
function GenreRow({ genre, catalog }: { genre: string; catalog: CatalogBook[] }) {
  const list = inGenre(catalog, genre, 15);
  if (list.length < 3) return null;
  return (
    <Row kicker="En ce moment dans le rayon" title={genre} href={`/communaute/parcourir?par=genre&genre=${encodeURIComponent(genre)}`}>
      {list.map((b) => <BookTile key={b.key} b={b} meta={b.ratingCount ? "rating" : "author"} />)}
    </Row>
  );
}

export default function CommunautePage() {
  const { user } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [myClubs, setMyClubs] = useState<(BookClub & { role: BookClubMember["role"] })[]>([]);
  const [discoverClubs, setDiscoverClubs] = useState<BookClub[]>([]);
  const [invites, setInvites] = useState<InviteWithClub[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [catalog, setCatalog] = useState<CatalogBook[] | null>(null);
  const [seedId, setSeedId] = useState<number | null>(null);
  const [photos, setPhotos] = useState<Map<string, string>>(new Map());

  const [activity, setActivity] = useState<ActivityItem[] | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderEntry[] | null>(null);
  const [leaderboardPeriod, setLeaderboardPeriod] = useState<"month" | "year">("month");
  const [leaderboardMetric, setLeaderboardMetric] = useState<"pages" | "books">("pages");
  const [recos, setRecos] = useState<RecoItem[] | null>(null);
  const [addReco, setAddReco] = useState<{ id: string; ref: BookRef } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [nextReads, setNextReads] = useState<NextReadItem[] | null>(null);
  const [selectedNextRead, setSelectedNextRead] = useState<NextReadItem | null>(null);
  const [addNextRead, setAddNextRead] = useState<BookRef | null>(null);

  const loadedOnce = useRef(false);
  const load = useCallback(async () => {
    if (!user?.id) return;
    if (!loadedOnce.current) setLoading(true);

    const { data: memberships } = await supabase
      .from("book_club_members")
      .select("club_id, role")
      .eq("user_id", user.id);
    const myRows = (memberships ?? []) as { club_id: string; role: BookClubMember["role"] }[];
    const myClubIds = myRows.map((r) => r.club_id);
    const roleByClub = new Map(myRows.map((r) => [r.club_id, r.role]));

    const [{ data: mine }, { data: discover }, { data: pendingInvites }] = await Promise.all([
      myClubIds.length
        ? supabase.from("book_clubs").select("*").in("id", myClubIds).order("last_activity_at", { ascending: false })
        : Promise.resolve({ data: [] as BookClub[] }),
      supabase
        .from("book_clubs")
        .select("*")
        .eq("is_public", true)
        .order("member_count", { ascending: false })
        .order("last_activity_at", { ascending: false })
        .limit(24),
      supabase
        .from("book_club_invites")
        .select("*, club:book_clubs(*)")
        .eq("invited_user_id", user.id)
        .eq("status", "pending"),
    ]);

    setMyClubs(((mine ?? []) as BookClub[]).map((c) => ({ ...c, role: roleByClub.get(c.id) ?? "member" })));
    setDiscoverClubs(((discover ?? []) as BookClub[]).filter((c) => !myClubIds.includes(c.id)));

    const inviteRows = (pendingInvites ?? []) as (BookClubInvite & { club: BookClub })[];
    if (inviteRows.length) {
      const inviterIds = [...new Set(inviteRows.map((i) => i.invited_by).filter(Boolean))] as string[];
      const { data: profiles } = inviterIds.length
        ? await supabase.from("user_profiles").select("id, display_name").in("id", inviterIds)
        : { data: [] };
      const nameById = new Map(((profiles ?? []) as { id: string; display_name: string }[]).map((p) => [p.id, p.display_name]));
      setInvites(inviteRows.map((i) => ({ ...i, inviterName: nameById.get(i.invited_by ?? "") ?? "Un membre" })));
    } else {
      setInvites([]);
    }

    loadedOnce.current = true;
    setLoading(false);

    // Activité de lecture des membres suivis.
    const { data: follows } = await supabase.from("user_follows").select("following_id").eq("follower_id", user.id);
    const followingIds = ((follows ?? []) as { following_id: string }[]).map((f) => f.following_id);
    if (followingIds.length) {
      const [{ data: completed }, { data: reading }] = await Promise.all([
        supabase
          .from("books")
          .select("id, title, cover_url, user_id, date_read")
          .in("user_id", followingIds)
          .eq("status", "completed")
          .not("date_read", "is", null)
          .order("date_read", { ascending: false })
          .limit(15),
        supabase
          .from("books")
          .select("id, title, cover_url, user_id, date_started")
          .in("user_id", followingIds)
          .eq("status", "reading")
          .not("date_started", "is", null)
          .order("date_started", { ascending: false })
          .limit(15),
      ]);
      type Raw = { id: number; title: string; cover_url: string | null; user_id: string; date_read?: string; date_started?: string };
      const merged = [
        ...((completed ?? []) as Raw[]).map((b) => ({ ...b, type: "completed" as const, date: b.date_read! })),
        ...((reading ?? []) as Raw[]).map((b) => ({ ...b, type: "reading" as const, date: b.date_started! })),
      ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);

      const activityUserIds = [...new Set(merged.map((m) => m.user_id))];
      const { data: actProfiles } = activityUserIds.length
        ? await supabase.from("user_profiles").select("id, display_name, avatar_url").in("id", activityUserIds)
        : { data: [] };
      const actMap = new Map(((actProfiles ?? []) as { id: string; display_name: string; avatar_url: string | null }[]).map((p) => [p.id, p]));

      setActivity(
        merged.map((m) => ({
          key: `${m.type}-${m.id}`,
          type: m.type,
          bookId: m.id,
          title: m.title,
          coverUrl: m.cover_url,
          userName: actMap.get(m.user_id)?.display_name ?? "Membre",
          userAvatar: actMap.get(m.user_id)?.avatar_url ?? null,
          date: m.date,
        }))
      );
    } else {
      setActivity([]);
    }

    // Recommandations reçues d'autres membres.
    const { data: recoRows } = await supabase
      .from("book_recommendations")
      .select("id, from_user_id, book_title, book_author, book_cover, message")
      .eq("to_user_id", user.id)
      .order("created_at", { ascending: false });
    const recoList = (recoRows ?? []) as {
      id: string; from_user_id: string; book_title: string; book_author: string; book_cover: string | null; message: string | null;
    }[];
    if (recoList.length) {
      const senderIds = [...new Set(recoList.map((r) => r.from_user_id))];
      const { data: senderProfiles } = await supabase.from("user_profiles").select("id, display_name, avatar_url").in("id", senderIds);
      const senderMap = new Map(((senderProfiles ?? []) as { id: string; display_name: string; avatar_url: string | null }[]).map((p) => [p.id, p]));
      setRecos(
        recoList.map((r) => ({
          id: r.id,
          fromName: senderMap.get(r.from_user_id)?.display_name ?? "Un membre",
          fromAvatar: senderMap.get(r.from_user_id)?.avatar_url ?? null,
          title: r.book_title,
          author: r.book_author,
          coverUrl: r.book_cover,
          message: r.message,
        }))
      );
    } else {
      setRecos([]);
    }
  }, [user]);

  const handleDismissReco = async (id: string) => {
    await supabase.from("book_recommendations").delete().eq("id", id);
    setRecos((prev) => (prev ?? []).filter((r) => r.id !== id));
  };

  const openAddReco = (reco: RecoItem) => {
    setAddReco({ id: reco.id, ref: { title: reco.title, author: reco.author, pages: 0, cover_url: reco.coverUrl } });
  };

  // Prochaines lectures suggérées — profil de goût pondéré par tes notes (tes
  // 3 genres et 2 auteurs préférés, en excluant ce que tu notes en moyenne
  // <3), d'abord croisé avec ce que des lecteurs aux goûts proches ont aimé
  // sur Swena, complété seulement si besoin par Open Library/Google Books —
  // sans remplissage aléatoire. Calculé une fois par visite.
  useEffect(() => {
    if (!user?.id || nextReads !== null) return;
    (async () => {
      const { data: myBooksData } = await supabase.from("books").select("*").eq("user_id", user.id);
      const myBooks = (myBooksData ?? []) as Book[];
      if (!myBooks.length) { setNextReads([]); return; }

      const existingExact = new Set(myBooks.map((b) => dedupeKey(b)));
      const existingFuzzy = new Set(myBooks.map((b) => fuzzyKey(b.title, b.author || "")));

      // Profil pondéré par tes notes — les livres non notés n'influencent pas le goût.
      // On classe par NOTE MOYENNE (force du goût), pas par nombre de livres :
      // "Fiction"/"Roman" apparaissent sur presque tout ton étagère et n'ont
      // donc aucun pouvoir discriminant, même s'ils cumulent le plus de points.
      const genreRatingSum = new Map<string, number>();
      const genreRatingCount = new Map<string, number>();
      const authorRatingSum = new Map<string, number>();
      const authorRatingCount = new Map<string, number>();
      let ratedCount = 0;
      for (const b of myBooks) {
        const rating = b.rating || 0;
        if (rating <= 0) continue;
        ratedCount++;
        if (b.genre) {
          for (const g of b.genre.split(",").map((s) => s.trim()).filter((g) => GENRE_SET.has(g) && g !== "Manga")) {
            genreRatingSum.set(g, (genreRatingSum.get(g) || 0) + rating);
            genreRatingCount.set(g, (genreRatingCount.get(g) || 0) + 1);
          }
        }
        if (b.author) {
          authorRatingSum.set(b.author, (authorRatingSum.get(b.author) || 0) + rating);
          authorRatingCount.set(b.author, (authorRatingCount.get(b.author) || 0) + 1);
        }
      }

      // Seuil minimum pour ignorer les flukes (un seul livre à 5★ ne fait pas un genre préféré).
      const minGenreCount = Math.max(5, Math.round(ratedCount * 0.02));
      let topGenres = [...genreRatingCount.keys()]
        .filter((g) => genreRatingCount.get(g)! >= minGenreCount)
        .map((g) => [g, genreRatingSum.get(g)! / genreRatingCount.get(g)!] as const)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([g]) => g);
      let topAuthors = [...authorRatingCount.keys()]
        .filter((a) => authorRatingCount.get(a)! >= 2)
        .map((a) => [a, authorRatingSum.get(a)! / authorRatingCount.get(a)!] as const)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([a]) => a);

      // Repli si rien n'est encore noté : fréquence brute sur tes derniers ajouts.
      if (!topGenres.length && !topAuthors.length) {
        const genreFreq = new Map<string, number>();
        const authorFreq = new Map<string, number>();
        myBooks.slice(0, 8).forEach((b) => {
          b.genre?.split(",").map((s) => s.trim()).filter(Boolean).forEach((g) => genreFreq.set(g, (genreFreq.get(g) || 0) + 1));
          if (b.author) authorFreq.set(b.author, (authorFreq.get(b.author) || 0) + 1);
        });
        topGenres = [...genreFreq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g]) => g);
        topAuthors = [...authorFreq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([a]) => a);
      }
      if (!topGenres.length && !topAuthors.length) { setNextReads([]); return; }

      const genreSet = new Set(topGenres);
      const authorSet = new Set(topAuthors);
      const picked = new Map<string, NextReadItem>();

      // 1) Livres déjà sur Swena, bien notés par des lecteurs aux goûts proches des tiens.
      const { data: peerBooksData } = await supabase
        .from("books")
        .select("id, title, author, cover_url, genre, published_year, summary, rating, user_id")
        .neq("user_id", user.id)
        .gte("rating", 4)
        .limit(500);
      type PeerBook = { id: number; title: string; author: string; cover_url: string | null; genre: string | null; published_year: number | null; summary: string | null; rating: number; user_id: string };
      const peerGrouped = new Map<string, { item: NextReadItem; raters: Set<string>; ratingSum: number; ratingCount: number }>();
      for (const b of (peerBooksData ?? []) as PeerBook[]) {
        if (MANGA_RE.test(b.genre ?? "")) continue;
        const bookGenres = (b.genre || "").split(",").map((s) => s.trim());
        const genreMatch = bookGenres.some((g) => genreSet.has(g));
        const authorMatch = b.author ? authorSet.has(b.author) : false;
        if (!genreMatch && !authorMatch) continue;
        const eKey = dedupeKey(b);
        const fKey = fuzzyKey(b.title, b.author || "");
        if (existingExact.has(eKey) || existingFuzzy.has(fKey)) continue;
        const entry = peerGrouped.get(eKey) ?? {
          item: { key: eKey, title: b.title, author: b.author, coverUrl: b.cover_url, genre: b.genre, year: b.published_year, summary: b.summary, source: "community" as const, bookId: b.id },
          raters: new Set<string>(), ratingSum: 0, ratingCount: 0,
        };
        entry.raters.add(b.user_id);
        entry.ratingSum += b.rating;
        entry.ratingCount += 1;
        peerGrouped.set(eKey, entry);
      }
      [...peerGrouped.values()]
        .sort((a, b) => b.raters.size - a.raters.size || b.ratingSum / b.ratingCount - a.ratingSum / a.ratingCount)
        .slice(0, 8)
        .forEach((e) => picked.set(e.item.key, { ...e.item, peerCount: e.raters.size }));

      // 2) Complète via recherche externe seulement si la communauté ne suffit pas.
      if (picked.size < 8) {
        const queries: string[] = [
          ...topGenres.map((g) => GENRE_TO_QUERY[g] || g),
          ...topAuthors.map((a) => `inauthor:"${a.split(" ").pop() || a}"`),
        ];
        try {
          const results = await Promise.allSettled(queries.map((q) => searchBooks(q)));
          results.forEach((r) => {
            if (r.status !== "fulfilled") return;
            let taken = 0;
            for (const s of r.value) {
              if (picked.size >= 8 || taken >= 2) break;
              const eKey = dedupeKey({ title: s.title, author: s.author });
              const fKey = fuzzyKey(s.title, s.author);
              if (picked.has(eKey) || existingExact.has(eKey) || existingFuzzy.has(fKey) || !s.coverUrl || MANGA_RE.test(s.genre ?? "")) continue;
              picked.set(eKey, { key: eKey, title: s.title, author: s.author, coverUrl: s.coverUrl, genre: s.genre, year: s.year, summary: s.summary, source: "external" });
              taken++;
            }
          });
        } catch { /* la recherche externe n'est qu'un complément, pas bloquant */ }
      }

      setNextReads([...picked.values()]);
    })();
  }, [user, nextReads]);

  const quickAddNextRead = async (s: NextReadItem, status: "to-read" | "completed") => {
    if (!user?.id) return;
    const { data: existing } = await supabase.from("books").select("id").eq("user_id", user.id).ilike("title", titleLike(s.title)).limit(1);
    if (existing && existing.length) {
      setToast("Ce livre est déjà dans ta bibliothèque.");
      setTimeout(() => setToast(null), 3000);
      return;
    }
    const { data: added, error } = await supabase.from("books").insert({
      title: s.title, author: s.author || "Auteur inconnu", pages: 0, progress: 0, status,
      cover_url: s.coverUrl ?? null, genre: s.genre ?? null, published_year: s.year ?? null,
      summary: s.summary ?? null, rating: 0, user_id: user.id,
    }).select("id").single();
    if (!error) {
      if (added) void tagBookSeries(added.id, s.title, s.author);
      setNextReads((prev) => (prev ?? []).filter((r) => r.key !== s.key));
      setSelectedNextRead(null);
      setToast(status === "to-read" ? `« ${s.title} » ajouté à ta liste Envie de lire.` : `« ${s.title} » ajouté à tes livres terminés.`);
      setTimeout(() => setToast(null), 3500);
    }
  };

  useEffect(() => { load(); }, [load]);

  // Catalogue de la communauté + dernier livre terminé (pour « Parce que tu as terminé… »)
  useEffect(() => {
    if (!user?.id) return;
    let alive = true;
    void loadCatalog(user.id).then((c) => { if (alive) setCatalog(c); });
    void supabase.from("books").select("id").eq("user_id", user.id).eq("status", "completed").not("date_read", "is", null)
      .order("date_read", { ascending: false }).limit(1)
      .then(({ data }) => { if (alive) setSeedId((data?.[0] as { id: number } | undefined)?.id ?? null); });
    return () => { alive = false; };
  }, [user]);

  const seed = useMemo(() => catalog?.find((b) => b.id === seedId) ?? null, [catalog, seedId]);
  const because = useMemo(() => (catalog && seed ? becauseYouRead(catalog, seed) : []), [catalog, seed]);
  const top = useMemo(() => (catalog ? mostRead(catalog) : []), [catalog]);
  const rated = useMemo(() => (catalog ? topRated(catalog) : []), [catalog]);
  const sagaList = useMemo(() => (catalog ? sagas(catalog) : []), [catalog]);
  const authors = useMemo(() => (catalog ? topAuthors(catalog) : []), [catalog]);
  const short = useMemo(() => (catalog ? shortReads(catalog) : []), [catalog]);
  const long = useMemo(() => (catalog ? longReads(catalog) : []), [catalog]);
  const recent = useMemo(() => (catalog ? recentlyAdded(catalog) : []), [catalog]);
  const genreRows = useMemo(() => (catalog ? myTopGenres(catalog, 3) : []), [catalog]);

  // Photos des auteurs du moment (fiches créées au besoin, 4 au plus par visite)
  useEffect(() => {
    if (!authors.length) return;
    let alive = true;
    void authorPhotos(authors.map((a) => a.name), 4).then((m) => { if (alive) setPhotos(m); });
    return () => { alive = false; };
  }, [authors]);

  // Classement — pages ou livres lus, sur le mois ou l'année en cours.
  useEffect(() => {
    if (!user?.id) return;
    setLeaderboard(null);
    (async () => {
      const now = new Date();
      const since = leaderboardPeriod === "year"
        ? `${now.getFullYear()}-01-01`
        : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;

      const scoreMap = new Map<string, number>();
      if (leaderboardMetric === "pages") {
        const { data: logs } = await supabase.from("reading_logs").select("user_id, pages_read").gte("date", since);
        for (const l of (logs ?? []) as { user_id: string; pages_read: number }[]) {
          scoreMap.set(l.user_id, (scoreMap.get(l.user_id) ?? 0) + (l.pages_read || 0));
        }
      } else {
        const { data: rows } = await supabase
          .from("books")
          .select("user_id")
          .eq("status", "completed")
          .gte("date_read", since);
        for (const r of (rows ?? []) as { user_id: string }[]) {
          scoreMap.set(r.user_id, (scoreMap.get(r.user_id) ?? 0) + 1);
        }
      }
      const rankedIds = [...scoreMap.keys()];
      const { data: rankProfiles } = rankedIds.length
        ? await supabase.from("user_profiles").select("id, display_name, avatar_url").in("id", rankedIds)
        : { data: [] };
      setLeaderboard(
        ((rankProfiles ?? []) as { id: string; display_name: string; avatar_url: string | null }[])
          .map((p) => ({ userId: p.id, name: p.display_name, avatarUrl: p.avatar_url, score: scoreMap.get(p.id) ?? 0 }))
          .filter((e) => e.score > 0)
          .sort((a, b) => b.score - a.score)
      );
    })();
  }, [user, leaderboardPeriod, leaderboardMetric]);

  const handleAcceptInvite = async (invite: InviteWithClub) => {
    if (!user?.id) return;
    await supabase.from("book_club_members").insert({ club_id: invite.club_id, user_id: user.id, role: "member" });
    await supabase.from("book_club_invites").delete().eq("id", invite.id);
    load();
  };
  const handleDeclineInvite = async (invite: InviteWithClub) => {
    await supabase.from("book_club_invites").delete().eq("id", invite.id);
    load();
  };

  const handleJoinPublic = async (club: BookClub) => {
    if (!user?.id) return;
    await supabase.from("book_club_members").insert({ club_id: club.id, user_id: user.id, role: "member" });
    if (club.created_by !== user.id) {
      const senderName = user?.user_metadata?.display_name || user?.email?.split("@")[0] || "";
      notifyUser(club.created_by, "Swena", `${senderName} a rejoint ton club «${club.name}»`, `/communaute/clubs/${club.id}`, "clubs");
    }
    load();
  };

  return (
    <div className="animate-fadeIn flex flex-col gap-7 pb-10 pt-4">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-black text-ink">Explorer</h1>
          <p className="mt-0.5 text-[14px] font-medium text-ink-2">Des livres, des lecteurs, des clubs.</p>
        </div>
      </header>

      {/* Barre de recherche : ouvre la recherche plein écran */}
      <button
        onClick={() => setSearchOpen(true)}
        className="-mt-3 flex w-full items-center gap-2.5 rounded-2xl border border-line bg-input px-3.5 py-3 text-left text-[14.5px] text-muted transition-colors hover:border-violet"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4 shrink-0" aria-hidden>
          <circle cx="11" cy="11" r="7" /><path strokeLinecap="round" d="m20 20-3.5-3.5" />
        </svg>
        Livres, auteurs, membres, book clubs…
      </button>

      {invites.length > 0 && (
        <section className="-mt-2 flex flex-col gap-2">
          {invites.map((inv) => (
            <div key={inv.id} className="flex items-center gap-3 rounded-2xl border border-violet/40 bg-violet-soft p-3">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-serif text-base font-black"
                style={{ backgroundColor: `color-mix(in srgb, ${clubThemeVar(inv.club.theme_color)} 30%, transparent)`, color: clubThemeVar(inv.club.theme_color) }}
              >
                {inv.club.name[0]?.toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-ink">{inv.club.name}</p>
                <p className="text-[11px] text-muted">Invitation de {inv.inviterName}</p>
              </div>
              <button onClick={() => handleAcceptInvite(inv)} className="shrink-0 rounded-xl bg-violet px-3.5 py-2 text-[12px] font-bold text-cream transition-transform active:scale-95">Accepter</button>
              <button onClick={() => handleDeclineInvite(inv)} className="shrink-0 rounded-xl border border-line bg-card px-3.5 py-2 text-[12px] font-medium text-muted transition-transform active:scale-95">Décliner</button>
            </div>
          ))}
        </section>
      )}

      {/* Parce que tu as terminé… : mis en avant */}
      {seed && because.length > 0 && (
        <section className="-mx-5 overflow-hidden px-5 py-5 md:mx-0 md:rounded-3xl md:px-6" style={{ background: "linear-gradient(160deg, color-mix(in srgb, var(--color-violet) 22%, var(--color-card)) 0%, var(--color-card) 70%)" }}>
          <p className="text-[11.5px] font-bold uppercase tracking-wider text-violet-deep">Parce que tu as terminé {seed.title}</p>
          <h2 className="mt-1 font-serif text-[22px] font-bold leading-tight text-ink">Tu aimeras peut-être</h2>
          <div className="mt-3">
            <Scroller>{because.map((b) => <BookTile key={b.key} b={b} size="lg" meta="readers" />)}</Scroller>
          </div>
        </section>
      )}

      {recos !== null && recos.length > 0 && (
        <Row kicker="Envoyés par tes amis" title="On te les recommande">
          {recos.map((r) => (
            <div key={r.id} className="flex w-[260px] shrink-0 snap-start gap-3 rounded-2xl border border-line bg-card p-3">
              <div className="h-[84px] w-14 shrink-0 overflow-hidden rounded-md bg-input">
                {r.coverUrl
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={r.coverUrl} alt={r.title} className="h-full w-full object-cover" />
                  : null}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] font-semibold text-ink">{r.title}</p>
                <p className="truncate text-[11px] text-muted">{r.author}</p>
                <div className="mt-1 flex items-center gap-1.5">
                  <AvatarImg url={r.fromAvatar} name={r.fromName} className="h-4 w-4 text-[7px]" />
                  <p className="truncate text-[11px] text-muted">{r.fromName}</p>
                </div>
                {r.message && <p className="mt-0.5 line-clamp-1 text-[11px] italic text-ink-2">« {r.message} »</p>}
                <div className="mt-1.5 flex gap-1.5">
                  <button onClick={() => openAddReco(r)} className="rounded-lg bg-violet px-2.5 py-1 text-[11px] font-semibold text-cream">Ajouter</button>
                  <button onClick={() => handleDismissReco(r.id)} className="rounded-lg border border-line px-2.5 py-1 text-[11px] font-medium text-muted">Ignorer</button>
                </div>
              </div>
            </div>
          ))}
        </Row>
      )}

      {nextReads !== null && nextReads.length > 0 && (
        <Row kicker="D'après tes genres et auteurs préférés" title="Pour toi">
          {nextReads.map((s) => (
            <button
              key={s.key}
              onClick={() => (s.bookId ? router.push(`/livre/${s.bookId}`) : setSelectedNextRead(s))}
              className="w-[112px] shrink-0 snap-start text-left transition-transform active:scale-[0.98] md:w-[128px]"
            >
              <Cover id={s.bookId ?? s.title.length} title={s.title} coverUrl={s.coverUrl} className="aspect-[2/3] w-full" rounded="rounded-lg" />
              <p className={TILE_TITLE}>{s.title}</p>
              <p className="truncate text-[11px] text-muted">
                {s.source === "community" && s.peerCount ? `Aimé par ${s.peerCount} lecteur${s.peerCount > 1 ? "s" : ""}` : s.author}
              </p>
            </button>
          ))}
        </Row>
      )}

      {activity !== null && activity.length > 0 && (
        <Row kicker="Les membres que tu suis" title="Ce que lisent tes amis">
          {activity.map((a) => (
            <Link key={a.key} href={`/livre/${a.bookId}`} className="w-[112px] shrink-0 snap-start transition-transform active:scale-[0.98] md:w-[128px]">
              <div className="relative">
                <Cover id={a.bookId} title={a.title} coverUrl={a.coverUrl} className="aspect-[2/3] w-full" rounded="rounded-lg" />
                <AvatarImg url={a.userAvatar} name={a.userName} className="absolute -bottom-2 left-1.5 h-7 w-7 text-[10px] ring-2 ring-paper" />
              </div>
              <p className={`${TILE_TITLE} !mt-3`}>{a.title}</p>
              <p className="truncate text-[11px] text-muted">{a.userName} · {a.type === "completed" ? "a terminé" : "lit"}</p>
            </Link>
          ))}
        </Row>
      )}

      {!catalog ? (
        <><RowSkeleton /><RowSkeleton /></>
      ) : (
        <>
          {top.length > 0 && (
            <Row kicker="Les livres les plus présents dans les bibliothèques" title="Top 10 sur Swena" href="/communaute/parcourir?par=populaires">
              {top.map((b, i) => <RankTile key={b.key} b={b} rank={i + 1} />)}
            </Row>
          )}

          {sagaList.length > 0 && (
            <Row kicker="Des séries suivies par les membres" title="Sagas à démarrer" href="/communaute/parcourir?par=sagas">
              {sagaList.map((s) => <SagaTile key={`${s.name}|${s.author}`} s={s} />)}
            </Row>
          )}

          {rated.length > 0 && (
            <Row kicker="Note moyenne des membres" title="Les mieux notés" href="/communaute/parcourir?par=mieux-notes">
              {rated.map((b) => <BookTile key={b.key} b={b} meta="rating" />)}
            </Row>
          )}

          {authors.length > 0 && (
            <Row kicker="Les plus lus en ce moment" title="Les auteurs du moment" href="/communaute/parcourir?par=auteurs">
              {authors.map((a) => <AuthorTile key={a.key} a={a} photo={photos.get(a.key)} />)}
            </Row>
          )}

          {genreRows[0] && <GenreRow genre={genreRows[0]} catalog={catalog} />}

          {short.length > 0 && (
            <Row kicker="Court, à finir en une fois" title="Pour une soirée" href="/communaute/parcourir?par=courts">
              {short.map((b) => <BookTile key={b.key} b={b} meta="pages" />)}
            </Row>
          )}

          {genreRows[1] && <GenreRow genre={genreRows[1]} catalog={catalog} />}

          {long.length > 0 && (
            <Row kicker="Des centaines de pages devant toi" title="Des pavés à dévorer" href="/communaute/parcourir?par=paves">
              {long.map((b) => <BookTile key={b.key} b={b} meta="pages" />)}
            </Row>
          )}

          {recent.length > 0 && (
            <Row kicker="Les dernières entrées sur Swena" title="Ajoutés récemment" href="/communaute/parcourir?par=recents">
              {recent.map((b) => <BookTile key={b.key} b={b} />)}
            </Row>
          )}

          {genreRows[2] && <GenreRow genre={genreRows[2]} catalog={catalog} />}
        </>
      )}

      {!loading && (
        <Row kicker="Lire ensemble" title="Book clubs" href="/communaute/parcourir?par=clubs">
          <Link href="/communaute/nouveau" className="flex w-[150px] shrink-0 snap-start flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-violet/50 bg-violet-soft/50 p-4 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-violet text-xl font-bold text-cream">+</span>
            <span className="text-[13px] font-semibold text-violet-deep">Créer un club</span>
          </Link>
          {myClubs.map((c) => (
            <div key={c.id} className="w-[150px] shrink-0 snap-start">
              <ClubCard club={c} badge={c.role === "moderator" ? "Modérateur" : "Membre"} href={`/communaute/clubs/${c.id}`} />
            </div>
          ))}
          {discoverClubs.map((c) => (
            <div key={c.id} className="flex w-[150px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-line bg-card">
              <ClubCard club={c} href={`/communaute/clubs/${c.id}`} />
              <button onClick={() => handleJoinPublic(c)} className="border-t border-line py-2 text-[12.5px] font-bold text-violet-deep active:bg-violet-soft">Rejoindre</button>
            </div>
          ))}
        </Row>
      )}

      {/* Classement — pages ou livres lus, mois ou année */}
      <section className="flex flex-col gap-2.5">
        <div className="flex items-end justify-between gap-2">
          <div>
            <p className="text-[12px] font-medium text-muted">Entre membres</p>
            <h2 className="font-serif text-[20px] font-bold leading-tight text-ink">Classement {leaderboardPeriod === "year" ? "de l'année" : "du mois"}</h2>
          </div>
          <div className="flex gap-1.5">
            <div className="flex overflow-hidden rounded-full border border-line text-[10.5px] font-semibold">
              {(["month", "year"] as const).map((p) => (
                <button key={p} onClick={() => setLeaderboardPeriod(p)} className={`px-2.5 py-1 transition-colors ${leaderboardPeriod === p ? "bg-violet text-cream" : "bg-card text-muted hover:text-ink"}`}>
                  {p === "month" ? "Mois" : "Année"}
                </button>
              ))}
            </div>
            <div className="flex overflow-hidden rounded-full border border-line text-[10.5px] font-semibold">
              {(["pages", "books"] as const).map((m) => (
                <button key={m} onClick={() => setLeaderboardMetric(m)} className={`px-2.5 py-1 transition-colors ${leaderboardMetric === m ? "bg-violet text-cream" : "bg-card text-muted hover:text-ink"}`}>
                  {m === "pages" ? "Pages" : "Livres"}
                </button>
              ))}
            </div>
          </div>
        </div>
        {leaderboard === null ? (
          <p className="px-1 text-[12.5px] text-muted">Chargement…</p>
        ) : leaderboard.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-card p-6 text-center">
            <p className="text-[12.5px] text-muted">
              Personne n&apos;a encore {leaderboardMetric === "pages" ? "enregistré de lecture" : "terminé de livre"} {leaderboardPeriod === "year" ? "cette année" : "ce mois-ci"}.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-line bg-card">
            {leaderboard.slice(0, 5).map((e, i) => {
              const isMe = e.userId === user?.id;
              return (
                <Link key={e.userId} href={`/membre/${e.userId}`} className={`flex items-center gap-3 px-3.5 py-2.5 ${isMe ? "bg-violet-soft" : ""}`}>
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center text-[12px] font-bold text-muted">{i + 1}</span>
                  <AvatarImg url={e.avatarUrl} name={e.name} className="h-8 w-8 shrink-0 text-xs" />
                  <p className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink">
                    {e.name}{isMe && <span className="ml-1.5 text-[10.5px] font-normal text-violet-deep">(toi)</span>}
                  </p>
                  <p className="shrink-0 text-[12.5px] font-bold text-ink">
                    {e.score.toLocaleString("fr-FR")}{" "}
                    <span className="text-[9.5px] font-medium uppercase tracking-wide text-muted">{leaderboardMetric === "pages" ? "pages" : e.score > 1 ? "livres" : "livre"}</span>
                  </p>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {searchOpen && (
        <ExploreSearch
          catalog={catalog}
          onClose={() => setSearchOpen(false)}
          onExternal={(b) => { setSearchOpen(false); setSelectedNextRead({ ...b, source: "external" }); }}
        />
      )}

      <AddToLibraryModal
        open={addReco !== null}
        onClose={() => setAddReco(null)}
        book={addReco?.ref ?? null}
        onAdded={(msg) => {
          if (addReco) handleDismissReco(addReco.id);
          setAddReco(null);
          setToast(msg);
          setTimeout(() => setToast(null), 3500);
        }}
      />

      {/* Détail d'une suggestion de prochaine lecture */}
      {selectedNextRead && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 px-4 pt-4 pb-24 [touch-action:none] sm:items-center"
          onClick={() => setSelectedNextRead(null)}
        >
          <div
            className="flex max-h-[85dvh] w-full max-w-md flex-col overflow-y-auto rounded-2xl bg-paper shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h3 className="font-serif text-base font-semibold text-ink">Détails</h3>
              <button
                onClick={() => setSelectedNextRead(null)}
                aria-label="Fermer"
                className="flex h-8 w-8 items-center justify-center rounded-full text-sm text-muted transition-transform active:scale-90"
              >
                ✕
              </button>
            </div>
            <div className="flex flex-col gap-4 px-5 py-4">
              <div className="flex gap-3">
                {selectedNextRead.coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={selectedNextRead.coverUrl} alt={selectedNextRead.title} className="h-28 w-20 shrink-0 rounded-lg object-cover shadow-sm" />
                ) : (
                  <div className="flex h-28 w-20 shrink-0 items-center justify-center rounded-lg bg-violet-soft">
                    <span className="font-serif text-2xl font-black text-violet-deep">{selectedNextRead.title[0]?.toUpperCase()}</span>
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-serif text-lg font-bold leading-tight text-ink">{selectedNextRead.title}</p>
                  <p className="mt-0.5 text-[13px] text-muted">{selectedNextRead.author}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selectedNextRead.source === "community" && selectedNextRead.peerCount && (
                      <span className="rounded-full bg-violet-soft px-2 py-0.5 text-[10.5px] font-semibold text-violet-deep">
                        Aimé par {selectedNextRead.peerCount} lecteur{selectedNextRead.peerCount > 1 ? "s" : ""}
                      </span>
                    )}
                    {selectedNextRead.genre && (
                      <span className="rounded-full border border-line bg-card px-2 py-0.5 text-[10.5px] font-medium text-muted">{selectedNextRead.genre}</span>
                    )}
                    {selectedNextRead.year && (
                      <span className="rounded-full border border-line bg-card px-2 py-0.5 text-[10.5px] font-medium text-muted">{selectedNextRead.year}</span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Résumé</p>
                {selectedNextRead.summary ? (
                  <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink-2">{selectedNextRead.summary}</p>
                ) : (
                  <p className="text-[12.5px] text-muted">Aucun résumé disponible pour ce livre.</p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => quickAddNextRead(selectedNextRead, "completed")}
                  className="flex items-center justify-center gap-1.5 rounded-2xl bg-[#eaf1ea] py-3 text-[13px] font-semibold text-success transition-transform active:scale-[0.98]"
                >
                  Terminé
                </button>
                <button
                  onClick={() => quickAddNextRead(selectedNextRead, "to-read")}
                  className="flex items-center justify-center gap-1.5 rounded-2xl bg-violet-soft py-3 text-[13px] font-semibold text-violet-deep transition-transform active:scale-[0.98]"
                >
                  Envie de lire
                </button>
              </div>
              <button
                onClick={() => {
                  setAddNextRead({
                    title: selectedNextRead.title,
                    author: selectedNextRead.author,
                    pages: 0,
                    cover_url: selectedNextRead.coverUrl,
                    genre: selectedNextRead.genre,
                    published_year: selectedNextRead.year,
                    summary: selectedNextRead.summary,
                  });
                  setSelectedNextRead(null);
                }}
                className="text-[12px] font-medium text-muted underline underline-offset-2"
              >
                Personnaliser l&apos;ajout…
              </button>
            </div>
          </div>
        </div>
      )}

      <AddToLibraryModal
        open={addNextRead !== null}
        onClose={() => setAddNextRead(null)}
        book={addNextRead}
        onAdded={(msg) => {
          setNextReads((prev) => (prev ?? []).filter((r) => !(r.title === addNextRead?.title && r.author === addNextRead?.author)));
          setAddNextRead(null);
          setToast(msg);
          setTimeout(() => setToast(null), 3500);
        }}
      />

      {toast && (
        <div className="fixed bottom-[calc(env(safe-area-inset-bottom)+6.5rem)] left-1/2 z-[70] -translate-x-1/2 rounded-2xl border border-[#a78bfa]/45 bg-[#252131] px-4 py-2.5 text-sm font-medium text-[#fdfbf7] shadow-[0_8px_28px_rgba(0,0,0,0.4)] md:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}
