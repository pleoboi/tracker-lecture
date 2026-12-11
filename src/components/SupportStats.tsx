"use client";

import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts";
import type { Book } from "../lib/types";
import { isCompleted } from "../lib/books";
import { BOOK_PANEL, type PickFn } from "./BookSheet";
import { READ_FORMATS } from "./BookSupportFields";

const FILLS: Record<string, string> = {
  papier: "#6b4bb5",
  liseuse: "#9172d2",
  application: "#b8a3e6",
  audio: "#d6c9f2",
  autre: "#e1dccf",
};

/** Sur quels supports je lis : demi-anneau cliquable, chaque part ouvre la liste des livres. */
export default function SupportStats({ books, onPick }: { books: Book[]; onPick: PickFn }) {
  const withFormat = books.filter((b) => b.read_format);
  const parts = READ_FORMATS
    .map((f) => ({ ...f, list: withFormat.filter((b) => b.read_format === f.value), fill: FILLS[f.value] }))
    .filter((p) => p.list.length > 0);

  // Rien à montrer tant qu'aucun livre n'a de support renseigné
  if (parts.length === 0) return null;

  const top = [...parts].sort((a, b) => b.list.length - a.list.length)[0];
  const topShare = Math.round((top.list.length / withFormat.length) * 100);

  return (
    <div className={`flex flex-col gap-2 ${BOOK_PANEL} p-4`}>
      <div className="min-w-0">
        <h3 className="font-serif text-[15px] font-medium text-ink">Mes supports de lecture</h3>
        <p className="text-[11.5px] text-muted">
          {withFormat.length} livre{withFormat.length > 1 ? "s" : ""} renseigné{withFormat.length > 1 ? "s" : ""} sur {books.length}
        </p>
      </div>

      <div className="relative h-[120px] overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-[240px]">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={parts.map((p) => ({ name: p.label, value: p.list.length, list: p.list }))}
                dataKey="value"
                startAngle={180}
                endAngle={0}
                cy="50%"
                innerRadius="62%"
                outerRadius="92%"
                paddingAngle={parts.length > 1 ? 2 : 0}
                stroke="none"
                cursor="pointer"
                onClick={(d) => { const x = d as unknown as { name: string; list: Book[] }; onPick(x.name, x.list); }}
              >
                {parts.map((p) => <Cell key={p.value} fill={p.fill} />)}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center">
          <span className="font-serif text-2xl font-black leading-none text-ink">{topShare}<span className="text-sm">%</span></span>
          <span className="text-[10.5px] font-medium text-muted">{top.label}</span>
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 pt-1">
        {parts.map((p) => {
          const done = p.list.filter(isCompleted).length;
          return (
            <button key={p.value} type="button" onClick={() => onPick(p.label, p.list)} className="flex items-center gap-1.5 text-[12px] text-ink-2 hover:text-ink">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.fill }} />
              {p.label}
              <span className="font-semibold text-ink">{p.list.length}</span>
              <span className="text-muted">· {done} lu{done > 1 ? "s" : ""}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
