import Link from "next/link";
import CookieLink from "./CookieLink";

export const CONTACT_EMAIL = "swena.contact@gmail.com";

/* ── Logo Swena (nuage + mot) ──────────────────────────────────────────── */
export function SwenaWordmark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 308 70" xmlns="http://www.w3.org/2000/svg" className={className} role="img" aria-label="Swena">
      <g transform="translate(0,6) scale(0.71)" className="fill-[#8b79be] dark:fill-[#9b89cf]">
        <path d="M8,68 C2,68 0,64 0,60 C0,52 4,48 12,48 C10,38 16,32 26,32 C24,24 30,18 40,18 C50,18 56,24 58,32 C62,30 70,30 74,36 C82,32 92,38 90,48 C90,56 86,64 78,66 C78,68 76,68 70,68 Z" />
        <path d="M22,17 L22.6,19.4 L25,20 L22.6,20.6 L22,23 L21.4,20.6 L19,20 L21.4,19.4 Z" />
        <path d="M42,2 L42.8,5.2 L46,6 L42.8,6.8 L42,10 L41.2,6.8 L38,6 L41.2,5.2 Z" />
        <path d="M68,15 L68.6,17.4 L71,18 L68.6,18.6 L68,21 L67.4,18.6 L65,18 L67.4,17.4 Z" />
      </g>
      <text x="87" y="50" fontFamily="Georgia, serif" fontWeight="700" fontSize="50" letterSpacing="-1.2" className="fill-[#2b2733] dark:fill-[#f0eade]">SWENA</text>
    </svg>
  );
}

const navLink =
  "rounded-xl px-3 py-2 text-[13px] font-medium text-ink-2 transition-colors duration-[140ms] hover:bg-card hover:text-ink";

/** En-tête des pages publiques (hors connexion) : logo, menu, connexion / inscription. */
export function SiteHeader({ current }: { current?: "login" | "register" | "faq" | "home" }) {
  return (
    <header className="sticky top-0 z-50 border-b border-line bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3 md:px-10">
        <Link href="/" aria-label="Swena, accueil" className="shrink-0">
          <SwenaWordmark className="h-7 w-auto md:h-8" />
        </Link>

        <nav aria-label="Menu principal" className="hidden items-center gap-1 md:flex">
          <Link href="/" className={`${navLink} ${current === "home" ? "text-ink" : ""}`}>Découvrir</Link>
          <Link href="/faq" className={`${navLink} ${current === "faq" ? "text-ink" : ""}`}>FAQ</Link>
          <a href={`mailto:${CONTACT_EMAIL}`} className={navLink}>Contact</a>
        </nav>

        <div className="flex items-center gap-1.5 md:gap-2">
          <Link
            href="/login"
            className={`whitespace-nowrap rounded-xl px-2.5 py-2 text-[12.5px] font-medium md:px-3.5 md:text-[13px] transition-colors duration-[140ms] hover:bg-card hover:text-ink ${
              current === "login" ? "bg-card text-ink" : "text-ink-2"
            }`}
          >
            Se connecter
          </Link>
          <Link
            href="/register"
            className={`whitespace-nowrap rounded-xl px-3 py-2 text-[12.5px] font-semibold md:px-3.5 md:text-[13px] transition-[opacity,transform] duration-[140ms] hover:opacity-85 active:scale-[0.97] ${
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
