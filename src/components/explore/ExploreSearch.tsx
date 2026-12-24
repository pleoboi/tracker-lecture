"use client";

// Recherche plein écran d'Explorer : filtres (livres, auteurs, membres, book clubs),
// recherches récentes et « Parcourir par » tant que rien n'est tapé.
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { searchBooks } from "../../lib/googleBooks";
import { Cover, AvatarImg } from "../ui";
import { authorHref, authorPhotos, searchAuthors, searchCatalog, type CatalogBook } from "../../lib/explore";
import { BROWSE, Chevron, BookMeta } from "./ExploreUI";

export type ExternalBook = { key: string; title: string; author: string; coverUrl: string | null; genre: string | null; year: number | null; summary: string | null };
type Filter = "livres" | "auteurs" | "membres" | "clubs";
type Recent = { q: string; f: Filter };
type MemberRow = { id: string; display_name: string; avatar_url: string | null };
type ClubRow = { id: string; name: string; member_count: number; cover_url: string | null };

const FILTERS: { key: Filter; label: string }[] = [
  { key: "livres", label: "Livres" },
  { key: "auteurs", label: "Auteurs" },
  { key: "membres", label: "Membres" },
  { key: "clubs", label: "Book clubs" },
];
const RECENT_KEY = "swena-explore-recent";

function readRecent(): Recent[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]"); } catch { return []; }
}

