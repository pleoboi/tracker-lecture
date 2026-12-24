// Fiche livre publique : lisible sans compte (infos générales et notes moyennes, aucune donnée de lecteur).
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "../../../lib/supabase-server";
import { publicBook, publicCatalog } from "../../../lib/publicData.server";
import { specific } from "../../../lib/explore";
import { SiteHeader, SiteFooter } from "../../../components/SiteChrome";
import { BookRow, SectionHead, fmt1 } from "../../../components/PublicBits";

export const revalidate = 600;

type P = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { id } = await params;
  const b = Number(id) ? await publicBook(Number(id)).catch(() => null) : null;
  if (!b) return { title: "Livre · Swena" };
  return {
    title: `${b.title} · ${b.author} · Swena`,
    description: (b.summary ?? `${b.title} de ${b.author} sur Swena, le carnet de lecture de ton club.`).slice(0, 200),
    openGraph: { title: `${b.title} · ${b.author}`, images: b.cover ? [b.cover] : undefined },
  };
}

export default async function PublicBookPage({ params }: P) {
  const { id } = await params;
  const n = Number(id);
  if (!n) notFound();
  // Une personne connectée retrouve la fiche complète dans l'appli
  const { data } = await (await createClient()).auth.getUser();
  if (data.user) redirect(`/livre/${n}`);

  const book = await publicBook(n);
  if (!book) notFound();
  const cat = await publicCatalog();
  const genres = specific(book.genres);
  const same = book.series ? cat.filter((b) => b.series === book.series && b.key !== book.key && b.cover).sort((a, b) => (a.seriesNumber ?? 99) - (b.seriesNumber ?? 99)).slice(0, 12) : [];
  const similar = cat
    .filter((b) => b.key !== book.key && b.cover && !same.includes(b) && (genres.some((g) => b.genres.includes(g)) || (b.author && b.author === book.author)))
    .sort((a, b) => b.readers - a.readers || b.ratingAvg - a.ratingAvg)
    .slice(0, 14);

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-8 md:px-10 md:py-12">
        <div className="flex flex-col gap-7 sm:flex-row">
          <div className="mx-auto w-[170px] shrink-0 sm:mx-0 sm:w-[200px]">
            {book.cover
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={book.cover} alt={book.title} className="aspect-[2/3] w-full rounded-[6px] object-cover shadow-[0_20px_40px_-18px_rgba(0,0,0,0.5)] ring-1 ring-line" />
              : <div className="flex aspect-[2/3] w-full items-center justify-center rounded-[6px] bg-card p-3 text-center font-serif text-sm text-muted ring-1 ring-line">{book.title}</div>}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="font-serif text-[30px] font-black leading-tight text-ink md:text-[38px]">{book.title}</h1>
            <p className="mt-1 text-[15px] text-ink-2">
              {book.author || "Auteur inconnu"}{book.year ? <span className="text-muted"> · {book.year}</span> : null}{book.pages ? <span className="text-muted"> · {book.pages} pages</span> : null}
            </p>

            {genres.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {genres.slice(0, 5).map((g) => <span key={g} className="rounded-full bg-violet-soft px-3 py-1 text-[12px] font-medium text-violet-deep">{g}</span>)}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
              {book.ratingCount > 0 ? (
                <p className="text-[15px] font-semibold text-ink"><span className="text-violet">★</span> {fmt1(book.ratingAvg)}<span className="ml-1.5 text-[12.5px] font-medium text-muted">sur 5 · {book.ratingCount} note{book.ratingCount > 1 ? "s" : ""}</span></p>
              ) : <p className="text-[13px] text-muted">Pas encore noté</p>}
              <p className="text-[13px] text-muted">{book.readers} lecteur{book.readers > 1 ? "s" : ""}{book.completed > 0 ? ` · ${book.completed} l'ont terminé` : ""}</p>
            </div>

            {book.summary && <p className="mt-5 whitespace-pre-line text-[14.5px] leading-relaxed text-ink-2">{book.summary}</p>}

            <div className="mt-6 rounded-2xl border border-line bg-card p-5">
              <p className="font-serif text-[17px] font-bold text-ink">Envie de le lire ?</p>
              <p className="mt-1 text-[13.5px] leading-relaxed text-muted">Crée un compte gratuit pour l&apos;ajouter à ta bibliothèque, suivre ta progression page après page, le noter et voir ce qu&apos;en pensent tes amis.</p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                <Link href="/register" className="rounded-xl bg-violet px-5 py-2.5 text-[14px] font-semibold text-cream transition-opacity hover:opacity-85">Créer mon compte</Link>
                <Link href="/login" className="rounded-xl border border-line px-5 py-2.5 text-[14px] font-medium text-ink transition-colors hover:border-violet/40">Se connecter</Link>
              </div>
            </div>
          </div>
        </div>

        {same.length > 0 && (
          <section className="mt-12">
            <SectionHead title={`Dans la saga ${book.series}`} />
            <BookRow books={same} />
          </section>
        )}
        {similar.length > 0 && (
          <section className="mt-10">
            <SectionHead title="Dans le même esprit" />
            <BookRow books={similar} rating />
          </section>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
