"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { adminJson } from "../../../lib/adminFetch";
import CoverPickerModal from "../../../components/CoverPickerModal";
import { PageTitle, Tabs, Empty, Btn, GenrePicker } from "../ui";
import { addable, defaultPicks, pickFill, FillPicker, HintGenres, type FillKey, type Suggestion } from "../HardcoverExtras";

type Book = {
  key: string; title: string; author: string; ids: number[]; members: number; genre: string;
  cover: string | null; missingOnSome: boolean; weak: string | null; isbn: string | null;
};
type Tab = "genre" | "cover" | "quality" | "all";

const SCAN_KEY = "swena-admin-cover-scan";

/** Mesure une couverture dans le navigateur : lien cassé, image vide ou basse résolution. */
function measure(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const t = setTimeout(() => resolve("Ne charge pas"), 12000);
    img.onload = () => {
      clearTimeout(t);
      const w = img.naturalWidth, h = img.naturalHeight;
      if (w <= 2 || h <= 2) resolve("Image vide");
      else if (w < 200 || h < 280) resolve(`Basse résolution (${w}×${h})`);
      else resolve(null);
    };
    img.onerror = () => { clearTimeout(t); resolve("Lien cassé"); };
    img.referrerPolicy = "no-referrer";
    img.src = url;
  });
}

const splitGenres = (s: string | null | undefined) => (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);

/** Genres d'un livre, avec ce que Hardcover (ou Open Library en secours) propose d'ajouter. `onSave` renvoie le message d'erreur, ou null. */
function GenreEditor({ book, onSave, onCancel }: { book: Book; onSave: (g: string) => Promise<string | null>; onCancel: () => void }) {
  const [sel, setSel] = useState<string[]>(() => splitGenres(book.genre));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sugg, setSugg] = useState<Suggestion | "loading" | "error">("loading");
  const [picks, setPicks] = useState<FillKey[]>([]);
  const idList = book.ids.join(",");

  useEffect(() => {
    let alive = true;
    adminJson<Suggestion>("/api/admin/completer", { method: "POST", body: JSON.stringify({ action: "suggest", title: book.title, author: book.author, isbn13: book.isbn ?? "", ids: idList.split(",").map(Number) }) })
      .then((d) => { if (alive) { setSugg(d); setPicks(defaultPicks(d.extras)); } })
      .catch(() => { if (alive) setSugg("error"); });
    return () => { alive = false; };
  }, [book.title, book.author, book.isbn, idList]);

  const found = typeof sugg === "object" ? sugg : null;
  const proposed = splitGenres(found?.genre);
  const toAdd = addable(proposed, sel);
  const fill = pickFill(found?.extras, picks);
  const problem = found?.hardcoverOff ? "la clé n'est pas configurée sur ce serveur" : found?.hardcoverError;

  return (
    <div className="mt-3 rounded-lg border border-line bg-input/60 p-3">
      <div className="mb-3 rounded-lg border border-violet/40 bg-violet-soft p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-violet-deep">Proposés par {found?.genreFrom ?? "Hardcover"}</span>
          {toAdd.length > 1 && <Btn small onClick={() => setSel([...sel, ...toAdd])}>Tout ajouter</Btn>}
        </div>
        {sugg === "loading" ? (
          <p className="mt-1 text-[12px] text-muted">Recherche en cours…</p>
        ) : sugg === "error" ? (
          <p className="mt-1 text-[12px] text-danger">La recherche a échoué.</p>
        ) : (
          <>
            {toAdd.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {toAdd.map((g) => (
                  <button key={g} type="button" onClick={() => setSel([...sel, g])} className="rounded-full border border-violet px-2.5 py-1 text-[12px] font-semibold text-violet-deep">+ {g}</button>
                ))}
              </div>
            )}
            <HintGenres hints={found?.hints ?? []} sel={[...sel, ...toAdd]} onAdd={(g) => setSel([...sel, ...g])} />
            <FillPicker extras={found?.extras} picks={picks} onChange={setPicks} />
            <p className="mt-2 text-[11.5px] text-muted">
              {!found?.matched ? "Livre introuvable." : <>Trouvé : « {found.matched} »{found.readers ? ` · ${found.readers.toLocaleString("fr-FR")} lecteurs` : ""}{proposed.length === 0 ? " · aucun genre renseigné" : toAdd.length === 0 ? " · rien à ajouter" : ""}</>}
            </p>
            {problem && <p className="mt-1 text-[11.5px] text-danger">Hardcover : {problem}</p>}
          </>
        )}
      </div>
      <GenrePicker value={sel} onChange={setSel} suggested={proposed} />
      {error && <p className="mt-2 text-[12.5px] font-semibold text-danger">Pas enregistré : {error}</p>}
      <div className="mt-3 flex items-center justify-end gap-2">
        {!sel.length && <span className="min-w-0 flex-1 truncate text-[12px] text-muted">Choisis au moins un genre</span>}
        <Btn small onClick={onCancel}>Annuler</Btn>
        <Btn small tone="primary" disabled={!sel.length || saving} onClick={async () => { setSaving(true); setError(null);
          try {
            if (fill) await adminJson("/api/admin/completer", { method: "POST", body: JSON.stringify({ action: "apply", ids: book.ids, fill }) });
            setError(await onSave(sel.join(", ")));
          } catch (e) { setError(e instanceof Error ? e.message : "Erreur"); }
          setSaving(false);
        }}>
          {saving ? "Enregistrement…" : `Enregistrer${book.ids.length > 1 ? ` (${book.ids.length} copies)` : ""}`}
        </Btn>
      </div>
    </div>
  );
}

