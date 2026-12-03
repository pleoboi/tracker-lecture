import { tidyTitle } from "./bookMatch";

export type CanonicalBook = { title: string; author: string | null; matched: boolean };

/**
 * Écriture « officielle » d'un livre : celle déjà utilisée par les autres membres (même livre, même
 * auteur, même numéro de tome). À appeler avant d'enregistrer un livre pour qu'il n'en existe qu'une version.
 * Si le service ne répond pas, on garde le titre nettoyé.
 */
export async function canonicalBooks(items: { title: string; author?: string | null }[]): Promise<CanonicalBook[]> {
  const fallback = items.map((i) => ({ title: tidyTitle(i.title), author: i.author ?? null, matched: false }));
  if (!items.length) return [];
  try {
    const res = await fetch("/api/books/canonical", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    });
    if (!res.ok) return fallback;
    const data = (await res.json()) as { results?: CanonicalBook[] };
    return data.results?.length === items.length ? data.results : fallback;
  } catch {
    return fallback;
  }
}

export async function canonicalBook(title: string, author?: string | null): Promise<CanonicalBook> {
  return (await canonicalBooks([{ title, author }]))[0];
}
