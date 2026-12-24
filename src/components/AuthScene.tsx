"use client";

import { useEffect, useState } from "react";
import { BOOK_PANEL } from "./BookSheet";
import { SiteHeader, SiteFooter } from "./SiteChrome";
import { LogoStacked } from "./SwenaLogo";

export type AuthUniverse = "livres" | "manga";

const QUOTES = [
  { text: "Un lecteur vit mille vies avant de mourir. Celui qui ne lit jamais n'en vit qu'une.", author: "George R. R. Martin" },
  { text: "On ne lit jamais un livre. On se lit à travers les livres.", author: "Romain Rolland" },
  { text: "Lire, c'est boire et manger. L'esprit qui ne lit pas maigrit comme le corps qui ne mange pas.", author: "Victor Hugo" },
];

// Étagère de dos de livres : hauteurs et largeurs fixes (pas d'aléatoire, rendu identique serveur/client).
const SPINES = [
  [58, 14], [72, 18], [64, 12], [80, 20], [54, 16], [68, 13], [76, 22], [60, 15], [84, 17], [66, 12],
  [74, 19], [56, 14], [70, 16], [82, 21], [62, 13], [78, 18], [58, 15], [72, 12], [66, 20], [80, 14],
  [60, 17], [76, 13], [68, 22], [54, 15], [74, 18], [64, 12], [82, 16], [70, 20], [58, 13], [78, 17],
];

function Shelf() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-0 overflow-hidden">
      <div className="mx-auto flex w-max items-end gap-[3px] px-2">
        {[...SPINES, ...SPINES].map(([h, w], i) => {
          const tone = [22, 34, 16, 28, 40, 20][i % 6];
          const base = i % 3 === 0 ? "var(--color-ink)" : "var(--color-violet)";
          return (
            <div key={i} className="relative rounded-t-[3px]"
              style={{ height: h, width: w, background: `color-mix(in srgb, ${base} ${tone}%, var(--color-paper))` }}>
              <span className="absolute inset-x-[3px] top-[18%] h-px bg-paper/60" />
              <span className="absolute inset-x-[3px] top-[24%] h-px bg-paper/40" />
            </div>
          );
        })}
      </div>
      <div className="h-2 bg-[color-mix(in_srgb,var(--color-ink)_30%,var(--color-paper))]" />
    </div>
  );
}

function MangaBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {/* Lignes de vitesse rayonnantes depuis le haut */}
      <div className="absolute left-1/2 top-[-40vh] h-[160vh] w-[160vh] -translate-x-1/2"
        style={{ background: "repeating-conic-gradient(from 0deg, color-mix(in srgb, var(--color-ink) 8%, transparent) 0deg 1.2deg, transparent 1.2deg 6deg)",
          maskImage: "radial-gradient(circle, transparent 18%, black 30%, transparent 62%)", WebkitMaskImage: "radial-gradient(circle, transparent 18%, black 30%, transparent 62%)" }} />
    </div>
  );
}

/**
 * Décor des écrans de connexion et d'inscription : univers Livres (étagère, citation)
 * ou Manga (trame, lignes de vitesse, typographie manga), au choix.
 */
export default function AuthScene({
  initial,
  chrome = true,
  current,
  children,
}: {
  initial?: AuthUniverse | null;
  /** En-tete et pied de page du site (desactives sur la page Bienvenue, deja connecte). */
  chrome?: boolean;
  current?: "login" | "register";
  children: (u: AuthUniverse) => React.ReactNode;
}) {
  const universe: AuthUniverse = initial ?? "livres";
  const [quote, setQuote] = useState(0);

  useEffect(() => {
    document.documentElement.classList.toggle("manga", universe === "manga");
    return () => { document.documentElement.classList.remove("manga"); };
  }, [universe]);

  useEffect(() => {
    const id = setInterval(() => setQuote((q) => (q + 1) % QUOTES.length), 7000);
    return () => clearInterval(id);
  }, []);

  const manga = universe === "manga";

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      {chrome && <SiteHeader current={current} />}
      <main className="relative flex flex-1 flex-col items-center justify-center px-5 pb-28 pt-8">
      {manga ? <MangaBackdrop /> : <Shelf />}

      <div className="relative z-10 w-full max-w-sm md:max-w-[860px]">
        <div className="mb-7 text-center md:mb-5">
          <h1 className="flex justify-center"><LogoStacked className="h-[88px] w-auto text-violet" title="Swena" /></h1>
          {manga ? (
            <p className="mx-auto mt-3 w-max -rotate-1 bg-violet px-3 py-1 text-[13px] font-bold uppercase tracking-wider text-cream">
              Chapitre après chapitre
            </p>
          ) : (
            <figure key={quote} className="animate-fadeIn mx-auto mt-3 max-w-[300px] md:hidden">
              <blockquote className="font-serif text-[14.5px] italic leading-snug text-ink-2">« {QUOTES[quote].text} »</blockquote>
              <figcaption className="mt-1 text-[11.5px] text-muted">{QUOTES[quote].author}</figcaption>
            </figure>
          )}
        </div>

        {children(universe)}
      </div>
      </main>
      {chrome && <SiteFooter />}
    </div>
  );
}

