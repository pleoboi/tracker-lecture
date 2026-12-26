"use client";

/** Tri « à balayer » : un livre à la fois en plein écran, à droite pour oui, à gauche pour non. */
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { adminJson } from "../../../lib/adminFetch";
import { CANONICAL_GENRES } from "../../../lib/genres";
import { addable, defaultPicks, pickFill, type Suggestion } from "../HardcoverExtras";

export type DeckItem = { key: string; ids: number[]; title: string; author: string; copies: number; current: string; cover: string | null; summary: string; dark?: boolean };
type Dir = "left" | "right";
type Saved = { before: unknown[]; decision: string } | null;
type Sugg = Suggestion | "loading" | "error" | undefined;

const post = <T,>(body: object) => adminJson<T>("/api/admin/completer", { method: "POST", body: JSON.stringify(body) });
const split = (s: string | null | undefined) => (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const LIMIT = 90;

function Cover({ src, title }: { src: string | null; title: string }) {
  const [broken, setBroken] = useState(false);
  return src && !broken ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" draggable={false} onError={() => setBroken(true)} className="h-40 w-[107px] shrink-0 rounded-lg object-cover shadow-md" />
  ) : (
    <div className="flex h-40 w-[107px] shrink-0 items-center justify-center rounded-lg bg-violet-soft p-2 text-center text-[12px] font-bold text-violet-deep">{title.slice(0, 60)}</div>
  );
}

function Icon({ d }: { d: string }) {
  return <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
}

function Round({ label, d, look, onClick, disabled }: { label: string; d: string; look: string; onClick: () => void; disabled: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="flex w-20 flex-col items-center gap-1 text-[11.5px] font-semibold text-ink-2 disabled:opacity-35">
      <span className={`flex items-center justify-center rounded-full border-2 bg-card transition-transform active:scale-90 ${look}`}><Icon d={d} /></span>{label}
    </button>
  );
}

/**
 * `save` enregistre le choix et renvoie de quoi l'annuler (null : rien à annuler côté base).
 * `block` renvoie un message si le choix n'est pas possible pour l'instant.
 */
