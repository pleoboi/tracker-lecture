"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { adminJson } from "../../../lib/adminFetch";
import { PageTitle, Tabs, Empty, fmtDate } from "../ui";

type U = {
  id: string; name: string; avatar: string | null; isPrivate: boolean; createdAt: string; lastSignIn: string | null;
  lastActivity: string | null; books: number; read: number; readYear: number; sessions: number; mangaLogs: number; badges: number;
};
type Sort = "activity" | "new" | "books" | "sessions";

function ago(iso: string | null) {
  if (!iso) return "jamais";
  const d = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  return d <= 0 ? "aujourd'hui" : d === 1 ? "hier" : d < 30 ? `il y a ${d} j` : fmtDate(iso);
}

export default function AdminMembres() {
  const [users, setUsers] = useState<U[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("activity");

  useEffect(() => {
    adminJson<{ users: U[] }>("/api/admin/users").then((d) => setUsers(d.users)).catch((e: Error) => setErr(e.message));
  }, []);

  const list = useMemo(() => {
    let l = [...(users ?? [])];
    const s = q.trim().toLowerCase();
    if (s) l = l.filter((u) => u.name.toLowerCase().includes(s));
    if (sort === "new") l.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (sort === "books") l.sort((a, b) => b.readYear - a.readYear || b.read - a.read);
    if (sort === "sessions") l.sort((a, b) => b.sessions + b.mangaLogs - (a.sessions + a.mangaLogs));
    return l;
  }, [users, q, sort]);

  if (err) return <Empty>{err}</Empty>;

  return (
    <div>
      <PageTitle title="Membres" hint={users ? `${users.length} comptes` : undefined} />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un membre" className="mb-3 w-full rounded-lg border border-line bg-input px-3 py-2 text-[13px] outline-none focus:border-violet" />
      <Tabs value={sort} onChange={setSort} items={[
        { key: "activity", label: "Dernière activité" },
        { key: "new", label: "Inscription" },
        { key: "books", label: "Livres lus" },
        { key: "sessions", label: "Sessions" },
      ]} />
      {!users ? <div className="py-16 text-center text-sm text-muted">Chargement…</div> : (
        <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
          {list.map((u) => (
            <li key={u.id}>
              <Link href={`/admin/membres/${u.id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-input/50">
                {u.avatar ? <img src={u.avatar} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" /> : <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-soft text-[13px] font-bold text-violet-deep">{u.name[0]?.toUpperCase()}</div>}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 truncate text-[13.5px] font-semibold">{u.name}{u.isPrivate && <span className="rounded bg-input px-1.5 text-[10px] font-semibold text-muted">privé</span>}</div>
                  <div className="truncate text-[11.5px] text-muted">Actif {ago(u.lastActivity)} · inscrit le {fmtDate(u.createdAt)}</div>
                </div>
                <div className="hidden gap-4 text-right text-[11.5px] tabular-nums text-ink-2 sm:flex">
                  <div><div className="font-bold text-ink">{u.readYear}</div>lus en {new Date().getFullYear()}</div>
                  <div><div className="font-bold text-ink">{u.read}</div>lus</div>
                  <div><div className="font-bold text-ink">{u.sessions}</div>sessions</div>
                  <div><div className="font-bold text-ink">{u.mangaLogs}</div>logs manga</div>
                  <div><div className="font-bold text-ink">{u.badges}</div>badges</div>
                </div>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4 shrink-0 text-muted"><path d="M9 6l6 6-6 6" /></svg>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
