import Link from "next/link";
import CookieLink from "./CookieLink";
import { LogoLockup } from "./SwenaLogo";

export const CONTACT_EMAIL = "swena.contact@gmail.com";

/* ── Logo Swena (nuage + mot) : tracés officiels, voir SwenaLogo.tsx ──────── */
export function SwenaWordmark({ className = "" }: { className?: string }) {
  return <LogoLockup className={className} />;
}

const navLink =
  "rounded-xl px-3 py-2 text-[13px] font-medium text-ink-2 transition-colors duration-[140ms] hover:bg-card hover:text-ink";

/** En-tête des pages publiques (hors connexion) : logo, menu, connexion / inscription. */
export function SiteHeader({ current }: { current?: "login" | "register" | "faq" | "home" }) {
  return (
    <header className="sticky top-0 z-50 border-b border-line bg-paper" style={{ paddingTop: "var(--sat)" }}>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 min-[420px]:px-5 md:gap-4 md:px-10">
        <Link href="/" aria-label="Swena, accueil" className={`shrink-0 ${current === "home" ? "logo-on-scroll" : ""}`}>
          <SwenaWordmark className="h-[18px] w-auto min-[400px]:h-[22px] min-[430px]:h-[26px] md:h-8" />
        </Link>

        <nav aria-label="Menu principal" className="hidden items-center gap-1 md:flex">
          <Link href="/" className={`${navLink} ${current === "home" ? "text-ink" : ""}`}>Découvrir</Link>
          <Link href="/decouvrir/listes" className={navLink}>Listes</Link>
          <Link href="/faq" className={`${navLink} ${current === "faq" ? "text-ink" : ""}`}>FAQ</Link>
          <a href={`mailto:${CONTACT_EMAIL}`} className={navLink}>Contact</a>
        </nav>

        <div className="flex items-center gap-1.5 md:gap-2">
          <Link
            href="/login"
            className={`${current === "register" ? "max-[359px]:hidden " : ""}whitespace-nowrap rounded-xl px-2 py-2 text-[12.5px] font-medium min-[400px]:px-2.5 md:px-3.5 md:text-[13px] transition-colors duration-[140ms] hover:bg-card hover:text-ink ${
              current === "login" ? "bg-card text-ink" : "text-ink-2"
            }`}
          >
            Se connecter
          </Link>
          <Link
            href="/register"
            className={`${current === "login" ? "max-[359px]:hidden " : ""}whitespace-nowrap rounded-xl px-2.5 py-2 text-[12.5px] font-semibold min-[400px]:px-3 md:px-3.5 md:text-[13px] transition-[opacity,transform] duration-[140ms] hover:opacity-85 active:scale-[0.97] ${
              current === "register" ? "bg-violet-deep text-cream" : "bg-violet text-cream"
            }`}
          >
            Créer un compte
          </Link>
        </div>
      </div>
    </header>
  );
}

const footLink = "text-[12px] text-muted transition-colors duration-[140ms] hover:text-ink";

/** Pied de page des pages publiques : liens légaux, FAQ, contact, cookies. */
export function SiteFooter() {
  return (
    <footer className="relative z-10 border-t border-line bg-paper px-6 py-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 md:flex-row md:items-start md:justify-between">
        <div className="flex flex-col items-center gap-2 md:items-start">
          <SwenaWordmark className="h-6 w-auto opacity-70" />
          <p className="max-w-xs text-center text-[11.5px] leading-relaxed text-muted md:text-left">
            Le carnet de lecture de ton club : livres et manga, page après page.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-x-10 gap-y-2 text-center md:grid-cols-3 md:text-left">
          <div className="flex flex-col gap-2">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-ink-2">Swena</p>
            <Link href="/faq" className={footLink}>FAQ</Link>
            <a href={`mailto:${CONTACT_EMAIL}`} className={footLink}>Contact</a>
            <Link href="/register" className={footLink}>Créer un compte</Link>
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-ink-2">Légal</p>
            <Link href="/conditions" className={footLink}>Conditions d&apos;utilisation</Link>
            <Link href="/confidentialite" className={footLink}>Confidentialité</Link>
            <Link href="/mentions-legales" className={footLink}>Mentions légales</Link>
          </div>
          <div className="col-span-2 flex flex-col gap-2 md:col-span-1">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-ink-2">Données</p>
            <CookieLink className={footLink} />
          </div>
        </div>
      </div>

      <p className="mx-auto mt-6 max-w-6xl border-t border-line pt-4 text-center text-[11px] text-muted md:text-left">
        © {new Date().getFullYear()} Swena · {CONTACT_EMAIL}
      </p>
    </footer>
  );
}