export default function ExploreSearch({ catalog, onClose, onExternal }: {
  catalog: CatalogBook[] | null;
  onClose: () => void;
  onExternal: (b: ExternalBook) => void;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("livres");
  const [recent, setRecent] = useState<Recent[]>(readRecent);
  const [members, setMembers] = useState<MemberRow[] | null>(null);
  const [clubs, setClubs] = useState<ClubRow[] | null>(null);
  const [external, setExternal] = useState<ExternalBook[] | null>(null);
  const [photos, setPhotos] = useState<Map<string, string>>(new Map());
  const inputRef = useRef<HTMLInputElement>(null);

  // Pas de défilement de la page derrière la recherche
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    inputRef.current?.focus();
    return () => { document.body.style.overflow = prev; };
  }, []);

  const query = q.trim();
  const books = useMemo(() => (catalog && query ? searchCatalog(catalog, query, 25) : []), [catalog, query]);
  const authors = useMemo(() => (catalog && query ? searchAuthors(catalog, query, 15) : []), [catalog, query]);

  // Recherches distantes (membres, clubs, livres hors Swena), avec un léger délai de frappe
  useEffect(() => {
    if (!query) return;
    const t = setTimeout(async () => {
      if (filter === "membres") {
        const { data } = await supabase.from("user_profiles").select("id, display_name, avatar_url").ilike("display_name", `%${query}%`).limit(25);
        setMembers((data ?? []) as MemberRow[]);
      } else if (filter === "clubs") {
        const { data } = await supabase.from("book_clubs").select("id, name, member_count, cover_url").ilike("name", `%${query}%`).order("member_count", { ascending: false }).limit(25);
        setClubs((data ?? []) as ClubRow[]);
      } else if (filter === "livres" && query.length >= 2) {
        try {
          const res = await searchBooks(query);
          const known = new Set(books.map((b) => `${b.title}|${b.author}`.toLowerCase()));
          setExternal(res.filter((s) => s.coverUrl && !known.has(`${s.title}|${s.author}`.toLowerCase())).slice(0, 8)
            .map((s) => ({ key: `${s.title}|${s.author}`, title: s.title, author: s.author, coverUrl: s.coverUrl, genre: s.genre, year: s.year, summary: s.summary })));
        } catch { setExternal([]); }
      } else if (filter === "auteurs") {
        setPhotos(await authorPhotos(authors.map((a) => a.name)));
      }
    }, 280);
    return () => clearTimeout(t);
  }, [query, filter, books, authors]);

  const remember = () => {
    if (!query) return;
    const next = [{ q: query, f: filter }, ...recent.filter((r) => r.q.toLowerCase() !== query.toLowerCase())].slice(0, 8);
    setRecent(next);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  };
  const go = (href: string) => { remember(); onClose(); router.push(href); };

  const empty = (label: string) => <p className="px-5 py-8 text-center text-[13px] text-muted">{label}</p>;

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-paper" role="dialog" aria-label="Rechercher">
      <div className="border-b border-line bg-paper px-4 pb-3 pt-[calc(env(safe-area-inset-top)+12px)]">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <div className="relative flex-1">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden>
              <circle cx="11" cy="11" r="7" /><path strokeLinecap="round" d="m20 20-3.5-3.5" />
            </svg>
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { remember(); inputRef.current?.blur(); } }}
              enterKeyHint="search"
              placeholder="Livres, auteurs, membres, book clubs…"
              className="w-full rounded-2xl border border-line bg-input py-2.5 pl-10 pr-3.5 text-[15px] text-ink outline-none placeholder:text-muted focus:border-violet"
            />
          </div>
          <button onClick={onClose} className="shrink-0 text-[14px] font-semibold text-violet-deep">Annuler</button>
        </div>
        <div className="mx-auto mt-3 flex max-w-3xl gap-2 overflow-x-auto no-scrollbar">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${filter === f.key ? "bg-violet text-cream" : "bg-card text-ink-2"}`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain pb-[calc(env(safe-area-inset-bottom)+24px)]">
        <div className="mx-auto max-w-3xl">
          {!query ? (
            <>
              {recent.length > 0 && (
                <section className="pt-4">
                  <div className="flex items-center px-5 pb-1">
                    <h3 className="flex-1 text-[11px] font-semibold uppercase tracking-wider text-muted">Recherches récentes</h3>
                    <button onClick={() => { setRecent([]); localStorage.removeItem(RECENT_KEY); }} className="text-[12px] font-semibold text-muted">Effacer</button>
                  </div>
                  <ul>
                    {recent.map((r) => (
                      <li key={`${r.f}-${r.q}`}>
                        <button onClick={() => { setQ(r.q); setFilter(r.f); }} className="flex w-full items-center gap-3 border-b border-line/70 px-5 py-3 text-left">
                          <span className="min-w-0 flex-1 truncate text-[15px] text-ink">{r.q}</span>
                          <span className="shrink-0 rounded-full bg-card px-2.5 py-0.5 text-[11px] font-semibold text-muted">{FILTERS.find((f) => f.key === r.f)?.label}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <section className="pt-5">
                <h3 className="px-5 pb-1 font-serif text-[19px] font-bold text-ink">Parcourir par</h3>
                <ul>
                  {[...BROWSE.map((b) => ({ href: `/communaute/parcourir?par=${b.par}`, label: b.label, hint: b.hint })),
                    { href: "/communaute/listes", label: "Listes", hint: "Prix littéraires et classements" },
                    { href: "/membres", label: "Membres", hint: "Trouver des lecteurs à suivre" },
                    { href: "/communaute/parcourir?par=clubs", label: "Book clubs", hint: "Clubs publics à rejoindre" }].map((b) => (
                    <li key={b.href}>
                      <Link href={b.href} onClick={onClose} className="flex items-center gap-3 border-b border-line/70 px-5 py-3.5">
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] text-ink">{b.label}</span>
                          <span className="block text-[11.5px] text-muted">{b.hint}</span>
                        </span>
                        <Chevron className="h-4 w-4 text-muted" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          ) : filter === "livres" ? (
            <>
              {catalog === null ? empty("Chargement…") : books.length === 0 && external?.length === 0 ? empty("Aucun livre ne correspond.") : null}
              {books.length > 0 && (
                <section className="pt-3">
                  <h3 className="px-5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">Sur Swena</h3>
                  {books.map((b) => (
                    <button key={b.key} onClick={() => go(`/livre/${b.id}`)} className="flex w-full items-center gap-3 border-b border-line/70 px-5 py-2.5 text-left">
                      <Cover id={b.id} title={b.title} coverUrl={b.cover} className="h-[60px] w-10 shrink-0" rounded="rounded-[4px]" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14.5px] font-semibold text-ink">{b.title}</span>
                        <span className="block truncate text-[12px] text-muted">{b.author}{b.year ? ` · ${b.year}` : ""}</span>
                        <BookMeta b={b} mode={b.ratingCount ? "rating" : "readers"} />
                      </span>
                    </button>
                  ))}
                </section>
              )}
              {external && external.length > 0 && (
                <section className="pt-4">
                  <h3 className="px-5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">Pas encore sur Swena</h3>
                  {external.map((b) => (
                    <button key={b.key} onClick={() => { remember(); onExternal(b); }} className="flex w-full items-center gap-3 border-b border-line/70 px-5 py-2.5 text-left">
                      <Cover id={b.title.length} title={b.title} coverUrl={b.coverUrl} className="h-[60px] w-10 shrink-0" rounded="rounded-[4px]" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14.5px] font-semibold text-ink">{b.title}</span>
                        <span className="block truncate text-[12px] text-muted">{b.author}{b.year ? ` · ${b.year}` : ""}</span>
                      </span>
                      <span className="shrink-0 text-[12px] font-semibold text-violet-deep">Ajouter</span>
                    </button>
                  ))}
                </section>
              )}
            </>
          ) : filter === "auteurs" ? (
            authors.length === 0 ? empty("Aucun auteur sur Swena ne correspond.") : (
              <ul className="pt-2">
                {authors.map((a) => (
                  <li key={a.key}>
                    <button onClick={() => go(authorHref(a.name))} className="flex w-full items-center gap-3 border-b border-line/70 px-5 py-2.5 text-left">
                      <AvatarImg url={photos.get(a.key) ?? null} name={a.name} className="h-11 w-11 shrink-0 text-sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14.5px] font-semibold text-ink">{a.name}</span>
                        <span className="block text-[12px] text-muted">{a.books} livre{a.books > 1 ? "s" : ""} sur Swena · {a.readers} lecture{a.readers > 1 ? "s" : ""}</span>
                      </span>
                      <Chevron className="h-4 w-4 text-muted" />
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : filter === "membres" ? (
            members === null ? empty("Recherche…") : members.length === 0 ? empty("Aucun membre ne correspond.") : (
              <ul className="pt-2">
                {members.map((m) => (
                  <li key={m.id}>
                    <button onClick={() => go(`/membre/${m.id}`)} className="flex w-full items-center gap-3 border-b border-line/70 px-5 py-2.5 text-left">
                      <AvatarImg url={m.avatar_url} name={m.display_name} className="h-11 w-11 shrink-0 text-sm" />
                      <span className="min-w-0 flex-1 truncate text-[14.5px] font-semibold text-ink">{m.display_name}</span>
                      <Chevron className="h-4 w-4 text-muted" />
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : (
            clubs === null ? empty("Recherche…") : clubs.length === 0 ? empty("Aucun book club ne correspond.") : (
              <ul className="pt-2">
                {clubs.map((c) => (
                  <li key={c.id}>
                    <button onClick={() => go(`/communaute/clubs/${c.id}`)} className="flex w-full items-center gap-3 border-b border-line/70 px-5 py-2.5 text-left">
                      {c.cover_url
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={c.cover_url} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover" />
                        : <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-soft font-serif text-lg font-black text-violet-deep">{c.name[0]?.toUpperCase()}</span>}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14.5px] font-semibold text-ink">{c.name}</span>
                        <span className="block text-[12px] text-muted">{c.member_count} membre{c.member_count > 1 ? "s" : ""}</span>
                      </span>
                      <Chevron className="h-4 w-4 text-muted" />
                    </button>
                  </li>
                ))}
              </ul>
            )
          )}
        </div>
      </div>
    </div>
  );
}
