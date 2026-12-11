"use client";

import { useEffect, useRef, useState } from "react";
import { READ_FORMATS, type ReadFormat } from "./BookSupportFields";

/**
 * Deux petits boutons de même taille sous la note : le support de lecture (menu dans le style de l'app)
 * et « Je le possède » (papier).
 */
export default function ReadSupportRow({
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
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("touchstart", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const current = READ_FORMATS.find((f) => f.value === format);
  const btn = (on: boolean) =>
    `flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold transition-colors ${on ? "border-violet bg-violet-soft text-violet-deep" : "border-line bg-card text-ink-2 hover:border-violet/50 hover:text-violet-deep"}`;

  return (
    <div className="flex items-center gap-2">
      <div ref={ref} className="relative flex-1">
        <button type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="listbox" aria-expanded={open} className={`${btn(!!current)} w-full`}>
          <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><path d="M4 21V5" /></svg>
          <span className="truncate">{current ? current.label : "Support"}</span>
          <svg className={`h-3 w-3 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 4.5 6 7.5l3-3" /></svg>
        </button>
        {open && (
          <div role="listbox" className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-2xl border border-line bg-card p-1 shadow-[0_12px_32px_rgba(0,0,0,0.18)]">
            {READ_FORMATS.map((f) => {
              const on = f.value === format;
              return (
                <button
                  key={f.value}
                  type="button"
                  role="option"
                  aria-selected={on}
                  onClick={() => { onFormat(on ? null : f.value); setOpen(false); }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[12.5px] font-medium transition-colors ${on ? "bg-violet-soft text-violet-deep" : "text-ink hover:bg-violet-soft/60"}`}
                >
                  <span className="min-w-0">
                    {f.label}
                    <span className="block text-[10.5px] font-normal text-muted">{f.hint}</span>
                  </span>
                  {on && <svg viewBox="0 0 12 12" className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m2.5 6.2 2.3 2.3 4.7-5" /></svg>}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <button type="button" onClick={() => onOwned(!owned)} aria-pressed={owned} className={btn(owned)}>
        {owned ? (
          <svg viewBox="0 0 12 12" className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m2.5 6.2 2.3 2.3 4.7-5" /></svg>
        ) : (
          <svg viewBox="0 0 12 12" className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M6 2.5v7M2.5 6h7" /></svg>
        )}
        <span className="truncate">Je le possède</span>
      </button>
    </div>
  );
}
