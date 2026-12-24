"use client";

// Explorer > Parcourir : listes complètes (genre, décennie, plus lus, mieux notés, sagas, auteurs...).
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "../../../lib/supabase";
import { useAuth } from "../../../lib/auth-context";
import { notifyUser } from "../../../lib/push.client";
import { CANONICAL_GENRES } from "../../../lib/genres";
import { Cover } from "../../../components/ui";
import {
  loadCatalog, mostRead, topRated, recentlyAdded, shortReads, longReads, inGenre, sagas, topAuthors, authorPhotos, GENERIC_GENRES,
  type CatalogBook,
} from "../../../lib/explore";
import { BROWSE, BookTile, SagaTile, AuthorTile, Chevron, type BrowseKey } from "../../../components/explore/ExploreUI";
import type { BookClub } from "../../../lib/bookclubs";

type Sort = "populaires" | "notes" | "recents";
const SORTS: { key: Sort; label: string }[] = [
  { key: "populaires", label: "Les plus lus" },
  { key: "notes", label: "Les mieux notés" },
  { key: "recents", label: "Les plus récents" },
];
const GRID = "grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 md:grid-cols-6";

function sortBooks(list: CatalogBook[], sort: Sort) {
  const l = [...list];
  if (sort === "notes") return l.sort((a, b) => (b.ratingCount ? b.ratingAvg : 0) - (a.ratingCount ? a.ratingAvg : 0) || b.ratingCount - a.ratingCount);
  if (sort === "recents") return l.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
  return l.sort((a, b) => b.readers - a.readers || b.ratingAvg - a.ratingAvg);
}

