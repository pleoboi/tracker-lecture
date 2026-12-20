"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { adminJson } from "../../../../lib/adminFetch";
import { BADGE_DEFS } from "../../../../lib/badges";
import { MANGA_BADGE_DEFS } from "../../../../lib/mangaBadges";
import { Panel, Stat, Empty, Btn, fmtDate, RhythmBlock } from "../../ui";

type Detail = {
  user: { id: string; name: string; avatar: string | null; bio: string | null; isPrivate: boolean; email: string | null; provider: string | null; createdAt: string | null; lastSignIn: string | null };
  stats: { books: number; read: number; readYear: number; reading: number; sessions: number; pages: number; mangas: number; mangaLogs: number; chapters: number; followers: number; following: number; quotes: number };
  weeks: { start: string; n: number }[];
  reading: { title: string; author: string }[];
  noGenre: string[];
  badges: { id: string; name: string; at: string }[];
  rhythm: { hours: number[]; weekdays: number[]; weekdayAvg: number[]; weeks: number; total: number };
  progress: { id: string; name: string; description: string; group: "Livres" | "Manga"; value: number; target: number; unit: string; owned: boolean; reached: boolean }[];
};

const ALL_BADGES = [
  ...BADGE_DEFS.map((b) => ({ id: b.id, label: `${b.name} · ${b.description}`, group: "Livres" })),
  ...MANGA_BADGE_DEFS.map((b) => ({ id: b.id, label: `${b.name} · ${b.description}`, group: "Manga" })),
];

