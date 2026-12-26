"use client";

/** Réponse de /api/admin/completer { action: "suggest" }. */
export type Suggestion = {
  genre: string | null; hints: Hint[]; cover: string | null; genreFrom: string | null; coverFrom: string | null;
  readers: number | null; matched: string | null; raw: string[]; hardcoverOff: boolean; hardcoverError?: string | null;
  extras: Fill;
};
/** Genres suggérés, avec la raison affichée. */
export type Hint = { label: string; genres: string[] };
/** Infos absentes de la fiche que Hardcover connaît. */
export type Fill = { pages?: number; year?: number; series?: string; seriesNumber?: number | null; summary?: string };
export type FillKey = "pages" | "year" | "series" | "summary";

const KEYS: FillKey[] = ["pages", "year", "series", "summary"];
const clash = (g: string, sel: string[]) =>
  (g === "Non-Fiction" && (sel.includes("Fiction") || sel.includes("Roman"))) || ((g === "Fiction" || g === "Roman") && sel.includes("Non-Fiction"));

/** Genres pas encore retenus, sans contredire l'étiquette Fiction / Non-Fiction déjà en place. */
export const addable = (list: string[], sel: string[]) => list.filter((g) => !sel.includes(g) && !clash(g, sel));

/** Coché d'office : pages, année, résumé. La série reste au choix (Hardcover donne souvent son nom anglais). */
export const defaultPicks = (f: Fill | undefined): FillKey[] => KEYS.filter((k) => k !== "series" && f?.[k] != null);

/** Seulement les infos cochées, prêtes à envoyer. */
export function pickFill(f: Fill | undefined, picks: FillKey[]): Fill | undefined {
  if (!f) return undefined;
  const out: Fill = {};
  if (picks.includes("pages") && f.pages) out.pages = f.pages;
  if (picks.includes("year") && f.year) out.year = f.year;
  if (picks.includes("summary") && f.summary) out.summary = f.summary;
  if (picks.includes("series") && f.series) { out.series = f.series; out.seriesNumber = f.seriesNumber ?? null; }
  return Object.keys(out).length ? out : undefined;
}

/** Autres pistes (auteur, résumé, ambiance), rangées par raison : on ajoute d'un appui, un par un ou tout le groupe. */
export function HintGenres({ hints, sel, onAdd }: { hints: Hint[]; sel: string[]; onAdd: (g: string[]) => void }) {
  return hints.map((h) => {
    const rest = addable(h.genres, sel);
    if (!rest.length) return null;
    return (
      <div key={h.label} className="mt-2.5">
        <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-muted">
          <span>{h.label}</span>
          {rest.length > 1 && <button type="button" onClick={() => onAdd(rest)} className="shrink-0 text-violet-deep underline underline-offset-2">Tout prendre</button>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {rest.map((g) => (
            <button key={g} type="button" onClick={() => onAdd([g])} className="rounded-full border border-dashed border-violet/60 px-2.5 py-1 text-[12px] font-semibold text-ink-2 hover:border-violet hover:text-ink">+ {g}</button>
          ))}
        </div>
      </div>
    );
  });
}

/** Infos manquantes de la fiche : on touche pour prendre ou laisser. */
export function FillPicker({ extras, picks, onChange }: { extras: Fill | undefined; picks: FillKey[]; onChange: (p: FillKey[]) => void }) {
  if (!extras) return null;
  const label: Record<FillKey, string | null> = {
    pages: extras.pages ? `${extras.pages} pages` : null,
    year: extras.year ? `Paru en ${extras.year}` : null,
    series: extras.series ? `Série : ${extras.series}${extras.seriesNumber != null ? `, tome ${extras.seriesNumber}` : ""}` : null,
    summary: extras.summary ? `Résumé : ${extras.summary.slice(0, 90)}…` : null,
  };
  const keys = KEYS.filter((k) => label[k]);
  if (!keys.length) return null;
  return (
    <div className="mt-2.5">
      <div className="mb-1.5 text-[11px] font-semibold text-muted">Infos manquantes sur la fiche</div>
      <div className="flex flex-wrap gap-1.5">
        {keys.map((k) => {
          const on = picks.includes(k);
          return (
            <button key={k} type="button" aria-pressed={on} onClick={() => onChange(on ? picks.filter((x) => x !== k) : [...picks, k])}
              className={`rounded-lg border px-2.5 py-1 text-left text-[12px] font-semibold ${on ? "border-violet text-violet-deep" : "border-line text-muted"}`}>
              {on ? "✓ " : "+ "}{label[k]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