function Pills<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { key: T; label: string }[] }) {
  return (
    <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 no-scrollbar md:mx-0 md:px-0">
      {items.map((it) => (
        <button key={it.key} onClick={() => onChange(it.key)}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${value === it.key ? "bg-violet text-cream" : "bg-card text-ink-2"}`}>
          {it.label}
        </button>
      ))}
    </div>
  );
}

function Grid({ list, meta }: { list: CatalogBook[]; meta?: "readers" | "rating" | "author" | "pages" }) {
  if (!list.length) return <p className="py-10 text-center text-[13px] text-muted">Aucun livre ici pour l&apos;instant.</p>;
  return <div className={GRID}>{list.map((b) => <BookTile key={b.key} b={b} size="fluid" meta={meta} />)}</div>;
}

/** Choix du genre : une carte par genre avec trois couvertures et le nombre de livres. */
function GenrePicker({ catalog }: { catalog: CatalogBook[] }) {
  const genres = CANONICAL_GENRES
    .map((g) => ({ g, books: inGenre(catalog, g, 1000, false) }))
    .filter((x) => x.books.length > 0)
    .sort((a, b) => Number(GENERIC_GENRES.has(a.g)) - Number(GENERIC_GENRES.has(b.g)) || b.books.length - a.books.length);
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
      {genres.map(({ g, books }) => (
        <Link key={g} href={`/communaute/parcourir?par=genre&genre=${encodeURIComponent(g)}`}
          className="group relative flex h-[118px] overflow-hidden rounded-2xl border border-line bg-card p-3 transition-transform active:scale-[0.98]">
          <div className="relative z-[1] flex min-w-0 flex-1 flex-col justify-between">
            <span className="font-serif text-[16px] font-bold leading-tight text-ink">{g}</span>
            <span className="text-[11.5px] text-muted">{books.length} livre{books.length > 1 ? "s" : ""}</span>
          </div>
          <div className="pointer-events-none absolute -right-3 bottom-[-18px] flex">
            {books.slice(0, 3).map((b, i) => (
              <div key={b.key} className="w-[46px] shadow-md" style={{ transform: `rotate(${(i - 1) * 7}deg) translateY(${i === 1 ? -6 : 0}px)`, marginLeft: i ? -16 : 0 }}>
                <Cover id={b.id} title={b.title} coverUrl={b.cover} className="aspect-[2/3] w-full" rounded="rounded-[4px]" />
              </div>
            ))}
          </div>
        </Link>
      ))}
    </div>
  );
}

function Clubs() {
  const { user } = useAuth();
  const [clubs, setClubs] = useState<BookClub[] | null>(null);
  const [mine, setMine] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!user?.id) return;
    void Promise.all([
      supabase.from("book_clubs").select("*").eq("is_public", true).order("member_count", { ascending: false }).limit(100),
      supabase.from("book_club_members").select("club_id").eq("user_id", user.id),
    ]).then(([{ data: c }, { data: m }]) => {
      setClubs((c ?? []) as BookClub[]);
      setMine(new Set(((m ?? []) as { club_id: string }[]).map((x) => x.club_id)));
    });
  }, [user]);
  const join = async (club: BookClub) => {
    if (!user?.id) return;
    await supabase.from("book_club_members").insert({ club_id: club.id, user_id: user.id, role: "member" });
    if (club.created_by !== user.id) {
      const name = user.user_metadata?.display_name || user.email?.split("@")[0] || "";
      notifyUser(club.created_by, "Swena", `${name} a rejoint ton club «${club.name}»`, `/communaute/clubs/${club.id}`, "clubs");
    }
    setMine(new Set([...mine, club.id]));
  };
  if (!clubs) return <p className="py-10 text-center text-[13px] text-muted">Chargement…</p>;
  return (
    <div className="flex flex-col gap-2">
      <Link href="/communaute/nouveau" className="rounded-2xl border border-dashed border-violet/50 bg-violet-soft/50 px-4 py-3 text-center text-[13.5px] font-semibold text-violet-deep">
        Créer un book club
      </Link>
      {clubs.length === 0 && <p className="py-8 text-center text-[13px] text-muted">Aucun club public pour l&apos;instant.</p>}
      {clubs.map((c) => (
        <div key={c.id} className="flex items-center gap-3 rounded-2xl border border-line bg-card p-3">
          <Link href={`/communaute/clubs/${c.id}`} className="flex min-w-0 flex-1 items-center gap-3">
            {c.cover_url
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={c.cover_url} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" />
              : <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-violet-soft font-serif text-lg font-black text-violet-deep">{c.name[0]?.toUpperCase()}</span>}
            <span className="min-w-0">
              <span className="block truncate text-[14px] font-semibold text-ink">{c.name}</span>
              <span className="block truncate text-[11.5px] text-muted">{c.member_count} membre{c.member_count > 1 ? "s" : ""}{c.genres.length ? ` · ${c.genres.slice(0, 3).join(", ")}` : ""}</span>
            </span>
          </Link>
          {mine.has(c.id)
            ? <span className="shrink-0 text-[12px] font-semibold text-muted">Membre</span>
            : <button onClick={() => join(c)} className="shrink-0 rounded-xl bg-violet px-3 py-1.5 text-[12px] font-bold text-cream">Rejoindre</button>}
        </div>
      ))}
    </div>
  );
}

function Parcourir() {
  const { user } = useAuth();
  const sp = useSearchParams();
  const router = useRouter();
  const par = (sp.get("par") ?? "") as BrowseKey | "clubs" | "";
  const genre = sp.get("genre");
  const [catalog, setCatalog] = useState<CatalogBook[] | null>(null);
  const [sort, setSort] = useState<Sort>("populaires");
  const [decade, setDecade] = useState<number | null>(null);
  const [photos, setPhotos] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    if (!user?.id) return;
    let alive = true;
    void loadCatalog(user.id).then((c) => { if (alive) setCatalog(c); });
    return () => { alive = false; };
  }, [user]);

  const authors = useMemo(() => (catalog && par === "auteurs" ? topAuthors(catalog, 60) : []), [catalog, par]);
  useEffect(() => {
    if (!authors.length) return;
    let alive = true;
    void authorPhotos(authors.map((a) => a.name), 6).then((m) => { if (alive) setPhotos(m); });
    return () => { alive = false; };
  }, [authors]);

  const decades = useMemo(() => {
    if (!catalog) return [];
    const set = new Set(catalog.filter((b) => b.year && b.year > 1000 && b.cover).map((b) => Math.floor(b.year! / 10) * 10));
    return [...set].sort((a, b) => b - a);
  }, [catalog]);
  const activeDecade = decade ?? decades[0] ?? null;

  const meta = BROWSE.find((b) => b.par === par);
  const title = par === "genre" && genre ? genre : par === "clubs" ? "Book clubs" : meta?.label ?? "Parcourir";
  const hint = par === "genre" && genre ? "Livres de ce genre sur Swena" : par === "clubs" ? "Clubs publics de Swena" : meta?.hint;

  let body: React.ReactNode = null;
  if (par === "clubs") body = <Clubs />;
  else if (!catalog) body = <p className="py-10 text-center text-[13px] text-muted">Chargement…</p>;
  else if (par === "genre" && !genre) body = <GenrePicker catalog={catalog} />;
  else if (par === "genre" && genre) body = (
    <>
      <Pills value={sort} onChange={setSort} items={SORTS} />
      <Grid list={sortBooks(inGenre(catalog, genre, 1000, false), sort)} meta={sort === "notes" ? "rating" : sort === "recents" ? "author" : "readers"} />
    </>
  );
  else if (par === "annee") body = (
    <>
      <Pills value={String(activeDecade ?? "")} onChange={(v) => setDecade(Number(v))} items={decades.map((d) => ({ key: String(d), label: `Années ${d}` }))} />
      <Grid list={catalog.filter((b) => b.cover && b.year && Math.floor(b.year / 10) * 10 === activeDecade).sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || b.readers - a.readers)} />
    </>
  );
  else if (par === "populaires") body = <Grid list={mostRead(catalog, 90)} meta="readers" />;
  else if (par === "mieux-notes") body = <Grid list={topRated(catalog, 90)} meta="rating" />;
  else if (par === "recents") body = <Grid list={recentlyAdded(catalog, 90)} />;
  else if (par === "courts") body = <Grid list={shortReads(catalog, 90)} meta="pages" />;
  else if (par === "paves") body = <Grid list={longReads(catalog, 90)} meta="pages" />;
  else if (par === "sagas") body = (
    <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 md:grid-cols-4">
      {sagas(catalog, 120, false).map((s) => <SagaTile key={`${s.name}|${s.author}`} s={s} />)}
    </div>
  );
  else if (par === "auteurs") body = (
    <div className="grid grid-cols-3 gap-x-2 gap-y-5 sm:grid-cols-4 md:grid-cols-6">
      {authors.map((a) => <div key={a.key} className="flex justify-center"><AuthorTile a={a} photo={photos.get(a.key)} /></div>)}
    </div>
  );
  else body = (
    <ul className="overflow-hidden rounded-2xl border border-line bg-card">
      {BROWSE.map((b) => (
        <li key={b.par}>
          <Link href={`/communaute/parcourir?par=${b.par}`} className="flex items-center gap-3 border-b border-line/70 px-4 py-3.5 last:border-0">
            <span className="min-w-0 flex-1"><span className="block text-[15px] text-ink">{b.label}</span><span className="block text-[11.5px] text-muted">{b.hint}</span></span>
            <Chevron className="h-4 w-4 text-muted" />
          </Link>
        </li>
      ))}
      <li>
        <Link href="/communaute/listes" className="flex items-center gap-3 border-b border-line/70 px-4 py-3.5 last:border-0">
          <span className="min-w-0 flex-1"><span className="block text-[15px] text-ink">Listes</span><span className="block text-[11.5px] text-muted">Prix littéraires et classements</span></span>
          <Chevron className="h-4 w-4 text-muted" />
        </Link>
      </li>
    </ul>
  );

  return (
    <div className="animate-fadeIn flex flex-col gap-4 pb-10 pt-4">
      <div>
        <button onClick={() => router.back()} className="mb-2 flex items-center gap-1 text-[13px] font-semibold text-muted hover:text-ink">
          <Chevron className="h-3.5 w-3.5 rotate-180" /> {par === "genre" && genre ? "Genres" : "Explorer"}
        </button>
        <h1 className="font-serif text-[28px] font-black leading-tight text-ink">{title}</h1>
        {hint && <p className="mt-0.5 text-[13.5px] text-ink-2">{hint}</p>}
      </div>
      {body}
    </div>
  );
}

export default function ParcourirPage() {
  return <Suspense fallback={<p className="py-10 text-center text-[13px] text-muted">Chargement…</p>}><Parcourir /></Suspense>;
}