export default function AdminMembre() {
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<Detail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pick, setPick] = useState("");
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3000); };

  const load = useCallback(() => {
    adminJson<Detail>(`/api/admin/users?id=${id}`).then(setD).catch((e: Error) => setErr(e.message));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const owned = useMemo(() => new Set(d?.badges.map((b) => b.id) ?? []), [d]);
  const options = useMemo(() => {
    const s = filter.trim().toLowerCase();
    return ALL_BADGES.filter((b) => !owned.has(b.id) && (!s || b.label.toLowerCase().includes(s)));
  }, [owned, filter]);

  const award = async () => {
    if (!pick) return;
    setBusy(true);
    try {
      await adminJson("/api/admin/users", { method: "POST", body: JSON.stringify({ userId: id, badgeId: pick }) });
      setPick("");
      flash("Badge décerné, le membre est notifié");
      load();
    } catch (e) { flash((e as Error).message); }
    setBusy(false);
  };

  const catchUp = async () => {
    setBusy(true);
    try {
      const r = await adminJson<{ awarded: string[] }>("/api/admin/users", { method: "POST", body: JSON.stringify({ userId: id, catchUp: true }) });
      flash(r.awarded.length ? `${r.awarded.length} badge${r.awarded.length > 1 ? "s" : ""} débloqué${r.awarded.length > 1 ? "s" : ""}` : "Rien à rattraper");
      load();
    } catch (e) { flash((e as Error).message); }
    setBusy(false);
  };

  const revoke = async (badgeId: string, name: string) => {
    if (!confirm(`Retirer le badge « ${name} » ?`)) return;
    try {
      await adminJson("/api/admin/users", { method: "DELETE", body: JSON.stringify({ userId: id, badgeId }) });
      flash("Badge retiré");
      load();
    } catch (e) { flash((e as Error).message); }
  };

  if (err) return <Empty>{err}</Empty>;
  if (!d) return <div className="py-16 text-center text-sm text-muted">Chargement…</div>;
  const { user: u, stats: s } = d;
  const maxW = Math.max(1, ...d.weeks.map((w) => w.n));

  return (
    <div className="flex flex-col gap-4">
      <Link href="/admin/membres" className="text-[12.5px] font-semibold text-muted hover:text-ink">← Membres</Link>

      <div className="flex items-center gap-3">
        {u.avatar ? <img src={u.avatar} alt="" className="h-14 w-14 rounded-full object-cover" /> : <div className="flex h-14 w-14 items-center justify-center rounded-full bg-violet-soft text-xl font-bold text-violet-deep">{u.name[0]?.toUpperCase()}</div>}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold">{u.name}</h1>
          <div className="truncate text-[12.5px] text-muted">{u.email ?? "—"}{u.provider ? ` · ${u.provider}` : ""}{u.isPrivate ? " · compte privé" : ""}</div>
          <div className="text-[12px] text-muted">Inscrit le {fmtDate(u.createdAt)} · dernière connexion {fmtDate(u.lastSignIn)}</div>
        </div>
        <Link href={`/membre/${u.id}`} className="shrink-0 rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-ink-2 hover:text-ink">Profil Swena</Link>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label={`Livres lus en ${new Date().getFullYear()}`} value={s.readYear} sub={`${s.read} au total · ${s.books} dans la bibliothèque · ${s.reading} en cours`} />
        <Stat label="Pages lues" value={s.pages} sub={`${s.sessions} sessions`} />
        <Stat label="Manga" value={s.chapters} sub={`chapitres · ${s.mangas} séries · ${s.mangaLogs} logs`} />
        <Stat label="Social" value={s.followers} sub={`abonnés · ${s.following} abonnements · ${s.quotes} citations`} />
      </div>

      <Panel title="Activité (12 semaines)">
        <div className="flex h-20 items-end gap-1" role="img" aria-label="Sessions et logs par semaine">
          {d.weeks.map((w) => (
            <div key={w.start} title={`Semaine du ${fmtDate(w.start)} : ${w.n} session${w.n > 1 ? "s" : ""}`} className="flex h-full flex-1 items-end">
              <div className="w-full rounded-t-[4px] bg-violet" style={{ height: w.n ? `${Math.max(6, (w.n / maxW) * 100)}%` : 2, opacity: w.n ? 1 : 0.25 }} />
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[10.5px] text-muted"><span>{fmtDate(d.weeks[0]?.start)}</span><span>cette semaine</span></div>
      </Panel>

      <RhythmBlock title="Rythme de lecture (heure des logs)" r={d.rhythm} />

      {(() => {
        const due = d.progress.filter((p) => p.reached);
        const next = d.progress.filter((p) => !p.reached && p.target > 0).sort((a, b) => b.value / b.target - a.value / a.target).slice(0, 12);
        return (
          <Panel title="Progression des badges" right={due.length > 0 ? <Btn tone="primary" small disabled={busy} onClick={catchUp}>Débloquer les {due.length} en retard</Btn> : undefined}>
            {due.length > 0 && (
              <div className="mb-3 rounded-lg border border-danger/40 bg-danger/10 p-3">
                <div className="mb-1.5 text-[12.5px] font-semibold">Objectif atteint mais badge pas débloqué</div>
                <ul className="flex flex-wrap gap-1.5">{due.map((p) => <li key={p.id} className="rounded-full bg-card px-2.5 py-1 text-[11.5px]"><span className="font-semibold">{p.name}</span> <span className="text-muted">· {p.group} · {p.value}/{p.target} {p.unit}</span></li>)}</ul>
              </div>
            )}
            {next.length === 0 ? <p className="text-sm text-muted">Aucun badge chiffré en cours.</p> : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {next.map((p) => (
                  <li key={p.id} title={p.description}>
                    <div className="flex justify-between gap-2 text-[12px]"><span className="truncate font-semibold">{p.name} <span className="font-normal text-muted">· {p.group}</span></span><span className="shrink-0 tabular-nums text-ink-2">{p.value}/{p.target} {p.unit}</span></div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-input"><div className="h-full rounded-full bg-violet" style={{ width: `${Math.min(100, (p.value / p.target) * 100)}%` }} /></div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        );
      })()}

      <Panel title={`Badges (${d.badges.length})`}>
        <div className="mb-3 flex flex-col gap-2 rounded-lg border border-line bg-input/50 p-3">
          <div className="text-[12.5px] font-semibold">Décerner un badge oublié</div>
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filtrer (ex. Fantasy, One Piece…)" className="rounded-lg border border-line bg-input px-3 py-1.5 text-[12.5px] outline-none focus:border-violet" />
          <div className="flex gap-2">
            <select value={pick} onChange={(e) => setPick(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-line bg-input px-2 py-1.5 text-[12.5px]">
              <option value="">Choisir un badge ({options.length})</option>
              {["Livres", "Manga"].map((g) => (
                <optgroup key={g} label={g}>
                  {options.filter((o) => o.group === g).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </optgroup>
              ))}
            </select>
            <Btn tone="primary" disabled={!pick || busy} onClick={award}>Décerner</Btn>
          </div>
        </div>
        {d.badges.length === 0 ? <p className="text-sm text-muted">Aucun badge.</p> : (
          <ul className="flex flex-wrap gap-1.5">
            {d.badges.map((b) => (
              <li key={b.id} className="flex items-center gap-1.5 rounded-full border border-line py-1 pl-2.5 pr-1 text-[11.5px]">
                <span className="font-semibold">{b.name}</span>
                <span className="text-muted">{fmtDate(b.at)}</span>
                <button onClick={() => revoke(b.id, b.name)} aria-label={`Retirer ${b.name}`} className="flex h-5 w-5 items-center justify-center rounded-full text-muted hover:bg-danger/15 hover:text-danger">×</button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {(d.reading.length > 0 || d.noGenre.length > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          {d.reading.length > 0 && (
            <Panel title="En cours de lecture">
              <ul className="flex flex-col gap-1 text-[13px]">{d.reading.map((b) => <li key={b.title} className="truncate"><span className="font-semibold">{b.title}</span> <span className="text-muted">· {b.author}</span></li>)}</ul>
            </Panel>
          )}
          {d.noGenre.length > 0 && (
            <Panel title="Ses livres sans genre" right={<Link href="/admin/catalogue?tab=genre" className="text-[12px] font-semibold text-violet-deep">Corriger</Link>}>
              <ul className="flex flex-col gap-1 text-[13px]">{d.noGenre.map((t) => <li key={t} className="truncate">{t}</li>)}</ul>
            </Panel>
          )}
        </div>
      )}

      {toast && <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-paper shadow-lg md:bottom-8">{toast}</div>}
    </div>
  );
}