export default function AdminCatalogue() {
  const [books, setBooks] = useState<Book[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(() => {
    const t = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("tab");
    return t && ["genre","cover","quality","all"].includes(t) ? (t as Tab) : "genre";
  });
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [picking, setPicking] = useState<Book | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [scan, setScan] = useState<Record<string, string | null>>(() => {
    try { return typeof window === "undefined" ? {} : JSON.parse(sessionStorage.getItem(SCAN_KEY) || "{}"); } catch { return {}; }
  });
  const [scanning, setScanning] = useState<{ done: number; total: number } | null>(null);
  const stopScan = useRef(false);

  useEffect(() => {
    adminJson<{ books: Book[] }>("/api/admin/catalogue").then((d) => setBooks(d.books)).catch((e: Error) => setErr(e.message));
    return () => { stopScan.current = true; };
  }, []);

  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3000); };

  const runScan = async () => {
    if (!books) return;
    const urls = [...new Set(books.map((b) => b.cover).filter((u): u is string => !!u))].filter((u) => !(u in scan));
    stopScan.current = false;
    setScanning({ done: 0, total: urls.length });
    const acc: Record<string, string | null> = { ...scan };
    let i = 0, done = 0;
    const worker = async () => {
      while (i < urls.length && !stopScan.current) {
        const u = urls[i++];
        acc[u] = await measure(u);
        done++;
        if (done % 10 === 0 || done === urls.length) {
          setScan({ ...acc });
          setScanning({ done, total: urls.length });
        }
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    setScan({ ...acc });
    try { sessionStorage.setItem(SCAN_KEY, JSON.stringify(acc)); } catch {}
    setScanning(null);
  };

  const qualityIssue = (b: Book) => (b.cover ? scan[b.cover] ?? b.weak : null);

  const counts = useMemo(() => {
    const list = books ?? [];
    return {
      genre: list.filter((b) => !b.genre).length,
      cover: list.filter((b) => !b.cover || b.missingOnSome).length,
      quality: list.filter((b) => qualityIssue(b)).length,
      all: list.length,
    };
  }, [books, scan]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => {
    let list = books ?? [];
    if (tab === "genre") list = list.filter((b) => !b.genre);
    if (tab === "cover") list = list.filter((b) => !b.cover || b.missingOnSome);
    if (tab === "quality") list = list.filter((b) => qualityIssue(b));
    const s = q.trim().toLowerCase();
    if (s) list = list.filter((b) => b.title.toLowerCase().includes(s) || b.author.toLowerCase().includes(s));
    return list.slice(0, 200);
  }, [books, tab, q, scan]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = async (b: Book, patch: { genre?: string; cover_url?: string | null }): Promise<string | null> => {
    try {
      await adminJson("/api/admin/catalogue", { method: "PATCH", body: JSON.stringify({ ids: b.ids, ...patch }) });
      setBooks((list) => (list ?? []).map((x) => x.key !== b.key ? x : {
        ...x,
        ...(patch.genre !== undefined ? { genre: patch.genre } : {}),
        ...(patch.cover_url !== undefined ? { cover: patch.cover_url, missingOnSome: false, weak: null } : {}),
      }));
      flash(patch.genre !== undefined ? "Genre enregistré" : patch.cover_url ? "Couverture remplacée" : "Couverture retirée");
      return null;
    } catch (e) {
      flash(`Pas enregistré : ${(e as Error).message}`);
      return (e as Error).message;
    }
  };

  if (err) return <Empty>{err}</Empty>;

  return (
    <div>
      <PageTitle title="Catalogue" hint="Les corrections s'appliquent à toutes les copies du livre, chez tous les membres." />
      <Tabs
        value={tab}
        onChange={(t) => { setTab(t); setEditing(null); }}
        items={[
          { key: "genre", label: "Sans genre", count: counts.genre },
          { key: "cover", label: "Sans couverture", count: counts.cover },
          { key: "quality", label: "Couvertures à revoir", count: counts.quality },
          { key: "all", label: "Tous les livres", count: counts.all },
        ]}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un titre ou un auteur" className="min-w-0 flex-1 rounded-lg border border-line bg-input px-3 py-2 text-[13px] outline-none focus:border-violet" />
        {tab === "quality" && (
          scanning
            ? <Btn onClick={() => { stopScan.current = true; }}>Arrêter ({scanning.done}/{scanning.total})</Btn>
            : <Btn tone="primary" onClick={runScan}>Analyser toutes les couvertures</Btn>
        )}
      </div>
      {tab === "quality" && !scanning && (
        <p className="-mt-2 mb-4 text-[12px] text-muted">
          L&apos;analyse charge chaque couverture pour repérer les liens cassés, les images vides et celles trop petites (moins de 200 px de large). Sans analyse, seules les miniatures connues sont signalées.
        </p>
      )}

      {!books ? (
        <div className="py-16 text-center text-sm text-muted">Chargement du catalogue…</div>
      ) : shown.length === 0 ? (
        <Empty>{tab === "all" ? "Aucun livre trouvé." : "Rien à corriger ici."}</Empty>
      ) : (
        <ul className="flex flex-col gap-2">
          {shown.map((b) => {
            const issue = qualityIssue(b);
            return (
              <li key={b.key} className="rounded-xl border border-line bg-card p-3">
                <div className="flex gap-3">
                  {b.cover
                    ? <img src={b.cover} alt="" referrerPolicy="no-referrer" className="h-[72px] w-12 shrink-0 rounded-[4px] bg-input object-cover" />
                    : <div className="flex h-[72px] w-12 shrink-0 items-center justify-center rounded-[4px] border border-dashed border-line text-[9px] text-muted">vide</div>}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-semibold">{b.title}</div>
                    <div className="truncate text-[12.5px] text-muted">{b.author || "Auteur inconnu"} · {b.members} membre{b.members > 1 ? "s" : ""}</div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {b.genre
                        ? b.genre.split(",").map((g) => <span key={g} className="rounded-full bg-input px-2 py-0.5 text-[10.5px] text-ink-2">{g.trim()}</span>)
                        : <span className="rounded-full bg-danger/15 px-2 py-0.5 text-[10.5px] font-semibold text-danger">Aucun genre</span>}
                      {issue && <span className="rounded-full bg-danger/15 px-2 py-0.5 text-[10.5px] font-semibold text-danger">{issue}</span>}
                      {b.missingOnSome && <span className="rounded-full bg-input px-2 py-0.5 text-[10.5px] text-ink-2">Couverture absente sur certaines copies</span>}
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap justify-end gap-1.5">
                  <Btn small onClick={() => setEditing(editing === b.key ? null : b.key)}>Genres</Btn>
                  <Btn small onClick={() => setPicking(b)}>{b.cover ? "Changer la couverture" : "Ajouter une couverture"}</Btn>
                  {b.missingOnSome && b.cover && <Btn small onClick={() => update(b, { cover_url: b.cover })}>Appliquer à toutes les copies</Btn>}
                  {b.cover && issue && <Btn small tone="danger" onClick={() => { if (confirm(`Retirer la couverture de « ${b.title} » ?`)) update(b, { cover_url: null }); }}>Retirer</Btn>}
                </div>
                {editing === b.key && (
                  <GenreEditor book={b} onCancel={() => setEditing(null)} onSave={async (g) => { const e = await update(b, { genre: g }); if (!e) setEditing(null); return e; }} />
                )}
              </li>
            );
          })}
          {shown.length === 200 && <li className="py-2 text-center text-[12px] text-muted">200 premiers résultats : affine avec la recherche.</li>}
        </ul>
      )}

      {picking && (
        <CoverPickerModal
          title={picking.title}
          author={picking.author}
          currentCover={picking.cover}
          onClose={() => setPicking(null)}
          onPick={(url) => { const b = picking; setPicking(null); update(b, { cover_url: url }); }}
        />
      )}

      {toast && <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-paper shadow-lg md:bottom-8">{toast}</div>}
    </div>
  );
}
