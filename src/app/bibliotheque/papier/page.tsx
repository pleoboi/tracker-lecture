"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { supabase } from "../../../lib/supabase";
import { useAuth } from "../../../lib/auth-context";
import type { Book } from "../../../lib/types";
import BibliothequeView from "../../../components/BibliothequeView";

/** Mon étagère : la bibliothèque, limitée aux livres que je possède en papier, avec les mêmes filtres. */
function PapierView() {
  const { user } = useAuth();
  const params = useSearchParams();
  // Mode « choisir » : cocher d'un coup tous les livres qu'on possède en papier
  const [choosing, setChoosing] = useState(params.get("choisir") === "1");
  const [allBooks, setAllBooks] = useState<Book[]>([]);
  const [cq, setCq] = useState("");
  const [version, setVersion] = useState(0); // recharge l'étagère après un changement

  useEffect(() => {
    if (!choosing || !user || allBooks.length) return;
    supabase.from("books").select("*").eq("user_id", user.id).order("title").then(({ data }) => setAllBooks((data as Book[]) ?? []));
  }, [choosing, user, allBooks.length]);

  const toggleOwned = async (b: Book) => {
    const next = !b.owned_physical;
    setAllBooks((l) => l.map((x) => (x.id === b.id ? { ...x, owned_physical: next } : x)));
    const { error } = await supabase.from("books").update({ owned_physical: next }).eq("id", b.id);
    if (error) setAllBooks((l) => l.map((x) => (x.id === b.id ? { ...x, owned_physical: !next } : x)));
  };

  return (
    <div className="animate-fadeIn flex flex-col gap-4 pt-4">
      <Link href="/bibliotheque" className="text-[12px] font-semibold text-muted hover:text-ink">← Bibliothèque</Link>
      <header className="flex flex-col gap-1">
        <h1 className="font-serif text-3xl font-black text-ink">Mon étagère</h1>
      </header>

      <button
        onClick={() => { if (choosing) setVersion((v) => v + 1); setChoosing((v) => !v); }}
        className="self-start text-[12.5px] font-semibold text-violet-deep hover:underline"
      >
        {choosing ? "Terminer" : "Choisir mes livres en papier"}
      </button>

      {choosing && (
        <div className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-3">
          <input value={cq} onChange={(e) => setCq(e.target.value)} placeholder="Chercher dans toute ma bibliothèque…" className="w-full rounded-xl border border-line bg-input px-3 py-2 text-sm text-ink outline-none placeholder:text-muted focus:border-violet" />
          <ul className="flex max-h-[50dvh] flex-col overflow-y-auto">
            {allBooks
              .filter((b) => { const k = cq.trim().toLowerCase(); return !k || b.title.toLowerCase().includes(k) || (b.author ?? "").toLowerCase().includes(k); })
              .slice(0, 200)
              .map((b) => (
                <li key={b.id}>
                  <label className="flex cursor-pointer items-center gap-3 border-b border-line px-1 py-2 last:border-0">
                    <input type="checkbox" checked={!!b.owned_physical} onChange={() => toggleOwned(b)} className="h-4 w-4 accent-[var(--color-violet)]" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-ink">{b.title}</span>
                      <span className="block truncate text-[11px] text-muted">{b.author}</span>
                    </span>
                  </label>
                </li>
              ))}
          </ul>
        </div>
      )}

      {user && !choosing && <BibliothequeView key={version} targetUserId={user.id} isOwn onlyOwned persistState />}
    </div>
  );
}

export default function PapierPage() {
  return (
    <Suspense fallback={null}>
      <PapierView />
    </Suspense>
  );
}
