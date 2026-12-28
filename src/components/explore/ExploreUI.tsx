"use client";

// Briques visuelles de la page Explorer : rangées horizontales, vignettes de livres,
// classement, sagas en éventail, auteurs en médaillon.
import { useRef } from "react";
import Link from "next/link";
import { Cover, AvatarImg } from "../ui";
import { authorHref, fmtRating, sagaHref, type AuthorStat, type CatalogBook, type Saga } from "../../lib/explore";

export const SCROLLER = "no-scrollbar -mx-5 flex snap-x scroll-px-5 gap-3 overflow-x-auto overflow-y-hidden px-5 pb-1 md:mx-0 md:scroll-px-0 md:px-0";
/** Titre sous une couverture : toujours la place de deux lignes, pour que toutes les vignettes s'alignent. */
export const TILE_TITLE = "mt-1.5 line-clamp-2 min-h-[2lh] text-[12.5px] font-semibold leading-snug text-ink";

/** Contenu défilant horizontalement, sans barre ; flèches au survol sur ordinateur. */
export function Scroller({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const by = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: "smooth" });
  return (
    <div className="group/sc relative">
      <div ref={ref} className={`${SCROLLER} ${className}`}>{children}</div>
      {[-1, 1].map((d) => (
        <button
          key={d}
          onClick={() => by(d)}
          aria-label={d < 0 ? "Précédents" : "Suivants"}
          className={`absolute top-[40%] z-[2] hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-card text-ink opacity-0 shadow-lg transition-opacity group-hover/sc:opacity-100 md:flex ${d < 0 ? "-left-5" : "-right-5"}`}
        >
          <Chevron className={`h-5 w-5 ${d < 0 ? "rotate-180" : ""}`} />
        </button>
      ))}
    </div>
  );
}

export function Star({ className = "h-3 w-3" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z" />
    </svg>
  );
}

