"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import type { Book } from "../lib/types";
import { localISO } from "../lib/books";
import { Cover } from "./ui";

type LogLite = { date: string; book_id: number; pages_read?: number | null };

const MONTHS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const DAYS = ["L", "M", "M", "J", "V", "S", "D"];

/**
 * Calendrier des lectures, en plein écran pour que les couvertures soient grandes : chaque jour affiche
 * la couverture du livre lu. S'il y en a plusieurs ce jour-là, les autres dépassent derrière la première ;
 * un appui fait passer au suivant.
 */
export default function ReadingCalendar({ open, onClose, logs, books }: { open: boolean; onClose: () => void; logs: LogLite[]; books: Book[] }) {
  const today = localISO();
  const [cursor, setCursor] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }));
  const [turn, setTurn] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  const byDay = useMemo(() => {
    const bookMap = new Map(books.map((b) => [b.id, b]));
    const map = new Map<string, Book[]>();
    for (const l of logs) {
      const b = bookMap.get(l.book_id);
      if (!b) continue;
      const list = map.get(l.date) ?? [];
      if (!list.some((x) => x.id === b.id)) list.push(b);
      map.set(l.date, list);
    }
    return map;
  }, [logs, books]);

  // Pages lues, par jour et par livre
  const pagesByDayBook = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of logs) m.set(`${l.date}|${l.book_id}`, (m.get(`${l.date}|${l.book_id}`) ?? 0) + (l.pages_read ?? 0));
    return m;
  }, [logs]);

  if (!open || typeof document === "undefined") return null;

  const first = new Date(cursor.y, cursor.m, 1);
  const offset = (first.getDay() + 6) % 7; // lundi en premier
  const daysInMonth = new Date(cursor.y, cursor.m + 1, 0).getDate();
  const prefix = `${cursor.y}-${String(cursor.m + 1).padStart(2, "0")}`;
  const cells: (string | null)[] = [
    ...Array(offset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${prefix}-${String(i + 1).padStart(2, "0")}`),
  ];

  const monthDays = [...byDay.keys()].filter((d) => d.startsWith(prefix));
  const monthBooks = new Set(monthDays.flatMap((d) => byDay.get(d)!.map((b) => b.id)));

  const ordered = (d: string) => {
    const list = byDay.get(d) ?? [];
    const k = list.length ? (turn[d] ?? 0) % list.length : 0;
    return [...list.slice(k), ...list.slice(0, k)];
  };
  const move = (delta: number) => {
    const d = new Date(cursor.y, cursor.m + delta, 1);
    setCursor({ y: d.getFullYear(), m: d.getMonth() });
  };
  const isCurrent = cursor.y === Number(today.slice(0, 4)) && cursor.m === Number(today.slice(5, 7)) - 1;
  const sel = selected && selected.startsWith(prefix) && byDay.has(selected) ? ordered(selected)[0] : null;
  const selPages = sel && selected ? pagesByDayBook.get(`${selected}|${sel.id}`) ?? 0 : 0;

  return createPortal(
    <div className="fixed inset-0 z-[60] flex justify-center bg-paper">
      <div className="animate-fadeIn flex h-full w-full max-w-2xl flex-col">
        <div className="flex shrink-0 items-center justify-between px-3 pb-2 pt-[calc(0.75rem+var(--sat))]">
          <h2 className="font-serif text-2xl font-black text-ink">Mes lectures</h2>
          <button onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-card text-ink-2 hover:text-ink" aria-label="Fermer">✕</button>
        </div>

        <div className="flex shrink-0 items-center justify-between px-3 pb-1">
          <button type="button" onClick={() => move(-1)} aria-label="Mois précédent" className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-card text-ink-2 hover:text-ink">‹</button>
          <div className="text-center">
            <p className="font-serif text-[17px] font-semibold text-ink">{MONTHS[cursor.m]} {cursor.y}</p>
            <p className="text-[11.5px] text-muted">
              {monthDays.length === 0 ? "Aucune lecture ce mois-ci" : `${monthDays.length} jour${monthDays.length > 1 ? "s" : ""} de lecture · ${monthBooks.size} livre${monthBooks.size > 1 ? "s" : ""}`}
            </p>
          </div>
          <button type="button" onClick={() => move(1)} disabled={isCurrent} aria-label="Mois suivant" className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-card text-ink-2 hover:text-ink disabled:opacity-30">›</button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-4 pt-2 [touch-action:pan-y]">
          <div className="grid grid-cols-7 gap-x-2 gap-y-2.5">
            {DAYS.map((d, i) => (
              <div key={i} className="pb-0.5 text-center text-[10px] font-bold uppercase text-muted">{d}</div>
            ))}
            {cells.map((d, i) => {
              if (!d) return <div key={`e${i}`} />;
              const list = ordered(d);
              const n = list.length;
              const day = Number(d.slice(8));
              const isToday = d === today;
              if (n === 0) {
                return (
                  <div key={d} className={`flex aspect-[2/3] items-end justify-start rounded-lg pb-1 pl-1.5 font-serif text-[15px] font-bold leading-none ${isToday ? "border-2 border-dashed border-violet text-violet-deep" : "bg-card/60 text-muted/60"}`}>
                    {day}
                  </div>
                );
              }
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => { setSelected(d); if (n > 1) setTurn((t) => ({ ...t, [d]: (t[d] ?? 0) + 1 })); }}
                  className={`relative isolate aspect-[2/3] w-full ${n > 1 ? "z-10" : ""}`}
                  aria-label={`${day} : ${list[0].title}${n > 1 ? `, ${n} livres` : ""}`}
                >
                  {list.slice(1, 3).map((b, k) => (
                    <span key={b.id} className="absolute inset-0 origin-bottom-left overflow-hidden rounded-[3px] border border-line shadow-md" style={{ transform: `translate(${(k + 1) * 3}px, ${-(k + 1) * 2}px) rotate(${(k + 1) * 6}deg)`, zIndex: -k - 1, filter: `brightness(${0.92 - k * 0.1})` }}>
                      <Cover id={b.id} title={b.title} coverUrl={b.cover_url} className="h-full w-full" rounded="rounded-none" />
                    </span>
                  ))}
                  <span className={`absolute inset-0 overflow-hidden rounded-[3px] border shadow-md ${selected === d ? "border-violet ring-2 ring-violet/50" : "border-line"}`}>
                    <Cover id={list[0].id} title={list[0].title} coverUrl={list[0].cover_url} className="h-full w-full" rounded="rounded-none" />
                  </span>
                  <span className="pointer-events-none absolute inset-x-0 bottom-0 h-8 rounded-b-lg bg-gradient-to-t from-black/75 to-transparent" />
                  <span className="pointer-events-none absolute bottom-1 left-1.5 font-serif text-[15px] font-black leading-none text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.6)]">{day}</span>
                  {n > 1 && <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-paper bg-violet px-1 text-[10px] font-bold leading-none text-cream shadow">{n}</span>}
                </button>
              );
            })}
          </div>
        </div>

        {sel && selected && (
          <div className="shrink-0 border-t border-line bg-paper px-3 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-card px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-ink">{sel.title}</p>
                {selPages > 0 && <p className="text-[12px] font-semibold text-violet-deep">{selPages.toLocaleString("fr-FR")} page{selPages > 1 ? "s" : ""} lue{selPages > 1 ? "s" : ""} ce jour-là</p>}
                <p className="text-[11px] text-muted">
                  {new Date(selected + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
                  {(byDay.get(selected)?.length ?? 0) > 1 ? " · touche pour voir l'autre livre" : ""}
                </p>
              </div>
              <Link href={`/livre/${sel.id}`} onClick={onClose} className="shrink-0 text-[12px] font-semibold text-violet-deep hover:underline">Voir</Link>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
