import Link from "next/link";
import { SiteHeader, SiteFooter } from "../components/SiteChrome";
import { publicCatalog, publicMemberLists, communityStats, publicQuotes } from "../lib/publicData.server";
import { mostRead, topRated, type CatalogBook } from "../lib/explore";
import { LISTS, matchList, topRows } from "../lib/curatedLists";
import { BookTile, BookRow, SectionHead } from "../components/PublicBits";
import { ListLine } from "../components/explore/ListLines";
import LandingShowcase from "../components/LandingShowcase";

export const revalidate = 600;

function Pitch({ title, desc, icon }: { title: string; desc: string; icon: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-soft text-violet-deep">{icon}</span>
      <h3 className="font-serif text-[16px] font-bold text-ink">{title}</h3>
      <p className="text-[13px] leading-relaxed text-muted">{desc}</p>
    </div>
  );
}

export default async function LandingPage() {
  const [catalog, members, stats, quotes] = await Promise.all([
    publicCatalog().catch(() => [] as CatalogBook[]),
    publicMemberLists(3).catch(() => []),
    communityStats().catch(() => null),
    publicQuotes(3).catch(() => []),
  ]);

  // Chaque livre n'apparaît qu'une fois sur toute la page : on retire ce qui est déjà montré avant de remplir la rangée suivante.
  const used = new Set<string>();
  const take = (list: CatalogBook[], n: number) => {
    const out = list.filter((b) => b.cover && !used.has(b.key)).slice(0, n);
    out.forEach((b) => used.add(b.key));
    return out;
  };
  const hero = take(mostRead(catalog, 200), 6);
  const mosaic = mostRead(catalog, 60).slice(0, 24); // fond flouté du haut de page : décoratif
  const popular = take(mostRead(catalog, 200), 14);
  const rated = take(topRated(catalog, 200), 14);
  const showcaseBooks = catalog.filter((b) => b.cover).sort((a, b) => b.ratingAvg * b.ratingCount - a.ratingAvg * a.ratingCount).slice(0, 10);

  const top = topRows(catalog);
  const prizes = LISTS.map((l) => ({ l, found: matchList(l, catalog).filter((r) => r.book) })).filter((c) => c.found.length > 0).slice(0, 2);

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">

      <SiteHeader current="home" />

      {/* En-tête */}
      <section className="relative overflow-hidden">
        {mosaic.length > 0 && (
          <div aria-hidden className="pointer-events-none absolute inset-0 grid grid-cols-6 gap-2 opacity-[0.22] blur-[3px] md:grid-cols-8 [&>*:nth-child(n+17)]:hidden md:[&>*:nth-child(n+17)]:block">
            {mosaic.map((b) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={b.key} src={b.cover!} alt="" className="aspect-[2/3] w-full rounded-md object-cover" />
            ))}
          </div>
        )}
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-b from-paper/60 via-paper/70 to-paper" />
        <div className="relative mx-auto flex max-w-3xl flex-col items-center px-6 pb-10 pt-14 text-center md:pt-24">
          <h1 className="font-serif text-[24px] font-extrabold leading-[1.2] text-ink min-[400px]:text-[27px] md:text-[44px]">
            Suis chaque page que tu lis.<br />
            Garde les livres qui te font envie.<br />
            <span className="italic text-violet">Dis à tes amis ce qui vaut le coup.</span>
          </h1>
          <Link href="/register" className="mt-8 rounded-2xl bg-violet px-9 py-3.5 text-[15.5px] font-semibold text-cream transition-opacity hover:opacity-85">
            Commencer, c&apos;est gratuit
          </Link>
          <p className="mt-3 text-[12.5px] text-muted">
            Déjà un compte ? <Link href="/login" className="font-semibold text-violet-deep hover:underline">Se connecter</Link> · Sur mobile et ordinateur
          </p>
        </div>
        {hero.length > 0 && (
          <div className="relative mx-auto grid max-w-4xl grid-cols-3 gap-3 px-6 pb-14 sm:grid-cols-6">
            {hero.map((b) => <BookTile key={b.key} book={b} />)}
          </div>
        )}
      </section>

      {/* Ce que Swena permet */}
      <section className="mx-auto w-full max-w-5xl px-6 pb-12 md:px-10">
        <p className="mb-3 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-muted">Swena te permet de…</p>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Pitch title="Suivre tes lectures" desc="Note chaque session, vois ta progression et tes statistiques se construire page après page."
            icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5"><path strokeLinecap="round" strokeLinejoin="round" d="M4 19V5m0 14h16M8 15l3-4 3 2 4-6" /></svg>} />
          <Pitch title="Découvrir ton prochain livre" desc="Explore les livres préférés de la communauté, les prix littéraires et des listes par genre."
            icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5"><circle cx="12" cy="12" r="8.5" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 9l-2 5-5 1 2-5 5-1z" /></svg>} />
          <Pitch title="Partager avec tes amis" desc="Suis tes amis, compare vos lectures, rejoins des clubs et publie tes propres listes."
            icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5"><circle cx="9" cy="8" r="3.2" /><path strokeLinecap="round" d="M3.5 19c.6-3 2.8-4.6 5.5-4.6S13.9 16 14.5 19M16 11a2.8 2.8 0 100-5.6M17 14.6c1.8.5 3.1 2 3.5 4.4" /></svg>} />
        </div>
      </section>

      {/* Rangées de livres : jamais deux fois le même */}
      {popular.length > 0 && (
        <section className="mx-auto w-full max-w-5xl px-6 pb-10 md:px-10">
          <SectionHead title="Les plus lus sur Swena" />
          <BookRow books={popular} />
        </section>
      )}
      {rated.length > 0 && (
        <section className="mx-auto w-full max-w-5xl px-6 pb-10 md:px-10">
          <SectionHead title="Les mieux notés" href="/decouvrir/listes/top-500" more="Top 500" />
          <BookRow books={rated} rating />
        </section>
      )}

      {/* Listes */}
      {(top.length > 0 || members.length > 0 || prizes.length > 0) && (
        <section className="mx-auto w-full max-w-3xl px-6 pb-8 md:px-10">
          <SectionHead title="Listes" href="/decouvrir/listes" more="Toutes les listes" />
          <ul>
            {top.length > 0 && <ListLine href="/decouvrir/listes/top-500" title="Top 500 Swena" sub={`${top.length} livres · classé par note moyenne, mis à jour automatiquement`} covers={top.slice(0, 5).map((r) => ({ url: r.book!.cover, title: r.book!.title }))} />}
            {members.map((l) => <ListLine key={l.id} href={`/decouvrir/listes/m-${l.id}`} title={l.title} sub={`${l.count} livres · par ${l.owner}${l.likes ? ` · ${l.likes} j'aime` : ""}`} covers={l.covers.map((url) => ({ url, title: l.title }))} />)}
            {prizes.map(({ l, found }) => <ListLine key={l.slug} href={`/decouvrir/listes/${l.slug}`} title={l.title} sub={`${found.length} dans Swena`} covers={found.slice(0, 5).map((r) => ({ url: r.book!.cover, title: r.book!.title }))} />)}
          </ul>
        </section>
      )}

      {/* Un avant-goût de l'appli */}
      <div className="mt-6 border-t border-line bg-violet-soft/30">
        <LandingShowcase books={showcaseBooks} quotes={quotes} />
      </div>

      {/* Chiffres réels de la communauté */}
      {stats && (
        <section className="border-y border-line px-6 py-12 md:px-10">
          <div className="mx-auto grid max-w-4xl grid-cols-2 gap-y-8 text-center md:grid-cols-4">
            {[[stats.members, "lecteurs"], [stats.books, "livres"], [stats.completed, "lectures terminées"], [stats.pages, "pages lues"]].map(([n, l]) => (
              <div key={l as string}>
                <p className="font-serif text-[34px] font-black leading-none text-ink md:text-[42px]">{(n as number).toLocaleString("fr-FR")}</p>
                <p className="mt-2 text-[12.5px] font-medium text-muted">{l}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Appel final */}
      <section className="mx-auto flex max-w-2xl flex-col items-center gap-6 px-6 py-20 text-center">
        <h2 className="font-serif text-[30px] font-black leading-tight text-ink md:text-4xl">Ta prochaine lecture commence ici</h2>
        <p className="max-w-md text-[14.5px] leading-relaxed text-muted">Crée ton compte, ajoute ton livre en cours et note ta première session dès ce soir.</p>
        <Link href="/register" className="rounded-2xl bg-violet px-9 py-4 text-[15.5px] font-semibold text-cream transition-opacity hover:opacity-85">Créer mon compte gratuitement</Link>
      </section>

      <SiteFooter />
    </div>
  );
}
