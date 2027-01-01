import type { BadgeDef } from "./badges";
import { todayCollectors } from "./collector";

/** Où aller pour gagner un badge : une page, une fenêtre de l'app, ou le prochain livre à critiquer ou à noter. */
export type BadgeAction = { label: string; href?: string; event?: "swena:open-log" | "swena:open-add"; find?: "review" | "rating" };

const LOG: BadgeAction = { label: "Noter ma lecture", event: "swena:open-log" };
const REVIEW: BadgeAction = { label: "Écrire une critique", find: "review" };
const RATE: BadgeAction = { label: "Noter un livre", find: "rating" };
const BOOKS = "/bibliotheque";
const browse = (par: string) => `/communaute/parcourir?par=${par}`;

const BY_ID: Record<string, BadgeAction | null> = {
  "goal-set-pages": { label: "Définir mon objectif", href: "/dashboard#objectifs" },
  "goal-set-books": { label: "Définir mon objectif", href: "/dashboard#objectifs" },
  "perf-shorts": { label: "Voir les livres courts", href: browse("courts") },
  "perf-brick": { label: "Voir les gros livres", href: browse("paves") },
  "perf-brick2": { label: "Voir les gros livres", href: browse("paves") },
  "book-revived": { label: "Voir mes livres", href: BOOKS },
  "book-reread": { label: "Choisir un livre à relire", href: BOOKS },
  "author-contemp": { label: "Parcourir par année", href: browse("annee") },
  "author-classic": { label: "Parcourir par année", href: browse("annee") },
  "book-timetravel": { label: "Parcourir par année", href: browse("annee") },
  "note-quote": LOG,
  "rating-harsh": RATE,
  "rating-lover": RATE,
  "rating-balanced": RATE,
  "duo-soulmates": RATE,
  "duo-disagree": RATE,
  "duo-telepathy": { label: "Voir les lecteurs", href: "/membres" },
  "duo-advice": { label: "Choisir un livre à recommander", href: BOOKS },
  "social-generous": { label: "Choisir un livre à recommander", href: BOOKS },
  "social-liked": REVIEW,
  "social-id": { label: "Ajouter ma photo", href: "/compte?r=profil" },
  "social-archive": { label: "Ajouter un livre", event: "swena:open-add" },
  "social-influencer": { label: "Voir les lecteurs", href: "/membres" },
  "social-mentor": { label: "Trouver des lecteurs à suivre", href: "/membres" },
  "social-commenter": { label: "Voir l'activité", href: "/accueil" },
  "anniversary-1": null,
  "import-migrator": { label: "Importer mes livres", href: "/compte/outils" },
  "isbn-librarian": { label: "Voir mes livres", href: BOOKS },
};

export function badgeAction(def: BadgeDef): BadgeAction | null {
  if (def.masked) return null;
  if (def.id in BY_ID) return BY_ID[def.id];
  if (def.id.startsWith("paper-")) return { label: "Voir mes livres papier", href: "/bibliotheque/papier" };
  if (def.id.startsWith("saga-")) return { label: "Voir les sagas", href: browse("sagas") };
  switch (def.type) {
    case "genre_specific": return { label: "Voir ces livres", href: `${browse("genre")}&genre=${encodeURIComponent(def.name)}` };
    case "genre": return { label: "Choisir un genre", href: browse("genre") };
    case "author": return { label: "Choisir un auteur", href: browse("auteurs") };
    case "review": return REVIEW;
    case "goal":
    case "monthly_goal": return { label: "Voir mes objectifs", href: "/dashboard#objectifs" };
    case "challenge": return { label: "Voir les clubs", href: browse("clubs") };
    case "referral": return { label: "Inviter un ami", href: "/compte/outils" };
    // Un badge d'un seul jour : rien à faire avant le jour J
    case "event": return todayCollectors(new Set()).some((c) => c.def.id === def.id) ? LOG : null;
    default: return LOG;
  }
}
