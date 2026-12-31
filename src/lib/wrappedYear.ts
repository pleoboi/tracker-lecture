/** Wrapped de l'année : ouvert le 1er janvier à 9 h, à l'heure du téléphone de chacun. */
export const WRAPPED_YEAR = 2026;
export const WRAPPED_YEAR_PATH = "/wrapped";
export const WRAPPED_YEAR_HOUR = 9;

export type WrappedCover = { title: string; cover: string | null };
export type WrappedBook = WrappedCover & { author: string; rating: number };

export interface WrappedYearData {
  year: number;
  name: string;
  avatar: string | null;
  mangaAvatar: string | null;
  /** Arrivée sur Swena : date, rang d'inscription, avant le lancement de juillet ou non. */
  joined: { date: string; rank: number; early: boolean };
  books: {
    pages: number;
    finished: number;
    covers: WrappedCover[];
    /** Place parmi ceux qui ont noté des pages cette année. */
    rank: number | null;
    readers: number;
    hours: { counts: number[]; peak: number; evening: number } | null;
    days: number;
    streak: { days: number; month: number } | null;
    /** Premier jour de la grille, puis un chiffre de 0 à 3 par jour. */
    heat: { start: string; levels: string };
    months: { month: number; pages: number }[];
    genres: { name: string; pct: number }[];
    genreCount: number;
    top: WrappedBook[];
    best: (WrappedBook & { days: number }) | null;
    author: { name: string; count: number; pages: number; covers: WrappedCover[] } | null;
  } | null;
  manga: {
    chapters: number;
    volumes: number;
    series: number;
    finished: number;
    days: number;
    top: (WrappedCover & { chapters: number; volumes: number })[];
    demographics: { label: string; pct: number; cover: string | null }[];
    genres: string[];
    record: { date: string; amount: number; around: { date: string; amount: number }[] } | null;
    characters: { name: string; image: string | null; series: string }[];
    favorites: (WrappedCover & { rating: number })[];
    average: number | null;
  } | null;
}

/** Moment d'ouverture, dans le fuseau du téléphone. */
export function wrappedYearOpensAt(): Date {
  return new Date(WRAPPED_YEAR + 1, 0, 1, WRAPPED_YEAR_HOUR);
}

export function wrappedYearOpen(now = new Date()): boolean {
  return now >= wrappedYearOpensAt();
}

/** Tout janvier : le Wrapped de l'année passe devant celui de décembre. */
export function wrappedYearSeason(now = new Date()): boolean {
  return now.getFullYear() === WRAPPED_YEAR + 1 && now.getMonth() === 0;
}

export const wrappedYearSeenKey = (userId: string) => `swena_wrapped_seen_${userId}_${WRAPPED_YEAR}`;