function Deck({ title, items, left, right, save, block, children, onTop, onClose }: {
  title: string; items: DeckItem[]; left: string; right: string;
  save: (it: DeckItem, dir: Dir) => Promise<Saved>; block?: (it: DeckItem, dir: Dir) => string | null;
  children: (it: DeckItem) => React.ReactNode; onTop?: (keys: string[]) => void; onClose: () => void;
}) {
  // Liste figée à l'ouverture : elle ne bouge pas pendant le tri
  const [list, setList] = useState(items);
  const [pos, setPos] = useState(0);
  const [drag, setDrag] = useState(0);
  const [leaving, setLeaving] = useState<Dir | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [undoing, setUndoing] = useState(false);
  const history = useRef<{ it: DeckItem; job: Promise<Saved> }[]>([]);
  const start = useRef<{ x: number; y: number; on: boolean } | null>(null);
  const moved = useRef(false);
  const busy = useRef(false);
  const it = list[pos];

  useEffect(() => { onTop?.(list.slice(pos, pos + 4).map((x) => x.key)); }, [list, pos, onTop]);
  useEffect(() => {
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = old; };
  }, []);

  const go = useCallback((dir: Dir) => {
    if (!it || busy.current) return;
    const why = block?.(it, dir);
    if (why) { setNote(why); setDrag(0); return; }
    busy.current = true;
    setNote(null); setLeaving(dir);
    const job = save(it, dir);
    const entry = { it, job };
    history.current.push(entry);
    job.catch((e) => {
      // Pas enregistré : on le dit et le livre revient à la fin du paquet
      history.current = history.current.filter((h) => h !== entry);
      setNote(`« ${it.title} » n'a pas été enregistré (${e instanceof Error ? e.message : "erreur"}). Il revient à la fin.`);
      setList((l) => [...l, it]);
    });
    setTimeout(() => { setPos((p) => p + 1); setDrag(0); setLeaving(null); busy.current = false; }, 220);
  }, [it, block, save]);

  const undo = useCallback(async () => {
    const last = history.current[history.current.length - 1];
    if (!last || busy.current) return;
    busy.current = true; setUndoing(true); setNote(null);
    try {
      const saved = await last.job;
      if (saved) await post({ action: "undo", before: saved.before, decision: saved.decision });
      history.current.pop();
      // Si le livre précédent n'est pas celui qu'on annule (un échec est revenu à la fin), on le remet sous les yeux
      if (list[pos - 1] === last.it) setPos(pos - 1);
      else setList((l) => [...l.slice(0, pos), last.it, ...l.slice(pos)]);
    } catch (e) { setNote(`Annulation impossible : ${e instanceof Error ? e.message : "erreur"}`); }
    busy.current = false; setUndoing(false);
  }, [list, pos]);

  async function close() {
    // Laisse finir les derniers enregistrements avant de recharger la liste
    await Promise.allSettled(history.current.map((h) => h.job));
    onClose();
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go("right");
      else if (e.key === "ArrowLeft") go("left");
      else if (e.key === "Backspace") void undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, undo]);

  const x = leaving ? (leaving === "right" ? 600 : -600) : drag;
  const hint = Math.min(1, Math.abs(x) / LIMIT);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-paper text-ink" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="mx-auto w-full max-w-md px-4 pt-3">
        <div className="flex items-center gap-3">
          <h2 className="min-w-0 flex-1 truncate text-[16px] font-bold">{title}</h2>
          <span className="text-[12.5px] font-semibold tabular-nums text-muted">{Math.min(pos, list.length)} / {list.length}</span>
          <button type="button" onClick={() => void close()} className="rounded-full border border-line px-3 py-1.5 text-[12.5px] font-semibold text-ink-2">Terminer</button>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-violet transition-[width] duration-300" style={{ width: `${list.length ? (pos / list.length) * 100 : 100}%` }} /></div>
        {note && <p role="status" className="mt-2 text-[12.5px] font-semibold text-danger">{note}</p>}
      </div>

      <div className="relative mx-auto min-h-0 w-full max-w-md flex-1 px-4 py-4">
        {it ? (
          <>
            {list[pos + 1] && <div className="absolute inset-x-7 bottom-2 top-6 rounded-3xl border border-line bg-card opacity-60" aria-hidden />}
            <div
              key={`${it.key}-${pos}`}
              onPointerDown={(e) => { if (e.isPrimary && !leaving) { start.current = { x: e.clientX, y: e.clientY, on: false }; moved.current = false; } }}
              onPointerMove={(e) => {
                const s = start.current;
                if (!s) return;
                const dx = e.clientX - s.x;
                if (!s.on) {
                  if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(e.clientY - s.y)) return;
                  s.on = true; moved.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                }
                setDrag(dx);
              }}
              onPointerUp={(e) => {
                const s = start.current; start.current = null;
                if (!s?.on) return;
                const dx = e.clientX - s.x;
                if (Math.abs(dx) > LIMIT) go(dx > 0 ? "right" : "left"); else setDrag(0);
              }}
              onPointerCancel={() => { start.current = null; setDrag(0); }}
              onClickCapture={(e) => { if (moved.current) { e.preventDefault(); e.stopPropagation(); moved.current = false; } }}
              className={`relative flex h-full select-none flex-col overflow-hidden rounded-3xl border border-line bg-card shadow-lg motion-reduce:transition-none ${drag && !leaving ? "" : "transition-transform duration-200"}`}
              style={{ transform: `translateX(${x}px) rotate(${x / 22}deg)`, touchAction: "pan-y" }}
            >
              {/* pan-y aussi ici : c'est la zone qui défile qui décide si le geste horizontal nous revient */}
              <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-4" style={{ touchAction: "pan-y" }}>
                <div className="flex gap-3.5">
                  <Cover key={it.key} src={it.cover} title={it.title} />
                  <div className="min-w-0 flex-1">
                    <h3 className="line-clamp-4 text-[18px] font-bold leading-snug">{it.title}</h3>
                    <p className="mt-1 text-[13px] text-muted">{it.author || "Auteur inconnu"}{it.copies > 1 ? ` · ${it.copies} membres` : ""}</p>
                  </div>
                </div>
                {children(it)}
              </div>
              {x !== 0 && (
                <div className={`pointer-events-none absolute top-5 rounded-xl border-[3px] bg-card px-3 py-1 text-[18px] font-extrabold ${x > 0 ? "left-4 -rotate-12 border-success text-success" : "right-4 rotate-12 border-danger text-danger"}`} style={{ opacity: hint }}>{x > 0 ? right : left}</div>
              )}
            </div>
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-success/15 text-success"><Icon d="M5 13l4 4L19 7" /></div>
            <p className="text-[18px] font-bold">Paquet terminé</p>
            <p className="text-[13px] text-muted">Tout est enregistré au fur et à mesure.</p>
            <button type="button" onClick={() => void close()} className="mt-2 rounded-full bg-violet px-5 py-2.5 text-[14px] font-bold text-white">Revenir à la liste</button>
          </div>
        )}
      </div>

      <div className="mx-auto flex w-full max-w-md items-start justify-center gap-7 px-4 pb-4">
        <Round label={left} d="M6 6l12 12M18 6L6 18" look="h-16 w-16 border-danger text-danger" onClick={() => go("left")} disabled={!it} />
        <Round label="Annuler" d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3" look="mt-2 h-12 w-12 border-line text-ink-2" onClick={() => void undo()} disabled={pos === 0 || undoing} />
        <Round label={right} d="M5 13l4 4L19 7" look="h-16 w-16 border-success text-success" onClick={() => go("right")} disabled={!it} />
      </div>
    </div>,
    document.body,
  );
}

