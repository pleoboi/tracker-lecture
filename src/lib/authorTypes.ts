// Types des fiches auteurs, partagés entre la route /api/authors et les pages.

export interface AuthorWork {
  key: string;
  title: string;
  year: number | null;
  coverUrl: string | null;
  editions: number;
  isbn: string | null;
  /** Autres titres du même livre (ex. titre anglais) : sert à ne pas proposer une traduction déjà présente. */
  aliases?: string[];
}

/** À augmenter quand les règles de la fiche changent : les fiches plus anciennes sont reconstruites. */
export const AUTHOR_CACHE_VERSION = 5;

export interface AuthorFacts {
  v?: number;
  birth?: string | null;
  birthPlace?: string | null;
  death?: string | null;
  deathPlace?: string | null;
  pseudonym?: string | null;
  awards?: string[];
  adaptations?: { title: string; year: number | null }[];
}

export interface AuthorInfo {
  name: string;
  description: string | null;
  bio: string | null;
  photo: string | null;
  facts: AuthorFacts;
  works: AuthorWork[];
}

/** Clé de la table authors : nom en minuscules, sans accents ni ponctuation. */
export const authorKey = (name: string) =>
  (name || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
