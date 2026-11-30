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
  fx?: ("menuOpen" | "menuClose" | "closeModals")[];
  cta?: string;
  title: string;
  body: string;
};

type Device = { mobile: TourStep[]; desktop: TourStep[] };
export const TOURS = raw.tours as { books: Device; manga: Device };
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
