"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { adminJson } from "../../lib/adminFetch";
import { PageTitle, Panel, Stat, Empty, RhythmBlock } from "./ui";

type Overview = {
  users: { total: number; new7: number; new30: number; active7: number; active30: number; signedIn7: number };
  activity30: { sessions: number; pages: number; mangaLogs: number; chapters: number; quotes: number; quizAnswers: number };
  days: { day: string; active: number; sessions: number; mangaLogs: number }[];
  rhythm: { books: { hours: number[]; weekdays: number[]; weekdayAvg: number[]; weeks: number; total: number }; manga: { hours: number[]; weekdays: number[]; weekdayAvg: number[]; weeks: number; total: number } };
  topBooks: { title: string; author: string; cover: string | null; readers: number; sessions: number }[];
  catalogue: { books: number; mangas: number; noGenre: number; noCover: number };
  feedbackOpen: number;
};

const dayLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });

/** Membres actifs par jour : une seule série, barres fines, info-bulle au survol, vue tableau. */
function ActiveChart({ days }: { days: Overview["days"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = Math.max(1, ...days.map((d) => d.active));
  const W = 600, H = 150, gap = 2, bw = (W - gap * (days.length - 1)) / days.length;
  const h = hover !== null ? days[hover] : null;

  return (
    <Panel
      title="Membres actifs par jour (30 jours)"
      right={<button onClick={() => setTable((t) => !t)} className="text-[12px] font-semibold text-muted hover:text-ink">{table ? "Graphique" : "Tableau"}</button>}
    >
      {table ? (
        <div className="max-h-64 overflow-y-auto text-[12.5px]">
          <table className="w-full tabular-nums">
            <thead className="text-left text-muted"><tr><th className="py-1 font-semibold">Jour</th><th className="font-semibold">Actifs</th><th className="font-semibold">Sessions</th><th className="font-semibold">Logs manga</th></tr></thead>
            <tbody>{[...days].reverse().map((d) => (<tr key={d.day} className="border-t border-line"><td className="py-1">{dayLabel(d.day)}</td><td>{d.active}</td><td>{d.sessions}</td><td>{d.mangaLogs}</td></tr>))}</tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <div className="mb-2 h-5 text-[12.5px] text-ink-2">
            {h ? <><span className="font-semibold text-ink">{dayLabel(h.day)}</span> · {h.active} actif{h.active > 1 ? "s" : ""} · {h.sessions} session{h.sessions > 1 ? "s" : ""} · {h.mangaLogs} log{h.mangaLogs > 1 ? "s" : ""} manga</> : <span className="text-muted">Survole une barre pour le détail</span>}
          </div>
          <svg viewBox={`0 0 ${W} ${H + 18}`} className="w-full" role="img" aria-label="Membres actifs par jour sur 30 jours" onMouseLeave={() => setHover(null)}>
            {[0.5, 1].map((f) => (
              <g key={f}>
                <line x1={0} x2={W} y1={H - H * f} y2={H - H * f} stroke="var(--color-line)" strokeWidth={1} />
                <text x={W} y={H - H * f - 3} textAnchor="end" fontSize={10} fill="var(--color-muted)">{Math.round(max * f)}</text>
              </g>
            ))}
            {days.map((d, i) => {
              const bh = d.active ? Math.max(3, (d.active / max) * (H - 14)) : 0;
              const x = i * (bw + gap);
              return (
                <g key={d.day} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
                  <rect x={x} y={0} width={bw + gap} height={H} fill="transparent" />
                  {bh > 0 && <rect x={x} y={H - bh} width={bw} height={bh} rx={Math.min(4, bw / 2)} fill="var(--color-violet)" opacity={hover === null || hover === i ? 1 : 0.45} />}
                </g>
              );
            })}
            <line x1={0} x2={W} y1={H} y2={H} stroke="var(--color-line)" strokeWidth={1} />
            <text x={0} y={H + 14} fontSize={10} fill="var(--color-muted)">{dayLabel(days[0].day)}</text>
            <text x={W} y={H + 14} fontSize={10} textAnchor="end" fill="var(--color-muted)">{dayLabel(days[days.length - 1].day)}</text>
          </svg>
        </div>
      )}
    </Panel>
  );
}

export default function AdminDashboard() {
  const [data, setData] = useState<Overview | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    adminJson<Overview>("/api/admin/overview").then(setData).catch((e: Error) => setErr(e.message));
  }, []);

  if (err) return <Empty>{err}</Empty>;
  if (!data) return <div className="py-20 text-center text-sm text-muted">Chargement des données…</div>;

  const { users, activity30: a, catalogue: c } = data;
  const alerts = [
    { n: c.noGenre, label: "livres sans genre", href: "/admin/catalogue?tab=genre" },
    { n: c.noCover, label: "livres sans couverture", href: "/admin/catalogue?tab=cover" },
    { n: data.feedbackOpen, label: "retours de membres", href: "/admin/moderation?tab=feedback" },
  ].filter((x) => x.n > 0);

  return (
    <div className="flex flex-col gap-5">
      <PageTitle title="Tableau de bord" hint="Activité de Swena sur les 30 derniers jours" />

      {alerts.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {alerts.map((x) => (
            <Link key={x.label} href={x.href} className="flex items-center gap-2 rounded-full border border-danger/40 bg-danger/10 px-3 py-1.5 text-[12.5px] font-semibold text-ink">
              <span className="h-1.5 w-1.5 rounded-full bg-danger" />
              {x.n} {x.label}
            </Link>
          ))}
          <Link href="/admin/genres" className="flex items-center gap-2 rounded-full border border-violet/50 bg-violet-soft px-3 py-1.5 text-[12.5px] font-semibold text-violet-deep">
            Genres et couvertures Hardcover à valider
          </Link>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Membres" value={users.total} sub={`+${users.new7} cette semaine · +${users.new30} en 30 j`} />
        <Stat label="Actifs 7 jours" value={users.active7} sub={`${users.signedIn7} connectés cette semaine`} />
        <Stat label="Actifs 30 jours" value={users.active30} sub={users.total ? `${Math.round((users.active30 / users.total) * 100)} % des membres` : undefined} />
        <Stat label="Pages lues" value={a.pages} sub={`${a.sessions} sessions de lecture`} />
        <Stat label="Chapitres manga" value={a.chapters} sub={`${a.mangaLogs} logs manga`} />
        <Stat label="Citations" value={a.quotes} />
        <Stat label="Réponses au quiz" value={a.quizAnswers} />
        <Stat label="Catalogue" value={c.books} sub={`lignes livres · ${c.mangas} mangas suivis`} />
      </div>

      <ActiveChart days={data.days} />

      <Panel title="Livres les plus lus (30 jours)">
        {data.topBooks.length === 0 ? (
          <p className="text-sm text-muted">Aucune session sur la période.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {data.topBooks.map((b, i) => (
              <li key={b.title + i} className="flex items-center gap-3 py-2">
                <span className="w-4 text-right text-[12px] font-bold tabular-nums text-muted">{i + 1}</span>
                {b.cover ? <img src={b.cover} alt="" className="h-11 w-8 rounded-[3px] object-cover" /> : <div className="h-11 w-8 rounded-[3px] bg-input" />}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13.5px] font-semibold">{b.title}</div>
                  <div className="truncate text-[12px] text-muted">{b.author}</div>
                </div>
                <div className="text-right text-[12px] tabular-nums text-ink-2">
                  <div><span className="font-bold text-ink">{b.readers}</span> lecteur{b.readers > 1 ? "s" : ""}</div>
                  <div className="text-muted">{b.sessions} sessions</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
