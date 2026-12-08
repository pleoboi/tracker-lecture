/**
 * Sagas : Goodreads met la série entre parenthèses dans le titre,
 * « Harry Potter and the Sorcerer's Stone (Harry Potter, #1) ».
 * On en tire le nom de la saga et le numéro du tome, et on garde le titre propre du livre.
 */

export type SeriesInfo = { title: string; series: string | null; number: number | null };

/** « Titre (Saga, #2) », « (Saga #2) », « (Saga, Tome 2) », « (Saga, #4 part 1) ». */
const SERIES_RE = /\s*[(\[]\s*([^()[\]]*?)\s*(?:,\s*|\s+)(?:#|book\s+|tome\s+|vol\.?\s*|volume\s+|livre\s+)(\d+(?:\.\d+)?)\s*(?:-\s*\d+)?(?:\s+part\s+\d+)?\s*[)\]]\s*$/i;

/** « Blue Lock, Tome 3 », « Les Rois maudits T02 », « 1Q84 - Partie 2 » : la saga est le début du titre, qui reste tel quel. */
const TOME_RE = /^(.{2,}?)\s*[,:\-–—]?\s*\b(?:tome|t|vol\.?|volume|partie|livre)\s*0*(\d+)\b/i;

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

export function parseSeries(rawTitle: string): SeriesInfo {
  const title = (rawTitle || "").trim();
  const m = title.match(SERIES_RE);
  if (!m) {
    const t = title.match(TOME_RE);
    const name = t?.[1].replace(/\s*\([^)]*\)\s*/g, " ").replace(/[\s,:\-–—]+$/, "").trim();
    if (t && name && name.length >= 2) return { title, series: name, number: parseInt(t[2], 10) };
    return { title, series: null, number: null };
  }
  const series = m[1].trim();
  const number = parseFloat(m[2]);
  let clean = title.slice(0, m.index).trim();
  if (!clean || !series || !Number.isFinite(number)) return { title, series: null, number: null };
  // Le titre est le nom de la saga elle-même (« Dune (Dune, #2) ») : sans numéro, les tomes se confondraient
  if (norm(clean) === norm(series) && number > 1) clean = `${clean}, tome ${number}`;
  return { title: clean, series, number };
}

/** « Tome 3 » ou « Tome 2,5 ». */
export function tomeLabel(n: number | string | null | undefined): string | null {
  if (n === null || n === undefined || n === "") return null;
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return null;
  return `Tome ${String(v).replace(".", ",")}`;
}
