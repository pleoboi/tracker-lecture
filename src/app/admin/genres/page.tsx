"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { adminJson } from "../../../lib/adminFetch";
import { PageTitle, Tabs, Empty, Btn, GenrePicker } from "../ui";

type Item = {
  key: string; title: string; author: string; ids: number[];
  before: string; proposed: string | null; current: string; hcTitle: string; hcGenres: string[]; readers: number;
  cover: string | null; applied: boolean; kept?: boolean;
  hcCover: string | null; coverWhy: "missing" | "weak" | "other" | null; coverApplied: boolean;
};

const IGNORED_KEY = "swena-admin-hc-ignored";
const COVER_IGNORED_KEY = "swena-admin-hc-cover-ignored";
const WHY_LABEL = { missing: "Pas de couverture", weak: "Couverture de faible qualité", other: "Autre édition" } as const;
const WHY_ORDER = { missing: 0, weak: 1, other: 2 } as const;

/** Couvertures Hardcover proposées : la nôtre à gauche, celle de Hardcover à droite. */
function CoversSection({ items, reload, q }: { items: Item[]; reload: () => Promise<unknown>; q: string }) {
  const [ignored, setIgnored] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try { return JSON.parse(localStorage.getItem(COVER_IGNORED_KEY) ?? "[]"); } catch { return []; }
  });
  const [tab, setTab] = useState<"missing" | "weak" | "other" | "ignored">("missing");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const saveIgnored = (next: string[]) => { setIgnored(next); localStorage.setItem(COVER_IGNORED_KEY, JSON.stringify(next)); };
  const ign = new Set(ignored);
  const open = items.filter((it) => it.hcCover && it.coverWhy && !it.coverApplied);
  const by = (w: "missing" | "weak" | "other") => open.filter((it) => it.coverWhy === w && !ign.has(it.key));
  const lists = { missing: by("missing"), weak: by("weak"), other: by("other"), ignored: open.filter((it) => ign.has(it.key)) };
  const shown = lists[tab].filter((it) => !q.trim() || `${it.title} ${it.author}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => WHY_ORDER[a.coverWhy ?? "other"] - WHY_ORDER[b.coverWhy ?? "other"]);

  async function take(keys: string[], label: string) {
    setBusy(label);
    try {
      await adminJson("/api/admin/genres-hardcover", { method: "POST", body: JSON.stringify({ covers: keys }) });
      saveIgnored(ignored.filter((k) => !keys.includes(k)));
      await reload();
    } catch (e) { setErr(e instanceof Error ? e.message : "Erreur"); }
    setBusy(null);
  }

  return (
    <div>
      <p className="mb-3 text-[12.5px] text-muted">
        Hardcover montre souvent l&apos;édition anglaise : vérifie que la couverture convient avant de la prendre.
      </p>
      {err && <p className="mb-3 text-sm text-danger">{err}</p>}
      <div className="mb-4 flex flex-col items-start">
        <div className="-mb-4 w-full min-w-0">
          <Tabs value={tab} onChange={setTab} items={[
            { key: "missing", label: "Sans couverture", count: lists.missing.length },
            { key: "weak", label: "Faible qualité", count: lists.weak.length },
            { key: "other", label: "Autres", count: lists.other.length },
            { key: "ignored", label: "Gardées", count: lists.ignored.length },
          ]} />
        </div>
        {tab === "missing" && lists.missing.length > 0 && (
          <Btn tone="primary" disabled={!!busy} onClick={() => {
            if (confirm(`Mettre la couverture Hardcover sur les ${lists.missing.length} livres sans couverture ?`)) void take(lists.missing.map((it) => it.key), "all");
          }}>{busy === "all" ? "…" : `Tout prendre (${lists.missing.length})`}</Btn>
        )}
      </div>
      {shown.length === 0 ? <Empty>Aucune couverture à proposer ici.</Empty> : (
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {shown.slice(0, 120).map((it) => (
            <li key={it.key} className="rounded-xl border border-line bg-card p-3">
              <div className="truncate text-[13.5px] font-semibold">{it.title}</div>
              <div className="truncate text-[11.5px] text-muted">{it.author || "Auteur inconnu"} · {WHY_LABEL[it.coverWhy ?? "other"]}</div>
              <div className="mt-2.5 flex items-end gap-3">
                <figure className="flex flex-col items-center gap-1">
                  {it.cover
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={it.cover} alt="" className="h-[120px] w-20 rounded-[4px] object-cover" loading="lazy" />
                    : <div className="h-[120px] w-20 rounded-[4px] border border-dashed border-line" />}
                  <figcaption className="text-[10.5px] text-muted">Actuelle</figcaption>
                </figure>
                <figure className="flex flex-col items-center gap-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={it.hcCover ?? ""} alt="" className="h-[120px] w-20 rounded-[4px] object-cover ring-2 ring-violet/60" loading="lazy" />
                  <figcaption className="text-[10.5px] text-muted">Hardcover</figcaption>
                </figure>
                <div className="ml-auto flex flex-col gap-1.5">
                  <Btn small tone="primary" disabled={!!busy} onClick={() => void take([it.key], it.key)}>{busy === it.key ? "…" : "Prendre"}</Btn>
                  {tab === "ignored"
                    ? <Btn small onClick={() => saveIgnored(ignored.filter((k) => k !== it.key))}>Remettre</Btn>
                    : <Btn small onClick={() => saveIgnored([...ignored, it.key])}>Garder l&apos;actuelle</Btn>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {shown.length > 120 && <p className="mt-3 text-center text-[12px] text-muted">120 premiers affichés : utilise la recherche pour les autres.</p>}
    </div>
  );
}
const split = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
/** Mêmes genres, quel que soit l'ordre. */
const sameGenres = (a: string, b: string) => { const x = split(a), y = split(b); return x.length === y.length && x.every((g) => y.includes(g)); };

/** Genres actuels et proposés côte à côte : ajoutés en violet, retirés barrés. */
function Diff({ current, proposed }: { current: string; proposed: string }) {
  const cur = split(current), next = split(proposed);
  const removed = cur.filter((g) => !next.includes(g));
  return (
    <div className="flex flex-wrap gap-1">
      {next.map((g) => (
        <span key={g} className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${cur.includes(g) ? "bg-paper text-ink-2" : "bg-violet-soft text-violet-deep"}`}>
          {cur.includes(g) ? g : `+ ${g}`}
        </span>
      ))}
      {removed.map((g) => (
        <span key={g} className="rounded-full px-2 py-0.5 text-[11.5px] text-muted line-through">{g}</span>
      ))}
    </div>
  );
}

