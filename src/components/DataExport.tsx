"use client";

import { useState } from "react";
import { exportAll, exportBooks, saveFile } from "../lib/exportData";

type Kind = "books" | "all";
const ROWS: { kind: Kind; title: string; desc: string }[] = [
  { kind: "books", title: "Mes livres", desc: "Un tableau à ouvrir dans Excel, Numbers ou Google Sheets" },
  { kind: "all", title: "Toutes mes données", desc: "Livres, séances, notes, critiques, mangas, messages envoyés… (fichier JSON)" },
];

/** Paramètres > Mes données. Le fichier est préparé, puis enregistré d'un second appui : l'iPhone refuse le partage après une attente. */
export default function DataExport({ userId, email }: { userId: string; email?: string }) {
  const [busy, setBusy] = useState<Kind | null>(null);
  const [files, setFiles] = useState<Partial<Record<Kind, File>>>({});
  const [error, setError] = useState(false);

  const press = async (kind: Kind) => {
    const ready = files[kind];
    if (ready) { await saveFile(ready); return; }
    setError(false);
    setBusy(kind);
    try {
      const file = kind === "books" ? await exportBooks(userId) : await exportAll(userId, email);
      setFiles((f) => ({ ...f, [kind]: file }));
    } catch (e) {
      console.warn("[export]", e);
      setError(true);
    }
    setBusy(null);
  };

  return (
    <div className="flex flex-col gap-2">
      {ROWS.map((r) => (
        <button key={r.kind} type="button" onClick={() => void press(r.kind)} disabled={busy !== null}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-card p-4 text-left transition-colors hover:border-violet/40 disabled:opacity-60">
          <span className="min-w-0">
            <span className="block font-serif text-[15px] font-medium text-ink">{r.title}</span>
            <span className="block text-xs text-muted">{r.desc}</span>
          </span>
          <span className={files[r.kind] ? "shrink-0 rounded-full bg-violet px-3 py-1.5 text-xs font-semibold text-cream" : "shrink-0 text-xs font-semibold text-violet-deep"}>
            {busy === r.kind ? "Préparation…" : files[r.kind] ? "Enregistrer" : "Préparer"}
          </span>
        </button>
      ))}
      {error && <p role="alert" className="px-1 text-xs font-medium text-danger">Le fichier n&apos;a pas pu être préparé. Réessaie dans un instant.</p>}
    </div>
  );
}
