import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "../../components/SiteChrome";
import InstallGuide from "../../components/InstallGuide";
import { publicCatalog, inviterName } from "../../lib/publicData.server";
import { mostRead, type CatalogBook } from "../../lib/explore";
import RememberInvite from "./RememberInvite";

export const metadata: Metadata = {
  title: "Rejoins Swena, le carnet de lecture entre amis",
  description: "Suis tes lectures, importe ta bibliothèque et vois ce que lisent tes amis. Gratuit, sur téléphone et ordinateur.",
};

const icon = "h-5 w-5";
const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const FEATURES: { title: string; desc: string; icon: React.ReactNode }[] = [
  { title: "Suis tes lectures", desc: "Note les pages lues, vois ta progression, tes statistiques et tes objectifs.", icon: <svg viewBox="0 0 24 24" className={icon} {...stroke}><path d="M4 19V5m0 14h16M8 15l3-4 3 2 4-6" /></svg> },
  { title: "Importe ta bibliothèque", desc: "Tu viens de Goodreads ? Tu récupères ton historique. Sinon, cherche un livre ou scanne son code-barres.", icon: <svg viewBox="0 0 24 24" className={icon} {...stroke}><path d="M12 4v11M8 11l4 4 4-4M5 19h14" /></svg> },
  { title: "Lis avec tes amis", desc: "Vois ce qu'ils lisent, partage tes citations, discute et rejoins des clubs de lecture.", icon: <svg viewBox="0 0 24 24" className={icon} {...stroke}><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6M16 11a2.8 2.8 0 1 0 0-5.6M17 14.6c1.8.5 3.1 2 3.5 4.4" /></svg> },
  { title: "Livres et mangas", desc: "Un espace pour tes livres, un autre pour ta mangathèque et tes chapitres.", icon: <svg viewBox="0 0 24 24" className={icon} {...stroke}><path d="M12 6.5C10 5 7 4.6 4 5v13c3-.4 6 0 8 1.5 2-1.5 5-1.9 8-1.5V5c-3-.4-6 0-8 1.5zM12 6.5v13" /></svg> },
];

/** Page ouverte par le QR code et le lien d'invitation : ce qu'est Swena, créer son compte, l'installer. */
export default async function RejoindrePage({ searchParams }: { searchParams: Promise<{ [k: string]: string | string[] | undefined }> }) {
  const q = await searchParams;
  const ref = typeof q.ref === "string" ? q.ref : "";
  const universe = q.univers === "manga" ? "manga" : q.univers === "livres" ? "livres" : "";
  const [name, catalog] = await Promise.all([
    ref ? inviterName(ref).catch(() => null) : null,
    publicCatalog().catch(() => [] as CatalogBook[]),
  ]);
  const covers = mostRead(catalog, 40).filter((b) => b.cover).slice(0, 5);
  const params = new URLSearchParams();
  if (ref) params.set("ref", ref);
  if (universe) params.set("univers", universe);
  const register = `/register${params.size ? `?${params}` : ""}`;
  const cta = "inline-block rounded-2xl bg-violet px-8 py-3.5 text-[15.5px] font-semibold text-cream transition-opacity hover:opacity-85";

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      {ref && <RememberInvite inviter={ref} />}
      <SiteHeader />

      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pb-16">
        <section className="flex flex-col items-center pt-9 text-center md:pt-14">
          {covers.length === 5 && (
            <div aria-hidden className="mb-8 flex items-end justify-center">
              {covers.map((b, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={b.key} src={b.cover!} alt="" className="-mx-2 aspect-[2/3] w-[72px] rounded-lg border-2 border-paper object-cover shadow-lg md:w-[88px]"
                  style={{ transform: `translateY(${Math.abs(i - 2) * 7}px) rotate(${(i - 2) * 5}deg)`, zIndex: 3 - Math.abs(i - 2) }} />
              ))}
            </div>
          )}
          {ref && <p className="mb-3 rounded-full bg-violet-soft px-4 py-1.5 text-[13px] font-semibold text-violet-deep">{name ? `${name} t'invite sur Swena` : "Tu es invité sur Swena"}</p>}
          <h1 className="font-serif text-[28px] font-extrabold leading-[1.15] text-ink md:text-[40px]">Toutes tes lectures, au même endroit, avec tes amis</h1>
          <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-muted">
            Swena est un carnet de lecture pour garder une trace de ce que tu lis. C&apos;est gratuit, et ça s&apos;installe sur ton téléphone comme une appli.
          </p>
          <Link href={register} className={`mt-6 ${cta}`}>Créer mon compte</Link>
          <p className="mt-3 text-[12.5px] text-muted">Gratuit, en moins d&apos;une minute · <Link href="/login" className="font-semibold text-violet-deep hover:underline">J&apos;ai déjà un compte</Link></p>
        </section>

        <section className="mt-10 grid gap-3 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <div key={f.title} className="flex gap-3.5 rounded-2xl border border-line bg-card p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-soft text-violet-deep">{f.icon}</span>
              <div className="min-w-0">
                <h2 className="font-serif text-[16px] font-bold text-ink">{f.title}</h2>
                <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{f.desc}</p>
              </div>
            </div>
          ))}
        </section>

        <section className="mt-12">
          <h2 className="font-serif text-[24px] font-black leading-tight text-ink">Pourquoi Swena ?</h2>
          <div className="mt-3 flex flex-col gap-3 text-[14.5px] leading-relaxed text-ink-2">
            <p>On est quelques jeunes qui aiment lire, et on voulait un endroit simple pour suivre nos lectures et en parler entre amis. Alors on l&apos;a créé.</p>
            <p>On construit Swena sur notre temps libre, le soir et le week-end. Beaucoup de nouveautés viennent des idées de ceux qui l&apos;utilisent : si tu en as une, écris-nous, on lit tout.</p>
          </div>
        </section>

        <section id="installer" className="mt-12 scroll-mt-24">
          <h2 className="font-serif text-[24px] font-black leading-tight text-ink">Installe Swena sur ton téléphone</h2>
          <p className="mt-2 text-[14px] leading-relaxed text-muted">
            Pas besoin de l&apos;App Store ni du Play Store. <b className="text-ink">Crée d&apos;abord ton compte</b>, puis suis ces étapes : tu auras l&apos;icône, le plein écran et les notifications.
          </p>
          <InstallGuide />
        </section>

        <section className="mt-12 flex flex-col items-center rounded-3xl bg-violet-soft px-6 py-9 text-center">
          <h2 className="font-serif text-[22px] font-black leading-tight text-ink">Prêt à commencer ?</h2>
          <p className="mb-5 mt-1.5 text-[13.5px] text-muted">Crée ton compte et ajoute ton livre en cours.</p>
          <Link href={register} className={cta}>Créer mon compte</Link>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