/** Cadre du formulaire selon l'univers : pile de pages (livres) ou case encrée (manga). */
export const authCardClass = (u: AuthUniverse) =>
  `flex flex-col gap-4 p-6 ${u === "manga" ? "manga-panel" : BOOK_PANEL}`;

const PERKS: { title: string; text: string; icon: React.ReactNode }[] = [
  {
    title: "Ta bibliothèque en ligne",
    text: "lus, en cours, à lire",
    icon: (<><path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z" /><path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z" /></>),
  },
  {
    title: "Objectifs et statistiques",
    text: "pages, livres, genres préférés",
    icon: (<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.2" /></>),
  },
  {
    title: "Quiz, citations et critiques",
    text: "pour garder la trace de chaque lecture",
    icon: (<><path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /><path d="M8 9h8M8 12.5h5" /></>),
  },
  {
    title: "Livres, manga et amis",
    text: "tes chapitres, les sorties, ta communauté",
    icon: (<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8" /><path d="M18 14.4a6.5 6.5 0 0 1 3.5 5.6" /></>),
  },
];

function MiniShelf() {
  const bars: [number, number][] = [[44, 12], [56, 14], [48, 11], [60, 13], [42, 15], [52, 12], [58, 14]];
  return (
    <div aria-hidden className="flex items-end gap-[3px]">
      {bars.map(([h, w], i) => (
        <span key={i} className="rounded-t-[3px]"
          style={{ height: h, width: w, background: `color-mix(in srgb, ${i % 3 === 0 ? "var(--color-ink)" : "var(--color-violet)"} ${[70, 55, 80, 45, 65, 75, 50][i]}%, var(--color-paper))` }} />
      ))}
    </div>
  );
}

/**
 * Écran en deux volets (ordinateur) : formulaire à gauche, présentation de
 * Swena à droite. Sur mobile, seul le formulaire est affiché.
 */
export function AuthSplit({
  u, eyebrow, title, cta, children,
}: {
  u: AuthUniverse;
  eyebrow: string;
  title: string;
  cta: { href: string; label: string };
  children: React.ReactNode;
}) {
  const frame = u === "manga" ? "manga-panel" : BOOK_PANEL;
  return (
    <div className={`grid grid-cols-1 md:grid-cols-[1fr_1fr] ${frame}`}>
      <div className="flex min-w-0 flex-col gap-4 p-6 md:p-8">{children}</div>
      <aside className="hidden flex-col justify-center gap-5 rounded-r-[inherit] border-l border-line bg-violet-soft/60 p-8 md:flex">
        <MiniShelf />
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-violet-deep">{eyebrow}</p>
          <h2 className="mt-1.5 font-serif text-[26px] font-bold leading-tight text-ink">{title}</h2>
        </div>
        <ul className="flex flex-col gap-3">
          {PERKS.map((p) => (
            <li key={p.title} className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-paper text-violet-deep shadow-[0_1px_0_color-mix(in_srgb,var(--color-ink)_6%,transparent)] ring-1 ring-violet/15">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]" aria-hidden="true">
                  {p.icon}
                </svg>
              </span>
              <p className="pt-1 text-[13px] leading-snug text-ink-2">
                <span className="font-semibold text-ink">{p.title}</span>
                <span className="block text-muted">{p.text}</span>
              </p>
            </li>
          ))}
        </ul>
        <a href={cta.href}
          className="rounded-full bg-violet px-5 py-3 text-center text-sm font-semibold text-cream transition-[transform,opacity] duration-[140ms] ease-[cubic-bezier(0.32,0.72,0,1)] hover:scale-[1.02] active:scale-[0.98]">
          {cta.label}
        </a>
      </aside>
    </div>
  );
}
