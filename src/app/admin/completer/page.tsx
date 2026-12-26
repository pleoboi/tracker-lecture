"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { adminJson } from "../../../lib/adminFetch";
import { PageTitle, Tabs, Empty, Btn, GenrePicker } from "../ui";
import { GenreDeck, DarkDeck, type DeckItem } from "./SwipeDeck";
import { addable, defaultPicks, pickFill, FillPicker, HintGenres, type Fill, type FillKey, type Suggestion } from "../HardcoverExtras";

type Item = DeckItem & { isbn13: string; missingGenre: boolean; missingCover: boolean; thin: boolean };
type Sugg = Suggestion;
/** Ce que chaque carte affichée enverrait si on la validait telle quelle. */
type Drafts = Record<string, { genre: string; fill?: Fill }>;

const PAGE = 20;
const split = (s: string | null | undefined) => (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);

/** Un livre sans genre, sans couverture ou aux genres incomplets, avec ce que Hardcover (ou Open Library) propose. */
function Card({ it, s, onDone, onDraft }: { it: Item; s: Sugg | "loading" | "error" | undefined; onDone: () => void; onDraft: (d: Drafts[string] | null) => void }) {
  const [genres, setGenres] = useState<string[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState<FillKey[] | null>(null);
  const [useCover, setUseCover] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const sg = typeof s === "object" ? s : null;
  // Genres déjà enregistrés gardés, ceux de Hardcover ajoutés à la suite.
  const current = split(it.current);
  const added = addable(split(sg?.genre), current);
  const chosen = genres ?? [...current, ...added];
  const changed = chosen.length !== current.length || chosen.some((g) => !current.includes(g));
  const editable = it.missingGenre || it.thin;
  // Pas de validation à l'aveugle tant que la recherche n'a pas répondu
  const ready = s !== undefined && s !== "loading";
  const canGenre = ready && chosen.length > 0 && (it.missingGenre || (it.thin && changed));
  const canCover = it.missingCover && !!sg?.cover && useCover;
  const picks = picked ?? defaultPicks(sg?.extras);
  const fill = pickFill(sg?.extras, picks);
  const genreText = chosen.join(", ");
  useEffect(() => { onDraft(canGenre ? { genre: genreText, fill } : null); });

  async function apply() {
    setBusy(true); setErr(null);
    try {
      await adminJson("/api/admin/completer", { method: "POST", body: JSON.stringify({ action: "apply", ids: it.ids, genre: canGenre ? genreText : undefined, fill, replace: !it.missingGenre, cover: canCover ? sg!.cover : undefined }) });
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
            {it.thin && <span className="rounded-full bg-violet-soft px-2 py-0.5 text-[11px] font-semibold text-violet-deep">Genres incomplets</span>}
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
          <span className="text-muted">{sg?.hints?.length ? "Aucun genre voté pour ce livre, mais voici des pistes" : sg?.matched ? `« ${sg.matched} » trouvé, mais sans genre à ajouter` : "Livre introuvable sur Hardcover et Open Library"}{sg?.hardcoverOff ? " (Hardcover n'est pas configuré sur ce serveur)" : ""}.</span>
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

      {editable && ready && <HintGenres hints={sg?.hints ?? []} sel={chosen} onAdd={(g) => setGenres([...chosen, ...g])} />}
      <FillPicker extras={sg?.extras} picks={picks} onChange={setPicked} />

      {err && <p className="mt-2 text-[12.5px] text-danger">{err}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Btn tone="primary" onClick={() => void apply()} disabled={busy || (!canGenre && !canCover && !fill)}>
          {canGenre && canCover ? "Appliquer genres et couverture" : canCover ? "Prendre la couverture" : canGenre ? "Appliquer les genres" : fill ? "Compléter la fiche" : "Rien à appliquer"}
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

  // Mode « à balayer » : un livre à la fois, plein écran
  const [deck, setDeck] = useState<"genres" | "dark" | null>(null);
  const [romances, setRomances] = useState<DeckItem[] | null>(null);
  const loadRomances = useCallback(() => {
    adminJson<{ items: DeckItem[] }>("/api/admin/completer?deck=dark").then((d) => setRomances(d.items)).catch(() => {});
  }, []);
  useEffect(() => { loadRomances(); }, [loadRomances]);
  const toSort = useMemo(() => (items ?? []).filter((it) => it.missingGenre || it.thin), [items]);
  // Livres sous les yeux dans le paquet : leurs recherches passent en premier
  const [ahead, setAhead] = useState<string[]>([]);
  const closeDeck = () => { setDeck(null); void load(); loadRomances(); window.dispatchEvent(new Event("swena-admin:completer")); };

  // Interroge Hardcover un livre après l'autre, dans l'ordre d'affichage
  useEffect(() => {
    if (!items || running.current) return;
    if (deck === "dark") return;
    const queue = deck === "genres" ? ahead.flatMap((k) => items.find((it) => it.key === k) ?? []) : list.slice(0, shown);
    const next = queue.find((it) => !(it.key in sugg));
    if (!next) return;
    running.current = true;
    setSugg((p) => ({ ...p, [next.key]: "loading" }));
    adminJson<Sugg>("/api/admin/completer", { method: "POST", body: JSON.stringify({ action: "suggest", title: next.title, author: next.author, isbn13: next.isbn13, ids: next.ids }) })
      .then((d) => setSugg((p) => ({ ...p, [next.key]: d })))
      .catch(() => setSugg((p) => ({ ...p, [next.key]: "error" })))
      // Petite pause entre deux livres, pour ne pas dépasser le nombre de demandes accepté par Hardcover
      .finally(() => setTimeout(() => { running.current = false; setSugg((p) => ({ ...p })); }, 1500));
  }, [items, list, shown, sugg, deck, ahead]);

  const done = (key: string) => {
    setItems((cur) => (cur ? cur.filter((x) => x.key !== key) : cur));
    window.dispatchEvent(new Event("swena-admin:completer"));
  };

  // Validation groupée : les cartes affichées qui ont des genres à ajouter, avec les retouches faites à la main
  const drafts = useRef<Drafts>({});
  const [bulk, setBulk] = useState<string | null>(null);
  async function applyAll() {
    const todo = lists.thin.slice(0, shown).filter((it) => drafts.current[it.key]);
    if (!todo.length) { setErr("Aucune proposition à valider pour l'instant : attends la fin des recherches."); return; }
    if (!confirm(`Valider les genres proposés pour ${todo.length} livre${todo.length > 1 ? "s" : ""} ?`)) return;
    setErr(null);
    for (const [i, it] of todo.entries()) {
      setBulk(`${i + 1} / ${todo.length}`);
      const d = drafts.current[it.key];
      if (!d) continue;
      try {
        await adminJson("/api/admin/completer", { method: "POST", body: JSON.stringify({ action: "apply", ids: it.ids, genre: d.genre, replace: true, fill: d.fill }) });
        done(it.key);
      } catch (e) { setErr(`Arrêté à « ${it.title} » : ${e instanceof Error ? e.message : "erreur"}`); break; }
    }
    setBulk(null);
  }

  return (
    <div>
      <PageTitle title="Compléter" hint="Les livres sans genre, sans couverture ou aux genres incomplets, avec une proposition de Hardcover (ou d'Open Library). Rien n'est enregistré sans ton accord." />
      {err && <p className="mb-3 text-sm text-danger">{err}</p>}
      {!items ? (
        <p className="py-10 text-center text-sm text-muted">Chargement…</p>
      ) : (
        <>
          <div className="mb-5">
            <button type="button" disabled={!toSort.length} onClick={() => setDeck("genres")} className="flex w-full items-center gap-4 rounded-2xl border border-violet/50 bg-violet-soft p-4 text-left disabled:opacity-50">
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-bold">Trier les genres</span>
                <span className="mt-0.5 block text-[12.5px] leading-snug text-ink-2">Un livre à la fois : à droite tu valides, à gauche tu passes.</span>
                <span className="mt-1.5 block text-[12.5px] font-bold text-violet-deep">{toSort.length ? `${toSort.length} livre${toSort.length > 1 ? "s" : ""} à trier` : "Tout est trié"}</span>
              </span>
              <span className="shrink-0 rounded-full bg-violet px-4 py-2 text-[13px] font-bold text-white">Commencer</span>
            </button>
            {!!romances?.length && (
              <button type="button" onClick={() => setDeck("dark")} className="mt-2 py-1 text-[12.5px] font-semibold text-violet-deep underline underline-offset-2">Dark romance ou pas ? Vérifier {romances.length} romance{romances.length > 1 ? "s" : ""}</button>
            )}
          </div>
          {deck === "genres" && <GenreDeck items={toSort} sugg={sugg} onAhead={setAhead} onClose={closeDeck} />}
          {deck === "dark" && romances && <DarkDeck items={romances} onClose={closeDeck} />}
          <Tabs value={tab} onChange={(t) => { setTab(t); setShown(PAGE); }} items={[
            { key: "missing", label: "Sans genre ou couverture", count: lists.missing.length },
            { key: "thin", label: "Genres incomplets", count: lists.thin.length },
          ]} />
          {list.length === 0 && <Empty>{tab === "missing" ? "Tous les livres ont un genre et une couverture." : "Aucun livre aux genres incomplets."}</Empty>}
          {tab === "thin" && list.length > 0 && (
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="min-w-0 text-[12px] text-muted">Vérifie les propositions, retouche si besoin, puis valide tout d&apos;un coup.</p>
              <Btn tone="primary" disabled={!!bulk} onClick={() => void applyAll()}>{bulk ?? "Tout valider"}</Btn>
            </div>
          )}
          <ul className="flex flex-col gap-3">
            {list.slice(0, shown).map((it) => <Card key={it.key} it={it} s={sugg[it.key]} onDone={() => done(it.key)} onDraft={(d) => { if (d) drafts.current[it.key] = d; else delete drafts.current[it.key]; }} />)}
          </ul>
          {list.length > shown && (
            <div className="mt-4 flex justify-center"><Btn onClick={() => setShown((n) => n + PAGE)}>Voir les {Math.min(PAGE, list.length - shown)} suivants</Btn></div>
          )}
        </>
      )}
    </div>
  );
}
