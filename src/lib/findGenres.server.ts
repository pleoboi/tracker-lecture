import { adminSupabase } from "./push.server";
import { coreTitle, sameAuthor } from "./bookMatch";
import { hardcover, openLibrary } from "./bookSources.server";
import { genresFromSummary, isRealGenre, normalizeGenres } from "./genres";

const split = (s: string | null | undefined) => (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);
/** Sans « Roman », « Fiction », « Non-Fiction » : ce qui dit vraiment de quoi parle le livre. */
export const specificGenres = (g: string[]) => g.filter(isRealGenre);

type Query = { title: string; author: string; isbn?: string | null; summary?: string | null; /** Catégories Google Books déjà connues. */ categories?: string[]; year?: number | null; exceptId?: number };

/**
 * Genres d'un livre, toutes sources réunies : la fiche des autres membres, sinon Hardcover, Open Library et
 * Google Books. S'il manque encore des genres précis, on les déduit du résumé (fréquent pour les livres français récents).
 */
export async function findGenres({ title, author, isbn, summary, categories = [], year, exceptId }: Query): Promise<string[]> {
  const core = coreTitle(title);
  let mates = adminSupabase.from("books").select("title, author, genre, summary").ilike("title", `%${title.replace(/[%_]/g, "").slice(0, 40)}%`).limit(40);
  if (exceptId) mates = mates.neq("id", exceptId);
  const [{ data }, hc, ol] = await Promise.all([mates, hardcover(title, author, isbn ?? ""), openLibrary(title, author, isbn ?? "")]);
  const same = ((data ?? []) as { title: string; author: string | null; genre: string | null; summary: string | null }[])
    .filter((o) => coreTitle(o.title) === core && sameAuthor(o.author, author));
  const club = same.map((o) => split(o.genre)).sort((a, b) => specificGenres(b).length - specificGenres(a).length)[0] ?? [];
  if (specificGenres(club).length >= 2) return split(normalizeGenres(club).genre);

  const web = split(normalizeGenres([...categories, ...split(hc?.genre), ...(hc?.genre ? [] : split(ol?.genre))], { web: true }).genre);
  let all = split(normalizeGenres([...club, ...web]).genre);
  if (specificGenres(all).length < 2) {
    const text = summary || same.find((o) => o.summary)?.summary || "";
    all = split(normalizeGenres([...all, ...genresFromSummary(`${title}. ${text}`)]).genre);
  }
  // Roman récent sans autre genre connu : c'est de la littérature contemporaine
  if (!specificGenres(all).length && all.includes("Roman") && (year ?? 0) >= 1980) return split(normalizeGenres([...all, "Littérature contemporaine"]).genre);
  return all;
}
