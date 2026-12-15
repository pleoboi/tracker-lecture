"use client";

import Link from "next/link";
import { PieChart, Pie, Cell, Treemap, ResponsiveContainer } from "recharts";
import type { Book } from "../lib/types";
import { isCompleted, isAbandoned } from "../lib/books";
import { isRealGenre } from "../lib/genres";
import { BOOK_PANEL, type PickFn } from "./BookSheet";

const SHADES = ["#6b4bb5", "#7c5cc4", "#9172d2", "#a98fe0", "#c0aeea"];

type CellProps = { x?: number; y?: number; width?: number; height?: number; name?: string; size?: number; list?: Book[]; i?: number; onPick: PickFn };
function GenreCell({ x = 0, y = 0, width = 0, height = 0, name = "", size = 0, list = [], i = 0, onPick }: CellProps) {
  if (width < 4 || height < 4) return null;
  const fill = SHADES[Math.min(i, SHADES.length - 1)];
  const light = i >= 3;
  return (
    <g onClick={() => onPick(`${name} (en papier)`, list)} style={{ cursor: "pointer" }}>
      <rect x={x} y={y} width={width} height={height} rx={6} fill={fill} />
      {width > 54 && height > 30 && (
        <>
          <text x={x + 8} y={y + 18} stroke="none" fill={light ? "#2b2140" : "#fff"} fontSize={11.5} fontWeight={600}>{name.length > Math.floor(width / 7) ? name.slice(0, Math.max(3, Math.floor(width / 7) - 1)) + "…" : name}</text>
          <text x={x + 8} y={y + 33} stroke="none" fill={light ? "#2b2140" : "#fff"} fillOpacity={0.8} fontSize={11}>{size}</text>
        </>
      )}
    </g>
  );
}

/**
 * Ma bibliothèque papier, dans les statistiques : même cadre que les autres graphiques.
 * Chaque barre, pastille ou ligne est cliquable et ouvre la liste des livres derrière le chiffre.
 */
export default function PaperStats({ books, onPick }: { books: Book[]; onPick: PickFn }) {
  const owned = books.filter((b) => b.owned_physical);

  if (owned.length === 0) {
    return (
      <div className={`flex items-center justify-between gap-3 ${BOOK_PANEL} p-4`}>
        <div className="min-w-0">
          <h3 className="font-serif text-[15px] font-medium text-ink">Ma bibliothèque papier</h3>
          <p className="text-[12px] text-muted">Coche les livres que tu possèdes pour voir leurs statistiques.</p>
        </div>
        <Link href="/bibliotheque/papier?choisir=1" className="shrink-0 rounded-full bg-violet px-3.5 py-1.5 text-[12px] font-semibold text-cream">Choisir</Link>
      </div>
    );
  }

  const read = owned.filter((b) => isCompleted(b));
  const reading = owned.filter((b) => !isCompleted(b) && !isAbandoned(b) && b.status !== "to-read");
  const toRead = owned.filter((b) => b.status === "to-read");
  const other = owned.filter((b) => !read.includes(b) && !reading.includes(b) && !toRead.includes(b));
  const lent = owned.filter((b) => b.lent_to);
  const pages = owned.reduce((n, b) => n + (b.pages || 0), 0);

  const group = (keys: (b: Book) => string[]) => {
    const m = new Map<string, Book[]>();
    owned.forEach((b) => keys(b).forEach((k) => m.set(k, [...(m.get(k) ?? []), b])));
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 5);
  };
  const genres = group((b) => (b.genre ? b.genre.split(/[,;]+/).map((g) => g.trim()).filter((g) => g && isRealGenre(g)) : []));
  const authors = group((b) => (b.author && b.author !== "Auteur inconnu" ? [b.author] : []));

  const segments = [
    { label: "Lus", list: read, fill: "#7c5cc4" },
    { label: "En cours", list: reading, fill: "#a98fe0" },
    { label: "À lire", list: toRead, fill: "#d3c6f0" },
    { label: "Autres", list: other, fill: "#e1dccf" },
  ].filter((s) => s.list.length > 0);

  return (
    <div className={`flex flex-col gap-4 ${BOOK_PANEL} p-4`}>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-serif text-[15px] font-medium text-ink">Ma bibliothèque papier</h3>
          <p className="text-[11.5px] text-muted">
            {Math.round((owned.length / Math.max(1, books.length)) * 100)} % de ta bibliothèque
            {pages > 0 ? ` · ${pages.toLocaleString("fr-FR").replace(/\s/g, " ")} pages` : ""}
          </p>
        </div>
        <button type="button" onClick={() => onPick("Mes livres en papier", owned)} className="text-right transition-opacity hover:opacity-70">
          <span className="font-serif text-xl font-black text-ink">{owned.length}</span>
          <span className="ml-1 text-[11px] font-medium text-muted">livre{owned.length > 1 ? "s" : ""}</span>
        </button>
      </div>

      {/* Anneau : où en sont mes livres en papier */}
      <div className="flex items-center gap-4">
        <div className="relative h-[140px] w-[140px] shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={segments.map((s) => ({ name: s.label, value: s.list.length, fill: s.fill, list: s.list }))}
                dataKey="value"
                innerRadius={44}
                outerRadius={66}
                paddingAngle={segments.length > 1 ? 3 : 0}
                stroke="none"
                cursor="pointer"
                onClick={(d) => { const x = d as unknown as { name: string; list: Book[] }; onPick(`${x.name} (en papier)`, x.list); }}
              >
                {segments.map((s) => <Cell key={s.label} fill={s.fill} />)}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-serif text-2xl font-black leading-none text-ink">{Math.round((read.length / owned.length) * 100)}<span className="text-sm">%</span></span>
            <span className="mt-0.5 text-[10px] font-medium text-muted">déjà lus</span>
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          {segments.map((s) => (
            <button key={s.label} type="button" onClick={() => onPick(`${s.label} (en papier)`, s.list)} className="flex items-center gap-2 text-left text-[12px] text-ink-2 hover:text-ink">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.fill }} />
              <span className="min-w-0 flex-1 truncate">{s.label}</span>
              <span className="nums font-semibold text-ink">{s.list.length}</span>
            </button>
          ))}
          {lent.length > 0 && (
            <button type="button" onClick={() => onPick("Prêtés en ce moment", lent)} className="flex items-center gap-2 text-left text-[12px] text-ink-2 hover:text-ink">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-violet" />
              <span className="min-w-0 flex-1 truncate">Prêtés</span>
              <span className="nums font-semibold text-ink">{lent.length}</span>
            </button>
          )}
        </div>
      </div>

      {/* Carte des genres : la surface de chaque case suit le nombre de livres */}
      {genres.length > 0 && (
        <div>
          <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-muted">Genres</p>
          <div className="h-[130px]">
            <ResponsiveContainer width="100%" height="100%">
              <Treemap
                data={genres.map(([name, list], i) => ({ name, size: list.length, list, i }))}
                dataKey="size"
                stroke="var(--color-card)"
                isAnimationActive={false}
                content={<GenreCell onPick={onPick} />}
              />
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {authors.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Auteurs</p>
          <div className="flex flex-wrap gap-1.5">
            {authors.map(([a, list]) => (
              <button key={a} type="button" onClick={() => onPick(a, list)} className="rounded-full border border-line px-2.5 py-1 text-[11.5px] text-ink-2 transition-colors hover:border-violet hover:text-violet-deep">
                {a} <span className="font-semibold text-ink">{list.length}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <Link href="/bibliotheque/papier" className="self-start text-[12px] font-semibold text-violet-deep hover:underline">Voir mon étagère →</Link>
    </div>
  );
}
