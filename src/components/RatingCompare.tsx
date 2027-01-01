"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { AvatarImg } from "./ui";

type History = { page_at: number; rating: number }[];
type Reading = { rating: number | null; status: string; pages: number };
type Member = Reading & { userId: string; bookId: number; displayName: string; avatarUrl: string | null; isFollowed: boolean };
type Point = { x: number; y: number };
type Curve = { id: string; name: string; avatar: string | null; points: Point[]; followed: boolean };

/** Notes placées selon l'avancée dans le livre (0 à 100 %) : chacun a son édition, donc son nombre de pages. */
export function toCurve(r: Reading, history: History): Point[] {
  const byX = new Map<number, number>();
  if (r.pages > 0) for (const h of [...history].sort((a, b) => a.page_at - b.page_at)) byX.set(Math.min(100, Math.max(0, (h.page_at / r.pages) * 100)), Number(h.rating));
  // La note finale est celle de la fiche du livre
  if (r.status === "completed" && r.rating) byX.set(100, Number(r.rating));
  return [...byX].map(([x, y]) => ({ x, y })).sort((a, b) => a.x - b.x);
}

const note = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
/** Dernière note donnée à ce moment du livre. */
const noteAt = (points: Point[], x: number) => points.filter((p) => p.x <= x + 0.01).at(-1)?.y ?? null;

const W = 340, H = 170, L = 20, R = 10, T = 10, B = 22;
const px = (x: number) => L + (x / 100) * (W - L - R);
const py = (y: number) => T + (1 - y / 5) * (H - T - B);

function Chart({ mine, others, selected }: { mine: Curve | null; others: Curve[]; selected: Curve | null }) {
  const [at, setAt] = useState<number | null>(null);
  const path = (c: Curve) => c.points.map((p, i) => `${i ? "L" : "M"}${px(p.x).toFixed(1)},${py(p.y).toFixed(1)}`).join("");
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = (((e.clientX - box.left) / box.width) * W - L) / (W - L - R);
    setAt(Math.round(Math.min(1, Math.max(0, x)) * 100));
  };
  const strong = (c: Curve, color: string, dash?: string) => (
    <g key={c.id} style={{ color }}>
      <path d={path(c)} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={dash} />
      {c.points.map((p) => <circle key={p.x} cx={px(p.x)} cy={py(p.y)} r="4" fill="currentColor" stroke="var(--color-paper)" strokeWidth="1.5" />)}
    </g>
  );
  const shown = at ?? 100;
  const value = (c: Curve) => { const n = noteAt(c.points, shown); return n === null ? "pas encore de note" : `${note(n)} / 5`; };
  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-2" aria-live="polite">
        <span className="font-semibold text-ink">{at === null ? "Dernière note" : `À ${at} % du livre`}</span>
        {mine && <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: "var(--compare-me)" }} />Toi : {value(mine)}</span>}
        {selected && <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: "var(--compare-other)" }} />{selected.name.split(" ")[0]} : {value(selected)}</span>}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full touch-pan-y select-none" role="img" aria-label="Évolution des notes selon l'avancée dans le livre" onPointerDown={move} onPointerMove={move} onPointerLeave={() => setAt(null)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <g key={n}>
            <line x1={L} x2={W - R} y1={py(n)} y2={py(n)} stroke="var(--color-line)" strokeWidth="1" />
            <text x={L - 7} y={py(n) + 3.5} textAnchor="end" fontSize="10" fill="var(--color-muted)">{n}</text>
          </g>
        ))}
        {[0, 25, 50, 75, 100].map((n) => <text key={n} x={px(n)} y={H - 5} textAnchor={n === 0 ? "start" : n === 100 ? "end" : "middle"} fontSize="10" fill="var(--color-muted)">{n} %</text>)}
        {others.filter((c) => c.id !== selected?.id).map((c) => (
          <g key={c.id} stroke="var(--color-muted)" fill="var(--color-muted)" opacity="0.45">
            <path d={path(c)} fill="none" strokeWidth="1.5" strokeLinejoin="round" />
            {c.points.length === 1 && <circle cx={px(c.points[0].x)} cy={py(c.points[0].y)} r="2.5" stroke="none" />}
          </g>
        ))}
        {at !== null && <line x1={px(at)} x2={px(at)} y1={T} y2={H - B} stroke="var(--color-ink-2)" strokeWidth="1" strokeDasharray="3 3" />}
        {selected && strong(selected, "var(--compare-other)", "6 5")}
        {mine && strong(mine, "var(--compare-me)")}
      </svg>
    </div>
  );
}

/** Ma courbe de notes et celle d'un autre lecteur, sur le même graphique. Les autres restent en gris ; un appui sur un nom change de lecteur. */
export default function RatingCompare({ mine, members }: { mine: Reading & { history: History }; members: Member[] }) {
  const [byBook, setByBook] = useState<Record<string, History>>({});
  const [picked, setPicked] = useState<string | null>(null);
  const ids = members.filter((m) => m.status !== "to-read").slice(0, 60).map((m) => m.bookId).join(",");

  useEffect(() => {
    if (!ids) return;
    let off = false;
    (async () => {
      const { data } = await supabase.auth.getSession();
      const res = await fetch(`/api/books/member-ratings?livres=${ids}`, { headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` } });
      const json = res.ok ? await res.json() : null;
      if (!off && json?.byBook) setByBook(json.byBook);
    })().catch(() => {});
    return () => { off = true; };
  }, [ids]);

  const myPoints = toCurve(mine, mine.history);
  const others: Curve[] = members
    .map((m) => ({ id: m.userId, name: m.displayName, avatar: m.avatarUrl, followed: m.isFollowed, points: toCurve(m, byBook[m.bookId] ?? []) }))
    .filter((c) => c.points.length > 0)
    // Les vraies courbes d'abord, puis les personnes que je suis
    .sort((a, b) => Number(b.points.length > 1) - Number(a.points.length > 1) || Number(b.followed) - Number(a.followed));
  // Une vraie courbe au moins : la mienne ou celle d'un autre
  if (!myPoints.length || (myPoints.length < 2 && !mine.history.length && !others.some((c) => c.points.length > 1))) return null;

  const me: Curve = { id: "me", name: "Toi", avatar: null, followed: false, points: myPoints };
  const selected = others.find((c) => c.id === picked) ?? others[0] ?? null;

  return (
    <div className="rating-compare flex flex-col gap-2 border-t border-line pt-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">{selected ? "Vos notes au fil du livre" : "Évolution de ta note"}</p>
      <Chart mine={me} others={others} selected={selected} />
      {others.length > 1 && (
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 py-0.5 no-scrollbar" role="group" aria-label="Lecteur à comparer">
          {others.map((c) => {
            const on = c.id === selected?.id;
            return (
              <button key={c.id} type="button" aria-pressed={on} onClick={() => setPicked(c.id)} className={`flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border py-1 pl-1 pr-3 text-[12px] font-semibold ${on ? "bg-card text-ink" : "border-line text-ink-2"}`} style={on ? { borderColor: "var(--compare-other)" } : undefined}>
                <AvatarImg url={c.avatar} name={c.name} className="h-6 w-6 text-[9px]" />
                {c.name.split(" ")[0]}
              </button>
            );
          })}
        </div>
      )}
      {selected?.points.length === 1 && <p className="text-[11.5px] text-muted">{selected.name.split(" ")[0]} n&apos;a donné qu&apos;une note{selected.points[0].x === 100 ? ", à la fin du livre" : ""}.</p>}
    </div>
  );
}