function Chip({ g, on, onClick }: { g: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`rounded-full border px-3 py-2 text-[13px] font-semibold ${on ? "border-violet bg-violet text-white" : "border-line text-ink-2"}`}>{g}</button>
  );
}

/** Ajoute ou retire un genre ; une dark romance est aussi une romance, et Fiction exclut Non-Fiction. */
function toggle(sel: string[], g: string): string[] {
  if (sel.includes(g)) return sel.filter((x) => x !== g && !(g === "Romance" && x === "Dark Romance"));
  const kept = sel.filter((x) => (g === "Non-Fiction" ? x !== "Fiction" && x !== "Roman" : g === "Fiction" || g === "Roman" ? x !== "Non-Fiction" : true));
  return [...kept, ...(g === "Dark Romance" && !kept.includes("Romance") ? ["Romance"] : []), g];
}

const QUICK = ["Romance", "Dark Romance", "Fantasy", "Thriller", "Policier", "Drame", "Histoire", "Young Adult", "Littérature contemporaine"];

export function GenreDeck({ items, sugg, onAhead, onClose }: { items: DeckItem[]; sugg: Record<string, Sugg>; onAhead: (keys: string[]) => void; onClose: () => void }) {
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [all, setAll] = useState<string | null>(null);
  const found = (it: DeckItem) => { const s = sugg[it.key]; return typeof s === "object" ? s : null; };
  const chosen = (it: DeckItem) => {
    const current = split(it.current);
    return picked[it.key] ?? [...current, ...addable(split(found(it)?.genre), current)];
  };
  const searching = (it: DeckItem) => sugg[it.key] === undefined || sugg[it.key] === "loading";

  return (
    <Deck
      title="Trier les genres" items={items} left="Plus tard" right="Valider" onTop={onAhead} onClose={onClose}
      block={(it, dir) => {
        if (dir === "left") return null;
        if (searching(it) && !picked[it.key]) return "Encore un instant, la recherche n'est pas finie. Tu peux aussi choisir les genres toi-même.";
        return chosen(it).length ? null : "Choisis au moins un genre avant de valider.";
      }}
      save={async (it, dir) => {
        if (dir === "left") return null;
        const extras = found(it)?.extras;
        const r = await post<{ before: unknown[] }>({ action: "apply", ids: it.ids, key: it.key, reviewed: true, replace: true, genre: chosen(it).join(", "), fill: pickFill(extras, defaultPicks(extras)) });
        return { before: r.before, decision: `thin:${it.key}` };
      }}
    >
      {(it) => {
        const s = found(it), sel = chosen(it), current = split(it.current);
        const proposed = [...new Set([...current, ...addable(split(s?.genre), current), ...(s?.hints ?? []).flatMap((h) => h.genres)])];
        const quick = QUICK.filter((g) => !proposed.includes(g));
        const others = CANONICAL_GENRES.filter((g) => !proposed.includes(g) && !quick.includes(g));
        // Un genre pris dans « Tous les genres » reste visible une fois la liste repliée
        const extra = others.filter((g) => sel.includes(g));
        const fill = pickFill(s?.extras, defaultPicks(s?.extras));
        const chips = (list: readonly string[]) => <div className="flex flex-wrap gap-2">{list.map((g) => <Chip key={g} g={g} on={sel.includes(g)} onClick={() => setPicked((p) => ({ ...p, [it.key]: toggle(sel, g) }))} />)}</div>;
        const label = "mb-2 mt-4 text-[12px] font-semibold text-muted";
        return (
          <>
            <p className={label}>{searching(it) ? "Recherche des genres…" : s?.hardcoverError ? `Hardcover : ${s.hardcoverError}` : proposed.length ? "Touche pour garder ou enlever" : "Rien trouvé, choisis toi-même"}</p>
            {chips(proposed)}
            <p className={label}>Souvent utilisés</p>
            {chips([...quick, ...(all === it.key ? [] : extra)])}
            {all === it.key ? <><p className={label}>Tous les autres</p>{chips(others)}</> : (
              <button type="button" onClick={() => setAll(it.key)} className="mt-3 py-1 text-[13px] font-semibold text-violet-deep underline underline-offset-2">Voir tous les genres</button>
            )}
            {fill && <p className="mt-3 text-[12px] text-muted">Ajouté aussi à la fiche : {[fill.pages && `${fill.pages} pages`, fill.year && `paru en ${fill.year}`, fill.summary && "le résumé"].filter(Boolean).join(", ")}.</p>}
            {it.summary && <p className="mt-4 text-[13px] leading-relaxed text-ink-2">{it.summary}{it.summary.length >= 600 ? "…" : ""}</p>}
          </>
        );
      }}
    </Deck>
  );
}

export function DarkDeck({ items, onClose }: { items: DeckItem[]; onClose: () => void }) {
  return (
    <Deck
      title="Dark romance ou pas ?" items={items} left="Non" right="Dark" onClose={onClose}
      save={async (it, dir) => {
        const r = await post<{ before: unknown[] }>({ action: "dark", ids: it.ids, key: it.key, dark: dir === "right" });
        return { before: r.before, decision: `dark:${it.key}` };
      }}
    >
      {(it) => (
        <>
          <p className={`mt-4 inline-block rounded-full px-3 py-1.5 text-[12.5px] font-bold ${it.dark ? "bg-violet text-white" : "bg-violet-soft text-violet-deep"}`}>{it.dark ? "Classé Dark Romance pour l'instant" : "Classé Romance pour l'instant"}</p>
          <p className="mt-3 text-[12.5px] text-muted">{split(it.current).join(" · ")}</p>
          <p className="mt-4 text-[13.5px] leading-relaxed text-ink-2">{it.summary ? `${it.summary}${it.summary.length >= 600 ? "…" : ""}` : "Pas de résumé pour ce livre."}</p>
        </>
      )}
    </Deck>
  );
}
