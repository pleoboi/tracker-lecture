"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Cover } from "../../../components/ui";
import { fetchSaga, tomeLabel, type SagaBook } from "../../../lib/saga";
import { useAuth } from "../../../lib/auth-context";

function SagaView() {
  const sp = useSearchParams();
  const { user } = useAuth();
  const nom = sp.get("nom") ?? "";
  const auteur = sp.get("auteur") ?? "";
  const courant = Number(sp.get("courant") ?? 0);
  const [books, setBooks] = useState<SagaBook[] | null>(null);

  useEffect(() => {
    if (!nom) return;
    let off = false;
    fetchSaga(nom, auteur, user?.id).then((b) => { if (!off) setBooks(b); });
    return () => { off = true; };
  }, [nom, auteur, user?.id]);

  const current = books?.find((b) => b.id === courant);

  return (
    <div className="animate-fadeIn flex flex-col gap-5 pt-4">
      <header className="flex items-center gap-3">
        <Link href={courant ? `/livre/${courant}` : "/"} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-card text-ink">‹</Link>
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wide text-violet-deep">Saga</p>
          <h1 className="truncate font-serif text-2xl font-black text-ink">{nom}</h1>
        </div>
      </header>
      {books === null ? (
        <p className="py-10 text-center text-sm text-muted">Chargement…</p>
      ) : books.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">Aucun livre de cette saga sur Swena pour l&apos;instant.</p>
      ) : (
        <>
          <p className="text-[12px] text-muted">{books.length} livre{books.length > 1 ? "s" : ""} de cette saga sur Swena{auteur ? ` · ${auteur}` : ""}</p>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
            {books.map((b) => {
              const isCur = b.id === courant || (current && current.series_number != null && b.series_number === current.series_number);
              return (
                <Link key={b.id} href={`/livre/${b.id}`} className={`flex min-w-0 flex-col gap-1.5 ${courant && !isCur ? "opacity-60" : ""}`}>
                  <div className={`rounded-md ${isCur ? "ring-2 ring-violet ring-offset-2 ring-offset-bg" : ""}`}>
                    <Cover id={b.id} title={b.title} coverUrl={b.cover_url} className="aspect-[2/3] h-auto w-full" />
                  </div>
                  <span className="nums text-center text-[10.5px] font-bold text-violet-deep">{tomeLabel(b.series_number) ?? ""}</span>
                  <span className="line-clamp-2 text-center text-[10.5px] leading-tight text-ink-2">{b.title}</span>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export default function SagaPage() {
  return (
    <Suspense fallback={null}>
      <SagaView />
    </Suspense>
  );
}
