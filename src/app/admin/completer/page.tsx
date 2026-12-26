"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { adminJson } from "../../../lib/adminFetch";
import { PageTitle, Tabs, Empty, Btn, GenrePicker } from "../ui";

type Item = { key: string; ids: number[]; title: string; author: string; isbn13: string; missingGenre: boolean; missingCover: boolean; thin: boolean; current: string; copies: number };
type Sugg = {
  genre: string | null; cover: string | null; genreFrom: string | null; coverFrom: string | null;
  readers: number | null; matched: string | null; raw: string[]; hardcoverOff: boolean; hardcoverError?: string | null;
};

const PAGE = 10;
const split = (s: string | null | undefined) => (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);

/** Un livre sans genre, sans couverture ou aux genres incomplets, avec ce que Hardcover (ou Open Library) propose. */
function Card({ it, s, onDone }: { it: Item; s: Sugg | "loading" | "error" | undefined; onDone: () => void }) {
  const [genres, setGenres] = useState<string[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [useCover, setUseCover] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const sg = typeof s === "object" ? s : null;
  // Genres déjà enregistrés gardés, ceux de Hardcover ajoutés à la suite. L'étiquette Fiction / Non-Fiction en place l'emporte.
  const current = split(it.current);
  const labelled = current.some((g) => g === "Fiction" || g === "Non-Fiction");
  const added = split(sg?.genre).filter((g) => !current.includes(g) && !(labelled && (g === "Fiction" || g === "Non-Fiction")) && !(g === "Roman" && current.includes("Non-Fiction")));
  const chosen = genres ?? [...current, ...added];
  const changed = chosen.length !== current.length || chosen.some((g) => !current.includes(g));
  const editable = it.missingGenre || it.thin;
  // Pas de validation à l'aveugle tant que la recherche n'a pas répondu
  const ready = s !== undefined && s !== "loading";
  const canGenre = ready && chosen.length > 0 && (it.missingGenre || (it.thin && changed));
  const canCover = it.missingCover && !!sg?.cover && useCover;

  async function apply() {
    setBusy(true); setErr(null);
    try {
      await adminJson("/api/admin/completer", { method: "POST", body: JSON.stringify({ action: "apply", ids: it.ids, genre: canGenre ? chosen.join(", ") : undefined, replace: !it.missingGenre, cover: canCover ? sg!.cover : undefined }) });
      onDone();
    } catch (e) { setErr(e instanceof Error ? e.message : "Erreur"); setBusy(false); }
  }
  async function skip() {
    setBusy(true); setErr(null);
    try {
      await adminJson("/api/admin/completer", { method: "POST", body: JSON.stringify({ action: "skip", key: it.key, thin: !it.missingGenre && !it.missingCover }) });
      onDone();
    } catch (e) { setErr(e instanceof Error ? e.message : "Erreur"); setBusy(false); }
  }

  return (
    <li className="rounded-xl border border-line bg-card p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-bold">{it.title}</div>
          <div className="truncate text-[12.5px] text-muted">{it.author || "Auteur inconnu"}{it.isbn13 ? ` · ${it.isbn13}` : ""}{it.copies > 1 ? ` · ${it.copies} membres` : ""}</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {it.missingGenre && <span className="rounded-full bg-danger/10 px-2 py-0.5 text-[11px] font-semibold text-danger">Sans genre</span>}
            {it.thin && <span className="rounded-full bg-amber-soft px-2 py-0.5 text-[11px] font-semibold text-amber-label">Genres incomplets</span>}
            {it.missingCover && <span className="rounded-full bg-danger/10 px-2 py-0.5 text-[11px] font-semibold text-danger">Sans couverture</span>}
          </div>
        </div>
        {it.missingCover && sg?.cover && (
          <button type="button" onClick={() => setUseCover((v) => !v)} className={`relative shrink-0 overflow-hidden rounded-lg ring-2 ${useCover ? "ring-violet" : "ring-line opacity-50"}`} aria-label={useCover ? "Ne pas prendre cette couverture" : "Prendre cette couverture"}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={sg.cover} alt="Couverture proposée" className="h-24 w-16 object-cover" />
          </button>
        )}
      </div>

      <div className="mt-3 text-[12.5px]">
        {s === undefined || s === "loading" ? (
          <span className="text-muted">Recherche en cours…</span>
        ) : s === "error" ? (
          <span className="text-danger">La recherche a échoué.</span>
        ) : it.thin && !it.missingCover && !added.length ? (
          <span className="text-muted">Aucun genre à ajouter{sg?.hardcoverOff ? " (Hardcover n'est pas configuré sur ce serveur)" : ""}. Tu peux en choisir toi-même, ou mettre le livre de côté.</span>
        ) : !sg?.genre && !sg?.cover ? (
          <span className="text-muted">Rien trouvé{sg?.hardcoverOff ? " (Hardcover n'est pas configuré sur ce serveur)" : ""}. Tu peux choisir les genres toi-même.</span>
        ) : (
          <span className="text-muted">
            Trouvé : « {sg?.matched} »
            {sg?.genreFrom ? ` · genres ${sg.genreFrom}${sg.readers ? `, ${sg.readers} lecteurs` : ""}` : ""}
            {sg?.coverFrom && it.missingCover ? ` · couverture ${sg.coverFrom}` : ""}
          </span>
        )}
      </div>

      {sg?.hardcoverError && <p className="mt-1 text-[12px] text-danger">Hardcover : {sg.hardcoverError}</p>}

      {editable && s !== undefined && s !== "loading" && (
        <div className="mt-2.5">
          {editing ? (
            <GenrePicker value={chosen} onChange={setGenres} suggested={split(sg?.genre)} />
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              {chosen.map((g) => <span key={g} className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold ${current.includes(g) ? "border-line text-ink-2" : "border-violet bg-violet-soft text-violet-deep"}`}>{current.includes(g) ? g : `+ ${g}`}</span>)}
              <button type="button" onClick={() => setEditing(true)} className="rounded-full border border-line px-2.5 py-1 text-[12px] font-semibold text-ink-2 hover:text-ink">
                {chosen.length ? "Modifier" : "Choisir les genres"}
              </button>
            </div>
          )}
        </div>
      )}

      {err && <p className="mt-2 text-[12.5px] text-danger">{err}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Btn tone="primary" onClick={() => void apply()} disabled={busy || (!canGenre && !canCover)}>
          {canGenre && canCover ? "Appliquer genres et couverture" : canCover ? "Prendre la couverture" : canGenre ? "Appliquer les genres" : "Rien à appliquer"}
        </Btn>
        <Btn onClick={() => void skip()} disabled={busy}>Mettre de côté</Btn>
      </div>
    </li>
  );
}

export default function CompleterPage() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [sugg, setSugg] = useState<Record<string, Sugg | "loading" | "error">>({});
  const [tab, setTab] = useState<"missing" | "thin">("missing");
  const [shown, setShown] = useState(PAGE);
  const [err, setErr] = useState<string | null>(null);
  const running = useRef(false);

  const load = useCallback(async () => {
    try { setItems((await adminJson<{ items: Item[] }>("/api/admin/completer")).items); }
    catch (e) { setErr(e instanceof Error ? e.message : "Erreur"); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const lists = useMemo(() => ({
    missing: (items ?? []).filter((it) => it.missingGenre || it.missingCover),
    thin: (items ?? []).filter((it) => it.thin && !it.missingCover),
  }), [items]);
  const list = lists[tab];

  // Interroge Hardcover un livre après l'autre, dans l'ordre d'affichage
  useEffect(() => {
    if (!items || running.current) return;
    const next = list.slice(0, shown).find((it) => !(it.key in sugg));
    if (!next) return;
    running.current = true;
    setSugg((p) => ({ ...p, [next.key]: "loading" }));
    adminJson<Sugg>("/api/admin/completer", { method: "POST", body: JSON.stringify({ action: "suggest", title: next.title, author: next.author, isbn13: next.isbn13 }) })
      .then((d) => setSugg((p) => ({ ...p, [next.key]: d })))
      .catch(() => setSugg((p) => ({ ...p, [next.key]: "error" })))
      .finally(() => { running.current = false; setSugg((p) => ({ ...p })); });
  }, [items, list, shown, sugg]);

  const done = (key: string) => {
    setItems((cur) => (cur ? cur.filter((x) => x.key !== key) : cur));
    window.dispatchEvent(new Event("swena-admin:completer"));
  };

  return (
    <div>
      <PageTitle title="Compléter" hint="Les livres sans genre, sans couverture ou aux genres incomplets, avec une proposition de Hardcover (ou d'Open Library). Rien n'est enregistré sans ton accord." />
      {err && <p className="mb-3 text-sm text-danger">{err}</p>}
      {!items ? (
        <p className="py-10 text-center text-sm text-muted">Chargement…</p>
      ) : (
        <>
          <Tabs value={tab} onChange={(t) => { setTab(t); setShown(PAGE); }} items={[
            { key: "missing", label: "Sans genre ou couverture", count: lists.missing.length },
            { key: "thin", label: "Genres incomplets", count: lists.thin.length },
          ]} />
          {list.length === 0 && <Empty>{tab === "missing" ? "Tous les livres ont un genre et une couverture." : "Aucun livre aux genres incomplets."}</Empty>}
          <ul className="flex flex-col gap-3">
            {list.slice(0, shown).map((it) => <Card key={it.key} it={it} s={sugg[it.key]} onDone={() => done(it.key)} />)}
          </ul>
          {list.length > shown && (
            <div className="mt-4 flex justify-center"><Btn onClick={() => setShown((n) => n + PAGE)}>Voir les {Math.min(PAGE, list.length - shown)} suivants</Btn></div>
          )}
        </>
      )}
    </div>
  );
}