export function Chevron({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}

/** Rangée : petit sur-titre, titre, lien « Voir tout », puis contenu défilant. */
export function Row({ kicker, title, href, children, scroll = true, tour }: { kicker?: string; title: string; href?: string; children: React.ReactNode; scroll?: boolean; tour?: string }) {
  return (
    <section data-tour={tour} className="flex flex-col gap-2.5">
      <div className="flex items-end gap-3">
        <div className="min-w-0 flex-1">
          {kicker && <p className="text-[12px] font-medium text-muted">{kicker}</p>}
          <h2 className="font-serif text-[20px] font-bold leading-tight text-ink">{title}</h2>
        </div>
        {href && (
          <Link href={href} className="flex shrink-0 items-center gap-0.5 pb-0.5 text-[12.5px] font-semibold text-muted hover:text-ink">
            Voir tout <Chevron className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>
      {scroll ? <Scroller>{children}</Scroller> : children}
    </section>
  );
}

/** Ligne d'information sous un livre : lecteurs ou note moyenne. */
export function BookMeta({ b, mode }: { b: CatalogBook; mode?: "readers" | "rating" | "author" | "pages" }) {
  if (mode === "rating" && b.ratingCount) {
    return (
      <p className="flex items-center gap-1 text-[11px] font-semibold text-violet-deep">
        <Star /> {fmtRating(b.ratingAvg)} <span className="font-normal text-muted">· {b.ratingCount} note{b.ratingCount > 1 ? "s" : ""}</span>
      </p>
    );
  }
  if (mode === "readers") return <p className="truncate text-[11px] text-muted">{b.readers} lecteur{b.readers > 1 ? "s" : ""}</p>;
  if (mode === "pages" && b.pages) return <p className="truncate text-[11px] text-muted">{b.pages.toLocaleString("fr-FR")} pages</p>;
  return <p className="truncate text-[11px] text-muted">{b.author}</p>;
}

export function BookTile({ b, size = "md", meta, onOpen }: { b: CatalogBook; size?: "md" | "lg" | "fluid"; meta?: "readers" | "rating" | "author" | "pages"; onOpen?: (b: CatalogBook) => void }) {
  const w = size === "fluid" ? "w-full" : size === "lg" ? "w-[132px] md:w-[150px]" : "w-[112px] md:w-[128px]";
  const inner = (
    <>
      <div className="relative">
        <Cover id={b.id} title={b.title} coverUrl={b.cover} className="aspect-[2/3] w-full" rounded="rounded-lg" />
        {b.mine && (
          <span className="absolute left-1.5 top-1.5 rounded-full bg-black/60 px-1.5 py-0.5 text-[9px] font-semibold text-white backdrop-blur-sm">
            {b.myStatus === "completed" ? "Lu" : b.myStatus === "reading" ? "En cours" : "Chez toi"}
          </span>
        )}
      </div>
      <p className={TILE_TITLE}>{b.title}</p>
      <BookMeta b={b} mode={meta} />
    </>
  );
  const cls = `${w} shrink-0 snap-start text-left transition-transform active:scale-[0.98]`;
  return onOpen
    ? <button onClick={() => onOpen(b)} className={cls}>{inner}</button>
    : <Link href={`/livre/${b.id}`} className={cls}>{inner}</Link>;
}

/** Classement façon « top 10 » : grand chiffre détouré derrière la couverture. */
export function RankTile({ b, rank }: { b: CatalogBook; rank: number }) {
  return (
    <Link href={`/livre/${b.id}`} className="relative flex shrink-0 snap-start items-end transition-transform active:scale-[0.98]">
      <span
        className="-mr-3 select-none font-serif text-[84px] font-black leading-[0.8] text-paper md:text-[96px]"
        style={{ WebkitTextStroke: "2px var(--color-muted)" }}
        aria-hidden
      >
        {rank}
      </span>
      <div className="relative z-[1] w-[96px] md:w-[110px]">
        <Cover id={b.id} title={b.title} coverUrl={b.cover} className="aspect-[2/3] w-full" rounded="rounded-lg" />
      </div>
      <span className="sr-only">{rank}. {b.title}, {b.readers} lecteurs</span>
    </Link>
  );
}

/** Saga : trois premiers tomes en éventail. */
export function SagaTile({ s }: { s: Saga }) {
  const covers = s.tomes.filter((t) => t.cover).slice(0, 3);
  return (
    <Link href={sagaHref(s)} className="w-[168px] shrink-0 snap-start transition-transform active:scale-[0.98]">
      <div className="relative h-[150px]">
        {covers.map((t, i) => (
          <div
            key={t.key}
            className="absolute top-2 w-[92px] shadow-md"
            style={{ left: `${i * 34}px`, transform: `rotate(${(i - 1) * 4}deg)`, zIndex: i }}
          >
            <Cover id={t.id} title={t.title} coverUrl={t.cover} className="aspect-[2/3] w-full" rounded="rounded-md" />
          </div>
        ))}
      </div>
      <p className="mt-2 line-clamp-1 text-[13px] font-semibold text-ink">{s.name}</p>
      <p className="text-[11px] text-muted">{s.tomes.length} tomes sur Swena · {s.author}</p>
    </Link>
  );
}

export function AuthorTile({ a, photo }: { a: AuthorStat; photo?: string }) {
  return (
    <Link href={authorHref(a.name)} className="flex w-[96px] shrink-0 snap-start flex-col items-center gap-1.5 text-center transition-transform active:scale-[0.98]">
      <AvatarImg url={photo ?? null} name={a.name} className="h-[84px] w-[84px] text-xl" />
      <p className="line-clamp-2 text-[12px] font-semibold leading-tight text-ink">{a.name}</p>
      <p className="text-[10.5px] text-muted">{a.books} livre{a.books > 1 ? "s" : ""}</p>
    </Link>
  );
}

/** Squelette de rangée pendant le chargement. */
export function RowSkeleton() {
  return (
    <div className="flex flex-col gap-2.5" aria-hidden>
      <div className="h-5 w-40 rounded bg-line/60" />
      <div className={SCROLLER}>
        {Array.from({ length: 5 }).map((_, i) => <div key={i} className="aspect-[2/3] w-[112px] shrink-0 animate-pulse rounded-lg bg-line/50" />)}
      </div>
    </div>
  );
}

/** Catégories proposées dans « Parcourir par » (recherche et pages Parcourir). */
export const BROWSE = [
  { par: "genre", label: "Genre", hint: "Choisis un genre" },
  { par: "annee", label: "Date de parution", hint: "Par décennie" },
  { par: "populaires", label: "Les plus lus", hint: "Sur Swena" },
  { par: "mieux-notes", label: "Les mieux notés", hint: "Note moyenne des membres" },
  { par: "recents", label: "Ajoutés récemment", hint: "Dernières entrées sur Swena" },
  { par: "sagas", label: "Sagas et séries", hint: "À commencer ou continuer" },
  { par: "auteurs", label: "Auteurs", hint: "Les plus lus" },
  { par: "courts", label: "Lectures courtes", hint: "Moins de 180 pages" },
  { par: "paves", label: "Pavés", hint: "Plus de 550 pages" },
] as const;
export type BrowseKey = (typeof BROWSE)[number]["par"];
