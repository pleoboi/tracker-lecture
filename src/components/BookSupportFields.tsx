"use client";

import { FieldLabel } from "./ui";

export type ReadFormat = "papier" | "liseuse" | "application" | "audio" | "autre";

export const READ_FORMATS: { value: ReadFormat; label: string; hint: string }[] = [
  { value: "papier", label: "Papier", hint: "Livre physique" },
  { value: "liseuse", label: "Liseuse", hint: "Kindle, Kobo…" },
  { value: "application", label: "Application", hint: "Téléphone, tablette, ordinateur" },
  { value: "audio", label: "Audio", hint: "Livre audio" },
  { value: "autre", label: "Autre", hint: "PDF, bibliothèque…" },
];

export const formatLabel = (f?: string | null) => READ_FORMATS.find((x) => x.value === f)?.label ?? null;

/**
 * Deux questions posées à l'ajout d'un livre : le support de lecture, et si l'exemplaire en papier est à moi
 * (sinon il est prêté, emprunté ou numérique).
 */
export default function BookSupportFields({
  format,
  onFormat,
  owned,
  onOwned,
}: {
  format: ReadFormat | null;
  onFormat: (f: ReadFormat | null) => void;
  owned: boolean;
  onOwned: (v: boolean) => void;
}) {
  const chip = (on: boolean) =>
    `rounded-full border px-2 py-2 text-center text-xs font-semibold transition-colors ${on ? "border-violet bg-violet-soft text-violet-deep" : "border-line bg-card text-muted hover:border-violet/40"}`;
  const current = READ_FORMATS.find((f) => f.value === format);
  return (
    <>
      <div>
        <FieldLabel>Support de lecture (optionnel)</FieldLabel>
        <div className="grid grid-cols-3 gap-1.5">
          {READ_FORMATS.map((f) => (
            <button key={f.value} type="button" onClick={() => onFormat(format === f.value ? null : f.value)} className={chip(format === f.value)}>
              {f.label}
            </button>
          ))}
        </div>
        {current && <p className="mt-1.5 text-[11px] text-muted">{current.hint}</p>}
      </div>
      <div>
        <FieldLabel>Je l&apos;ai en papier</FieldLabel>
        <div className="grid grid-cols-3 gap-1.5">
          <button type="button" onClick={() => onOwned(true)} className={chip(owned)}>Oui</button>
          <button type="button" onClick={() => onOwned(false)} className={chip(!owned)}>Non</button>
        </div>
        <p className="mt-1.5 text-[11px] text-muted">{owned ? "Il est dans ta bibliothèque papier." : "Prêté, emprunté ou numérique."}</p>
      </div>
    </>
  );
}
