// Éléments partagés des pages publiques (visiteurs sans compte) : couvertures cliquables, rangées, titres de section.
import Link from "next/link";
import type { CatalogBook } from "../lib/explore";

export const bookHref = (b: Pick<CatalogBook, "id">) => `/l/${b.id}`;
export const fmt1 = (v: number) => v.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function BookTile({ book, className = "", sub }: { book: CatalogBook; className?: string; sub?: string }) {
  return (
    <Link href={bookHref(book)} title={`${book.title} · ${book.author}`} className={`group block ${className}`}>
      <span className="relative block aspect-[2/3] w-full overflow-hidden rounded-[4px] bg-card ring-1 ring-line transition-[transform,box-shadow] duration-200 group-hover:-translate-y-1 group-hover:shadow-[0_14px_28px_-10px_rgba(114,63,209,0.55)] group-hover:ring-2 group-hover:ring-violet/70">
        {book.cover
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={book.cover} alt={book.title} loading="lazy" className="h-full w-full object-cover" />
          : <span className="flex h-full items-center justify-center p-2 text-center font-serif text-[11px] font-semibold leading-tight text-muted">{book.title}</span>}
      </span>
      {sub && <span className="mt-1.5 block truncate text-center text-[11.5px] font-medium text-muted">{sub}</span>}
    </Link>
  );
}

export function SectionHead({ title, href, more = "Tout voir" }: { title: string; href?: string; more?: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3 border-b border-line pb-1.5">
      <h2 className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-muted">{title}</h2>
      {href && <Link href={href} className="shrink-0 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-violet-deep hover:underline">{more}</Link>}
    </div>
  );
}

/** Rangée de couvertures qui défile horizontalement. */
export function BookRow({ books, rating = false }: { books: CatalogBook[]; rating?: boolean }) {
  return (
    <div className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-2 [-webkit-overflow-scrolling:touch]">
      {books.map((b) => (
        <BookTile key={b.key} book={b} className="w-[104px] shrink-0 md:w-[124px]" sub={rating && b.ratingCount > 0 ? `★ ${fmt1(b.ratingAvg)}` : undefined} />
      ))}
    </div>
  );
}
