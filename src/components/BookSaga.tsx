"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Cover } from "./ui";
import { fetchSaga, tomeLabel, type SagaBook } from "../lib/saga";
import { useAuth } from "../lib/auth-context";

/** « Dans la même saga » : les autres tomes, façon « Related films » de Letterboxd. */
export default function BookSaga({ bookId, series, author, number }: { bookId: number; series: string | null | undefined; author: string; number?: number | null }) {
  const { user } = useAuth();
  const [books, setBooks] = useState<SagaBook[] | null>(null);

  useEffect(() => {
    if (!series) return;
    let off = false;
    fetchSaga(series, author, user?.id).then((b) => { if (!off) setBooks(b); });
    return () => { off = true; };
  }, [series, author, user?.id]);

  if (!series || !books) return null;
  const others = books.filter((b) => !(number != null && b.series_number != null ? Number(b.series_number) === Number(number) : b.id === bookId));
  if (others.length === 0) return null;
  const href = `/livre/saga?nom=${encodeURIComponent(series)}&auteur=${encodeURIComponent(author)}&courant=${bookId}`;

  return (
    <section className="flex min-w-0 flex-col gap-2.5">
      <Link href={href} className="flex items-center justify-between">
        <h2 className="font-serif text-[15px] font-medium uppercase tracking-wide text-ink">Dans la même saga</h2>
        <span className="text-muted">›</span>
      </Link>
      <div className="-mx-5 flex gap-2.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] md:mx-0 md:px-0">
        {others.map((b) => (
          <Link key={b.id} href={`/livre/${b.id}`} className="flex w-[84px] shrink-0 flex-col gap-1">
            <Cover id={b.id} title={b.title} coverUrl={b.cover_url} className="w-[84px] h-[126px]" />
            <span className="nums text-center text-[10px] font-semibold text-violet-deep">{tomeLabel(b.series_number) ?? ""}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
