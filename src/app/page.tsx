import Link from "next/link";
import { SiteHeader, SiteFooter } from "../components/SiteChrome";
import { publicCatalog, communityStats } from "../lib/publicData.server";
import { mostRead, norm, type CatalogBook } from "../lib/explore";
import { genresWithLists, genreSlug } from "../lib/curatedLists";
import { CANONICAL_GENRES } from "../lib/genres";
import { BookTile } from "../components/PublicBits";
import { ListLine } from "../components/explore/ListLines";
import { LogoStacked, LogoWord } from "../components/SwenaLogo";
import LandingShowcase from "../components/LandingShowcase";

export const revalidate = 600;

const cta = "inline-block rounded-2xl px-10 py-3.5 text-[16px] font-semibold transition-opacity hover:opacity-85";

export default async function LandingPage() {
  const [catalog, stats] = await Promise.all([
    publicCatalog().catch(() => [] as CatalogBook[]),
    communityStats().catch(() => null),
  ]);

  const popular = mostRead(catalog, 200);
  const hero = popular.slice(0, 6); // six sur ordinateur, quatre sur téléphone
  const mosaic = popular.slice(0, 24); // fond flouté du haut de page : décoratif

  // Livres des écrans d'exemple : un seul par auteur, jamais ceux du haut de page
  const authors = new Set(hero.map((b) => norm(b.author)));
  const examples = popular.filter((b) => b.pages > 180 && !authors.has(norm(b.author)) && !!authors.add(norm(b.author))).slice(0, 12);

  // Les deux genres où il y a le plus de livres
  const inGenre = (g: string) => catalog.filter((b) => b.genres.includes(g)).length;
  const genres = genresWithLists(catalog, CANONICAL_GENRES).map((g) => ({ ...g, total: inGenre(g.genre) })).sort((a, b) => b.total - a.total).slice(0, 2);

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <SiteHeader current="home" />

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
        <div className="relative mx-auto flex max-w-3xl flex-col items-center px-6 pb-11 pt-12 text-center md:pb-14 md:pt-20">
          <LogoStacked title="Swena" className="h-auto w-[190px] text-violet md:w-[270px]" />
          <h1 className="mt-7 font-serif text-[23px] font-extrabold leading-tight text-ink min-[400px]:text-[25px] md:text-[38px]">Suis chaque page que tu lis</h1>
          <Link href="/register" className={`mt-6 bg-violet text-cream ${cta}`}>Commencer</Link>
        </div>
        {hero.length > 0 && (
          <div className="relative mx-auto grid max-w-4xl grid-cols-4 gap-2.5 px-6 pb-14 sm:grid-cols-6 sm:gap-3 max-sm:[&>*:nth-child(n+5)]:hidden">
            {hero.map((b) => <BookTile key={b.key} book={b} />)}
          </div>
        )}
      </section>

      <LandingShowcase books={examples} />

      {genres.length > 0 && (
        <section className="border-t border-line">
          <div className="mx-auto w-full max-w-3xl px-6 py-12 md:px-10 md:py-16">
            <h2 className="font-serif text-[24px] font-black leading-tight text-ink md:text-[30px]">Une idée de lecture ?</h2>
            <ul className="mt-2">
              {genres.map(({ genre, books, total }) => (
                <ListLine key={genre} href={`/decouvrir/listes/${genreSlug(genre)}`} title={genre} sub={total > books.length ? `${books.length} livres sur ${total}` : `${books.length} livres`} covers={books.slice(0, 5).map((b) => ({ url: b.cover, title: b.title }))} />
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* D'où vient Swena */}
      <section className="relative overflow-hidden bg-[#3B1296] text-white">
        <div aria-hidden className="absolute inset-0 bg-cover bg-[position:100%_0%] md:bg-[position:100%_30%]" style={{ backgroundImage: "linear-gradient(100deg, #3B1296 45%, rgba(59,18,150,.35)), url(/wrapped/4.webp)" }} />
        <div className="relative mx-auto w-full max-w-5xl px-6 py-16 md:px-10 md:py-24">
          <h2 className="font-serif text-[28px] font-black leading-[1.12] md:text-[42px]">Swena, comme un rêve</h2>
          <div className="mt-5 flex max-w-xl flex-col gap-4 text-[15.5px] leading-relaxed text-white/90 md:text-[16.5px]">
            <p>Swena vient de <i className="font-semibold text-white">sueño</i>, « rêve » en espagnol. Parce qu&apos;un bon livre fait exactement ça : tu l&apos;ouvres, et tu pars ailleurs.</p>
            <p>Derrière Swena, il y a quelques jeunes qui aiment lire. On cherchait un endroit simple pour suivre nos lectures et en parler entre amis. On ne l&apos;a pas trouvé, alors on l&apos;a créé.</p>
            <p>Le site est tout récent : il est né en juillet 2026 et on le construit sur notre temps libre. Beaucoup de nouveautés viennent des idées de ceux qui l&apos;utilisent. En arrivant maintenant, tu participes à la suite.</p>
          </div>
          {stats && (
            <dl className="mt-9 grid max-w-xl grid-cols-2 gap-4 border-t border-white/25 pt-6">
              {([[stats.completed, "lectures terminées"], [stats.pages, "pages lues"]] as [number, string][]).map(([n, l]) => (
                <div key={l} className="flex flex-col-reverse justify-end">
                  <dt className="mt-1.5 text-[12px] leading-tight text-white/80">{l}</dt>
                  <dd className="font-serif text-[22px] font-black leading-none min-[400px]:text-[24px] md:text-[34px]">{n.toLocaleString("fr-FR")}</dd>
                </div>
              ))}
            </dl>
          )}
          <LogoWord className="mt-10 h-auto w-[120px]" />
        </div>
      </section>

      <section className="mx-auto flex max-w-2xl flex-col items-center px-6 py-16 text-center md:py-20">
        <h2 className="font-serif text-[28px] font-black leading-tight text-ink md:text-4xl">Ta prochaine lecture commence ici</h2>
        <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-muted">C&apos;est gratuit, sur téléphone et sur ordinateur.</p>
        <Link href="/register" className={`mt-6 bg-violet text-cream ${cta}`}>Commencer</Link>
      </section>

      <SiteFooter />
    </div>
  );
}
