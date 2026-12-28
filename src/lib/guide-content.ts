import raw from "./guide-content.json";

export type GuideSlide = {
  id: string;
  label: string;
  title: string;
  body: string;
  /** Identifiant de la capture (public/guide/<id>.jpg), ou null : carte de texte. */
  shot: string | null;
};

export const WHATS_NEW_SLIDES = raw.whatsNew as GuideSlide[];
export type TourStep = {
  id: string;
  /** Sélecteur CSS de l'élément à surligner ; absent = carte centrée. */
  target?: string;
  /** click : la personne touche l'élément ; next : bouton Suivant. */
  advance: "click" | "next";
  /** Laisse l'élément surligné utilisable (ex. taper dans un champ). */
  interactive?: boolean;
  /** Actions du shell à l'entrée de l'étape. */
  fx?: ("menuOpen" | "menuClose" | "closeModals" | "scrollTop")[];
  cta?: string;
  title: string;
  body: string;
  /** Guides de page : étape réservée au téléphone ou à l'ordinateur. */
  only?: "mobile" | "desktop";
  /** Texte ou élément propre à l'ordinateur (sinon ceux du téléphone). */
  bodyDesktop?: string;
  targetDesktop?: string;
  /** Étape sautée si l'élément n'est pas à l'écran (section vide, pas de données…). */
  optional?: boolean;
};

type Device = { mobile: TourStep[]; desktop: TourStep[] };
export const TOURS = raw.tours as { books: Device; manga: Device };

/** Mini-guide d'un onglet, lancé la première fois qu'on l'ouvre. */
export type PageGuide = { key: string; universe: "books" | "manga"; title: string; match: string; steps: TourStep[] };
export const PAGE_GUIDES = raw.pages as PageGuide[];

/** Étapes d'un guide de page pour l'appareil utilisé. */
export function stepsFor(steps: TourStep[], mobile: boolean): TourStep[] {
  return steps
    .filter((s) => !s.only || s.only === (mobile ? "mobile" : "desktop"))
    .map((s) => (mobile ? s : { ...s, body: s.bodyDesktop ?? s.body, target: s.targetDesktop ?? s.target }));
}

/** Guide de la page affichée (null si cette page n'en a pas). */
export function guideForPath(pathname: string, userId: string | undefined, manga: boolean): PageGuide | null {
  return PAGE_GUIDES.find((g) => {
    if ((g.universe === "manga") !== manga) return false;
    if (g.match.includes("{me}") && !userId) return false;
    return new RegExp(g.match.replace("{me}", userId ?? "")).test(pathname);
  }) ?? null;
}

export const guideSeenKey = (key: string, userId: string) => `swena_guide_${key}_${userId}`;
export const GUIDE_SHOTS = raw.shots as { id: string; path: string }[];

/** Empreinte courte d'un texte (djb2) : change dès qu'on modifie une nouveauté. */
function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/**
 * Version de la fenêtre de nouveautés, calculée sur son contenu : ajouter ou
 * modifier une nouveauté la refait apparaître une fois chez chaque membre,
 * sans numéro à penser à incrémenter.
 */
export const WHATS_NEW_VERSION = hash(
  WHATS_NEW_SLIDES.map((s) => `${s.id}|${s.title}|${s.body}`).join("\n"),
);

export const guideShotUrl = (id: string) => `/guide/${id}.jpg`;
