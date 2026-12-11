"use client";

import { useEffect, useRef, useState } from "react";

const MONTHS_FR = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const DAYS_FR = ["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"];

const fmt = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** Calendrier d'une seule date, même présentation que le sélecteur de période (DateRangePicker). */
export default function DatePicker({
  value,
  onChange,
  allowFuture = false,
  className = "",
}: {
  value: string;
  onChange: (iso: string) => void;
  allowFuture?: boolean;
  className?: string;
}) {
  const now = new Date();
  const today = fmt(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const [open, setOpen] = useState(false);
  const [temp, setTemp] = useState(value);
  const [year, setYear] = useState(Number((value || today).slice(0, 4)));
  const [month, setMonth] = useState(Number((value || today).slice(5, 7)));
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  const openCal = () => {
    setTemp(value);
    setYear(Number((value || today).slice(0, 4)));
    setMonth(Number((value || today).slice(5, 7)));
    setOpen(true);
  };
  const prev = () => { if (month === 1) { setMonth(12); setYear((y) => y - 1); } else setMonth((m) => m - 1); };
  const next = () => { if (month === 12) { setMonth(1); setYear((y) => y + 1); } else setMonth((m) => m + 1); };

  const first = new Date(year, month - 1, 1).getDay();
  const offset = first === 0 ? 6 : first - 1;
  const cells: (number | null)[] = [...Array(offset).fill(null), ...Array.from({ length: new Date(year, month, 0).getDate() }, (_, i) => i + 1)];

  const display = value ? `${value.slice(8)}/${value.slice(5, 7)}/${value.slice(0, 4)}` : "Choisir une date";

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={openCal}
        className={`rounded-lg border border-line bg-input px-2.5 py-1.5 text-left text-[12.5px] text-ink outline-none hover:border-violet ${className}`}
      >
        {display}
      </button>
      {open && (
        <div className="absolute left-0 top-10 z-50 w-72 rounded-2xl border border-line bg-paper p-4 shadow-2xl">
          <div className="mb-3 flex items-center justify-between">
            <button type="button" onClick={prev} className="flex h-7 w-7 items-center justify-center rounded-lg text-ink hover:bg-violet-soft">‹</button>
            <span className="text-sm font-semibold text-ink">{MONTHS_FR[month - 1]} {year}</span>
            <button type="button" onClick={next} className="flex h-7 w-7 items-center justify-center rounded-lg text-ink hover:bg-violet-soft">›</button>
          </div>
          <div className="mb-1 grid grid-cols-7 gap-0.5">
            {DAYS_FR.map((d) => <div key={d} className="text-center text-[10px] font-semibold uppercase text-muted">{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {cells.map((day, i) => {
              if (!day) return <div key={i} />;
              const iso = fmt(year, month, day);
              const future = !allowFuture && iso > today;
              const sel = temp === iso;
              return (
                <button
                  key={i}
                  type="button"
                  disabled={future}
                  onClick={() => setTemp(iso)}
                  className={`flex h-8 w-full items-center justify-center rounded-lg text-[12px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-25 ${
                    sel ? "bg-violet font-bold text-cream" : iso === today ? "border border-violet/40 text-violet-deep" : "text-ink hover:bg-violet-soft"
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
          <div className="mt-3 border-t border-line pt-3">
            <p className="mb-2.5 text-[11px] text-muted">{temp ? `Date : ${temp.slice(8)}/${temp.slice(5, 7)}/${temp.slice(0, 4)}` : "Clique sur une date"}</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setOpen(false)} className="flex-1 rounded-xl border border-line py-2 text-xs font-medium text-muted hover:border-violet/40 hover:text-ink">Annuler</button>
              <button type="button" disabled={!temp} onClick={() => { onChange(temp); setOpen(false); }} className="flex-1 rounded-xl bg-violet py-2 text-xs font-semibold text-cream disabled:opacity-40">Appliquer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
