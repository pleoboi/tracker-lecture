import { authorWords } from "./bookMatch";

/**
 * Tri des couvertures trouvées sur le web : les moteurs (Google, Apple, Open Library) renvoient aussi des résumés,
 * des fiches de lecture, des livres d'autres auteurs et d'autres tomes. On ne garde que celles du bon livre.
 */

export type CoverCandidate = { title: string; subtitle?: string | null; authors: string[] };
export type WantedBook = { title: string; author?: string | null; tome?: number | null };

// (splitAuthors de lib/authors charge le client Supabase du navigateur : inutile côté serveur)
const splitNames = (a?: string | null) => (a || "").split(/\s*(?:&|,|;|\bet\b|\band\b|\/)\s*/i).filter((s) => s.length > 1);

const norm = (s: string) =>
  (s || "").toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

const VOL = /\b(?:tome|t|vol|volume|livre|book|partie|part)\.?\s*0*(\d{1,3})\b/i;
/** Livres écrits à propos du livre cherché, ou adaptations. */
const DERIVED = /\b(?:resume|rsum|summary|analyse|analysis|fiches? de lecture|questionnaire|synthese|guide d etude|guide de lecture|study guide|workbook|cahier|mettre en pratique|livre anime|livre audio|sonorise|raconte aux|pour les enfants|pour les bebes|d apres|coloriage|coffret|trilogie|integrale)\b/;

function volumeOf(title: string): number | null {
  const m = title.match(VOL) ?? title.match(/(?:#|\s)0*(\d{1,2})\s*$/);
  if (m) return Number(m[1]);
  const r = title.match(/\s([IVX]{2,5})\b/); // « La Roue du Temps XII »
  return r ? [...r[1]].reduce((n, c, i, a) => { const v: Record<string, number> = { I: 1, V: 5, X: 10 }; return n + (v[c] < (v[a[i + 1]] ?? 0) ? -v[c] : v[c]); }, 0) : null;
}
const withoutVolume = (t: string) => t.replace(VOL, " ").replace(/(?:#|\s)0*\d{1,2}\s*$/, " ");

/** Le titre entier, puis ses morceaux utiles : ce qui précède le sous-titre et, pour un tome, le titre du tome. */
function forms(title: string): string[] {
  const main = title.replace(/[([][^)\]]*[)\]]/g, " ");
  const parts = main.split(/\s*[:–—|/]\s*|\s+-\s+/).map((p) => norm(withoutVolume(p))).filter(Boolean);
  const out = [norm(withoutVolume(main)), parts[0]];
  if (volumeOf(title) != null && parts.length > 1) out.push(parts[parts.length - 1]);
  return [...new Set(out.filter((x): x is string => !!x))];
}

/** Même nom de famille et, quand les deux prénoms sont connus, même initiale (Frank Herbert n'est pas Brian Herbert). */
function authorMatches(wanted: string | null | undefined, found: string[]): boolean | null {
  const mine = splitNames(wanted).map(authorWords).filter((w) => w.length);
  const theirs = found.flatMap(splitNames).map(authorWords).filter((w) => w.length);
  if (!mine.length || !theirs.length) return null; // on ne sait pas
  return mine.some((m) => theirs.some((o) => {
    const name = m[m.length - 1];
    if (!o.includes(name)) return m.length > 1 && m.every((x) => o.includes(x));
    const first = m.filter((x) => x !== name), others = o.filter((x) => x !== name);
    return !first.length || !others.length || first.some((x) => others.some((y) => x[0] === y[0]));
  }));
}

/** 0 : ce n'est pas ce livre. 1 : même livre, titre un peu différent. 2 : même titre. */
export function coverScore(wanted: WantedBook, cand: CoverCandidate): 0 | 1 | 2 {
  const byAuthor = authorMatches(wanted.author, cand.authors);
  if (byAuthor === false) return 0;
  const full = `${cand.title} ${cand.subtitle ?? ""}`;
  if (DERIVED.test(norm(full)) && !DERIVED.test(norm(wanted.title))) return 0;

  const wv = wanted.tome ?? volumeOf(wanted.title), cv = volumeOf(cand.title);
  if (cv != null && cv !== (wv ?? 1)) return 0;

  const all = forms(wanted.title), c = forms(cand.title);
  // À partir du tome 2, le nom de la série seul désigne le tome 1 : il ne suffit pas
  const w = (wv ?? 1) > 1 && cv == null && all.length > 2 ? [all[0], all[all.length - 1]] : all;
  if (w[0] === c[0]) return 2;
  if (w.some((x) => c.includes(x))) return byAuthor === null ? 0 : cv != null && wv != null ? 2 : 1;
  if (byAuthor && w[0].split(" ").length > 1 && c[0].startsWith(w[0] + " ")) return 1;
  return 0;
}