export default function AdminGenresHardcover() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState<"genres" | "covers">("genres");
  const [tab, setTab] = useState<"todo" | "done" | "ignored">("todo");
  const [q, setQ] = useState("");
  const [ignored, setIgnored] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try { return JSON.parse(localStorage.getItem(IGNORED_KEY) ?? "[]"); } catch { return []; }
  });
  const [edit, setEdit] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => adminJson<{ items: Item[] }>("/api/admin/genres-hardcover")
    .then((d) => setItems(d.items))
    .catch((e) => setError(e instanceof Error ? e.message : "Erreur")), []);
  useEffect(() => {
    adminJson<{ items: Item[] }>("/api/admin/genres-hardcover")
      .then((d) => setItems(d.items))
      .catch((e) => setError(e instanceof Error ? e.message : "Erreur"));
  }, []);

  const saveIgnored = (next: string[]) => { setIgnored(next); localStorage.setItem(IGNORED_KEY, JSON.stringify(next)); };

  // Garder les genres actuels : enregistré en base (même décision sur téléphone et ordinateur)
  async function keep(keys: string[], on: boolean) {
    setItems((prev) => prev?.map((it) => (keys.includes(it.key) ? { ...it, kept: on } : it)) ?? prev);
    if (!on) saveIgnored(ignored.filter((k) => !keys.includes(k)));
    try {
      await adminJson("/api/admin/genres-hardcover", { method: "POST", body: JSON.stringify(on ? { keep: keys } : { unkeep: keys }) });
    } catch (e) {
      // Table absente ou erreur : on garde au moins la décision sur cet appareil
      if (on) saveIgnored([...ignored, ...keys]);
      setError(e instanceof Error ? e.message : "Erreur");
    }
  }

  // Livres mis de côté avant que la décision soit enregistrée en base (gardés seulement sur
  // cet appareil) : on les envoie une fois pour qu'ils disparaissent aussi sur les autres.
  useEffect(() => {
    if (!items || !ignored.length) return;
    const pending = ignored.filter((k) => items.some((it) => it.key === k && !it.kept));
    if (!pending.length) return;
    adminJson("/api/admin/genres-hardcover", { method: "POST", body: JSON.stringify({ keep: pending }) })
      .then(() => setItems((prev) => prev?.map((it) => (pending.includes(it.key) ? { ...it, kept: true } : it)) ?? prev))
      .catch(() => {});
  }, [items, ignored]);

  const lists = useMemo(() => {
    const all = (items ?? []).filter((it) => it.proposed);
    const ign = new Set([...ignored, ...(items ?? []).filter((it) => it.kept).map((it) => it.key)]);
    const match = (it: Item) => !q.trim() || `${it.title} ${it.author}`.toLowerCase().includes(q.trim().toLowerCase());
    return {
      todo: all.filter((it) => !it.applied && !ign.has(it.key)),
      done: all.filter((it) => it.applied),
      ignored: all.filter((it) => !it.applied && ign.has(it.key)),
      match,
    };
  }, [items, ignored, q]);

  async function apply(list: { key: string; genre?: string }[], label: string) {
    setBusy(label);
    try {
      await adminJson("/api/admin/genres-hardcover", { method: "POST", body: JSON.stringify({ items: list }) });
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erreur"); }
    setBusy(null);
  }

  const shown = lists[tab].filter(lists.match);

  return (
    <div>
      <PageTitle
        title="Hardcover"
        hint={section === "genres" ? "Genres actuels fusionnés avec les votes des lecteurs Hardcover. En violet : ajouté, barré : retiré." : "Couvertures proposées par Hardcover, en meilleure qualité."}
        right={section === "genres" && tab === "todo" && lists.todo.length > 0 ? (
          <Btn tone="primary" disabled={!!busy} onClick={() => {
            if (confirm(`Appliquer les genres proposés aux ${lists.todo.length} livres à valider ?`)) void apply(lists.todo.map((it) => ({ key: it.key })), "all");
          }}>{busy === "all" ? "Application…" : `Tout valider (${lists.todo.length})`}</Btn>
        ) : undefined}
      />
      {error && <p className="mb-3 text-sm text-danger">{error}</p>}
      <div className="mb-4 inline-flex rounded-lg border border-line bg-card p-0.5">
        {(["genres", "covers"] as const).map((s) => (
          <button key={s} onClick={() => setSection(s)} className={`rounded-md px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${section === s ? "bg-violet text-white" : "text-ink-2 hover:text-ink"}`}>
            {s === "genres" ? "Genres" : "Couvertures"}
          </button>
        ))}
      </div>
      <input
        value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un livre ou un auteur"
        className="mb-4 w-full rounded-lg border border-line bg-card px-3 py-2 text-sm outline-none focus:border-violet"
      />
      {section === "covers" ? (items ? <CoversSection items={items} reload={load} q={q} /> : <p className="text-sm text-muted">Chargement…</p>) : (<>
      <Tabs value={tab} onChange={setTab} items={[
        { key: "todo", label: "À valider", count: lists.todo.length },
        { key: "done", label: "Appliqués", count: lists.done.length },
        { key: "ignored", label: "Ignorés", count: lists.ignored.length },
      ]} />
      {!items ? <p className="text-sm text-muted">Chargement…</p> : shown.length === 0 ? (
        <Empty>{tab === "todo" ? "Rien à valider." : "Aucun livre ici."}</Empty>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {shown.slice(0, 200).map((it) => {
            const editing = edit[it.key] !== undefined;
            return (
              <li key={it.key} className="flex gap-3 rounded-xl border border-line bg-card p-3">
                {it.cover
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={it.cover} alt="" className="h-[72px] w-12 shrink-0 rounded-[4px] object-cover" loading="lazy" />
                  : <div className="h-[72px] w-12 shrink-0 rounded-[4px] bg-paper" />}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px] font-semibold">{it.title}</div>
                  <div className="truncate text-[12px] text-muted">
                    {it.author || "Auteur inconnu"} · {it.ids.length} copie{it.ids.length > 1 ? "s" : ""} · Hardcover : {it.readers.toLocaleString("fr-FR")} lecteur{it.readers > 1 ? "s" : ""}
                  </div>
                  <div className="mt-2">
                    {editing ? (
                      <div className="rounded-lg border border-line bg-paper/60 p-2.5">
                        <GenrePicker
                          value={split(edit[it.key])}
                          onChange={(v) => setEdit({ ...edit, [it.key]: v.join(", ") })}
                          suggested={[...split(it.proposed ?? ""), ...split(it.current)]}
                        />
                      </div>
                    ) : tab === "done" ? (
                      <Diff current={it.before} proposed={it.current} />
                    ) : (
                      <Diff current={it.current} proposed={it.proposed ?? ""} />
                    )}
                  </div>
                  <div className="mt-1.5 text-[11px] text-muted">
                    {tab === "done" ? "Avant" : "Actuel"} : {(tab === "done" ? it.before : it.current) || "aucun genre"} · Votes : {it.hcGenres.join(", ")}
                  </div>
                  {tab !== "done" && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {editing ? (
                        <>
                          <Btn small tone="primary" disabled={!!busy || !split(edit[it.key]).length} onClick={() => {
                            // Choix identique aux genres actuels : rien à écrire, le livre est gardé tel quel
                            if (sameGenres(edit[it.key], it.current)) void keep([it.key], true);
                            else void apply([{ key: it.key, genre: edit[it.key] }], it.key);
                            const n = { ...edit }; delete n[it.key]; setEdit(n);
                          }}>Valider ces genres</Btn>
                          <Btn small onClick={() => { const n = { ...edit }; delete n[it.key]; setEdit(n); }}>Annuler</Btn>
                        </>
                      ) : (
                        <>
                          <Btn small tone="primary" disabled={!!busy} onClick={() => { if (it.kept || ignored.includes(it.key)) void keep([it.key], false); void apply([{ key: it.key }], it.key); }}>{busy === it.key ? "…" : "Valider"}</Btn>
                          <Btn small onClick={() => setEdit({ ...edit, [it.key]: it.proposed ?? "" })}>Modifier</Btn>
                          {tab === "todo"
                            ? <Btn small onClick={() => void keep([it.key], true)}>Garder l&apos;actuel</Btn>
                            : <Btn small onClick={() => void keep([it.key], false)}>Remettre à valider</Btn>}
                        </>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {shown.length > 200 && <p className="mt-3 text-center text-[12px] text-muted">200 premiers affichés : utilise la recherche pour les autres.</p>}
      </>)}
    </div>
  );
}
