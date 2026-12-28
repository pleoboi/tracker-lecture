"use client";

import { useAuth } from "../../lib/auth-context";
import Link from "next/link";
import BibliothequeView from "../../components/BibliothequeView";

export default function BibliothequePage() {
  const { user } = useAuth();
  const userId = user?.id;

  return (
    <div className="animate-fadeIn flex flex-col gap-4 pt-4">
      <header className="flex flex-col gap-1">
        <h1 className="font-serif text-3xl font-black text-ink">Bibliothèque</h1>
      </header>

      <Link data-tour="lib-shelf" href="/bibliotheque/papier" className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3.5 transition-colors hover:border-violet/50">
        <span className="flex flex-col">
          <span className="font-serif text-[15px] font-semibold text-ink">Mon étagère</span>
          <span className="text-[12px] text-muted">Les livres que je possède, mes prêts, ce qu'il me reste à lire sur mes étagères</span>
        </span>
        <span className="text-lg text-violet-deep" aria-hidden="true">›</span>
      </Link>

      {userId && <BibliothequeView targetUserId={userId} isOwn persistState />}
    </div>
  );
}
