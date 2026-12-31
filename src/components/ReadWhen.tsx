"use client";

import { FieldLabel } from "./ui";
import { todayISO } from "../lib/books";
import { SPREAD_THRESHOLD } from "../lib/spreadPages";

export type When = "today" | "before";

/** Sans réponse : quelques pages d'un livre tout juste commencé sont celles du jour, sinon elles sont plus anciennes. */
export function defaultWhen(pages: number, startDate: string): When {
  return pages < SPREAD_THRESHOLD && (!startDate || startDate >= todayISO()) ? "today" : "before";
}

/** Livre ajouté en cours de route : les pages déjà lues sont-elles celles d'aujourd'hui ? */
export default function ReadWhen({ pages, value, onChange }: { pages: number; value: When; onChange: (w: When) => void }) {
  if (pages <= 0) return null;
  return (
    <div>
      <FieldLabel>Quand as-tu lu {pages > 1 ? `ces ${pages} pages` : "cette page"} ?</FieldLabel>
      <div className="grid grid-cols-2 gap-2" role="group">
        {([["today", "Aujourd'hui"], ["before", "Avant"]] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={value === id}
            onClick={() => onChange(id)}
            className={`rounded-xl border py-2.5 text-[13px] font-semibold transition-colors ${value === id ? "border-violet bg-violet-soft text-violet-deep" : "border-line bg-card text-muted hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-muted">
        {value === "today" ? "Elles comptent dans tes stats et le classement du jour." : "Elles ne comptent pas dans tes stats du jour."}
      </p>
    </div>
  );
}
