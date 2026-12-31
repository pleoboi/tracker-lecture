import Link from "next/link";
import { SiteHeader, SiteFooter } from "../../components/SiteChrome";
import InstallGuide from "../../components/InstallGuide";

/** Guide pas à pas pour installer Swena comme une appli (l'ordre des explications dépend de ton appareil). */
export default function InstallerPage() {
  return (
    <div className="min-h-dvh bg-paper">
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-5 pb-20 pt-10">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-deep">Installation</p>
        <h1 className="mt-1.5 font-serif text-[34px] font-black leading-tight text-ink">Installe Swena sur ton téléphone</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-muted">
          Swena est un site qui devient une vraie appli une fois ajouté à ton écran d&apos;accueil : une icône, le plein écran, et les notifications (messages, clubs, amis). Ça prend moins d&apos;une minute, et c&apos;est gratuit.
        </p>

        <InstallGuide />

        <div className="mt-6 text-center">
          <Link href="/accueil" className="text-[13px] font-semibold text-violet-deep hover:underline">Retour à Swena</Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
