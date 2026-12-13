import Link from "next/link";
import CookieLink from "./CookieLink";

export const CONTACT_EMAIL = "swena.contact@gmail.com";

/* ── Logo Swena (nuage + mot) ──────────────────────────────────────────── */
export function SwenaWordmark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 330 70" xmlns="http://www.w3.org/2000/svg" className={className} role="img" aria-label="Swena">
      <g transform="translate(-16,-6.2) scale(0.16)" className="fill-[#723fd1]">
        <path d="M450.0 373.0 L152.0 373.0 L142.0 371.4 L136.0 369.2 L129.0 365.1 L124.0 361.1 L119.0 355.8 L114.7 350.0 L109.6 341.0 L106.7 334.0 L102.5 319.0 L100.5 303.0 L100.2 293.0 L100.9 280.0 L103.8 262.0 L106.7 251.0 L110.7 240.0 L114.7 231.0 L120.0 221.2 L128.5 209.0 L135.5 201.0 L143.0 194.3 L151.0 188.8 L162.0 183.6 L170.0 181.7 L180.0 181.4 L188.0 182.7 L194.0 184.9 L202.5 190.0 L208.0 194.8 L214.1 202.0 L220.1 212.0 L224.6 223.0 L226.0 224.4 L228.0 224.5 L229.0 222.9 L233.7 205.0 L240.7 186.0 L249.8 168.0 L260.3 152.0 L266.0 144.9 L275.0 135.3 L288.0 124.6 L296.0 119.6 L302.0 116.6 L309.0 113.8 L317.0 111.6 L324.0 110.6 L335.0 110.7 L341.0 111.7 L348.0 113.6 L355.0 116.7 L362.0 120.8 L370.0 127.2 L374.6 132.0 L380.3 139.0 L386.0 148.2 L393.2 164.0 L398.2 181.0 L400.3 192.0 L401.6 204.0 L403.0 205.7 L404.0 206.1 L405.0 206.2 L406.0 205.5 L408.7 200.0 L415.8 188.0 L426.4 174.0 L438.0 162.6 L448.0 155.3 L455.0 151.5 L462.0 148.6 L468.0 146.8 L475.0 145.7 L487.0 145.9 L498.0 148.8 L509.0 154.7 L515.0 159.5 L519.4 164.0 L524.2 170.0 L528.2 176.0 L533.3 186.0 L536.4 194.0 L539.4 204.0 L541.4 214.0 L542.4 221.0 L543.5 237.0 L542.3 258.0 L539.3 276.0 L535.3 291.0 L531.3 303.0 L523.3 322.0 L518.0 332.0 L513.0 340.0 L504.1 351.0 L499.0 356.0 L491.0 362.2 L479.0 368.4 L473.0 370.4 L463.0 372.4 Z" />
        <path d="M593.0 373.0 L586.0 372.3 L583.0 371.4 L577.0 368.1 L573.0 364.6 L569.9 361.0 L565.6 354.0 L562.6 346.0 L560.5 337.0 L559.6 325.0 L560.6 312.0 L563.7 299.0 L567.9 288.0 L572.9 279.0 L578.9 271.0 L585.1 265.0 L593.0 259.8 L598.0 257.8 L603.0 256.7 L610.0 256.8 L616.0 258.5 L623.0 262.7 L629.0 269.3 L633.4 277.0 L636.3 285.0 L638.3 296.0 L638.5 311.0 L637.5 319.0 L635.2 329.0 L631.2 340.0 L625.3 351.0 L620.0 358.0 L614.0 364.0 L608.0 368.4 L602.0 371.3 Z" />
      </g>
      <text x="101" y="50" fontFamily="Georgia, serif" fontWeight="700" fontSize="50" letterSpacing="-1.2" className="fill-[#1c1720] dark:fill-[#e9ecef]">SWENA</text>
    </svg>
  );
}

const navLink =
  "rounded-xl px-3 py-2 text-[13px] font-medium text-ink-2 transition-colors duration-[140ms] hover:bg-card hover:text-ink";

/** En-tête des pages publiques (hors connexion) : logo, menu, connexion / inscription. */
export function SiteHeader({ current }: { current?: "login" | "register" | "faq" | "home" }) {
  return (
    <header className="sticky top-0 z-50 border-b border-line bg-paper" style={{ paddingTop: "var(--sat)" }}>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 min-[420px]:px-5 md:gap-4 md:px-10">
        <Link href="/" aria-label="Swena, accueil" className="shrink-0">
          <SwenaWordmark className="h-[22px] w-auto min-[380px]:h-6 min-[420px]:h-7 md:h-8" />
        </Link>

        <nav aria-label="Menu principal" className="hidden items-center gap-1 md:flex">
          <Link href="/" className={`${navLink} ${current === "home" ? "text-ink" : ""}`}>Découvrir</Link>
          <Link href="/faq" className={`${navLink} ${current === "faq" ? "text-ink" : ""}`}>FAQ</Link>
          <a href={`mailto:${CONTACT_EMAIL}`} className={navLink}>Contact</a>
        </nav>

        <div className="flex items-center gap-1.5 md:gap-2">
          <Link
            href="/login"
            className={`whitespace-nowrap rounded-xl px-2 py-2 text-[12.5px] font-medium min-[380px]:px-2.5 md:px-3.5 md:text-[13px] transition-colors duration-[140ms] hover:bg-card hover:text-ink ${
              current === "login" ? "bg-card text-ink" : "text-ink-2"
            }`}
          >
            Se connecter
          </Link>
          <Link
            href="/register"
            className={`whitespace-nowrap rounded-xl px-2.5 py-2 text-[12.5px] font-semibold min-[380px]:px-3 md:px-3.5 md:text-[13px] transition-[opacity,transform] duration-[140ms] hover:opacity-85 active:scale-[0.97] ${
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
