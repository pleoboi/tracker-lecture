"use client";

import { useRef, useState } from "react";
import { Button, Modal } from "./ui";

const KINDS = [
  { id: "bug", label: "Bug", title: "Signaler un bug", short: "Quelque chose ne marche pas", hint: "Quelque chose ne marche pas" },
  { id: "idee", label: "Idée", title: "Proposer une idée", short: "Une fonctionnalité qui manque", hint: "Une fonctionnalité qui te manque" },
  { id: "retour", label: "Remarque", title: "Donner un avis", short: "Un avis, une suggestion", hint: "Un avis, une suggestion" },
  { id: "jaime", label: "J'aime", title: "Ce que tu aimes", short: "Tes fonctionnalités préférées", hint: "Les fonctionnalités que tu aimes bien, pour savoir quoi garder et améliorer" },
] as const;

function KindIcon({ id }: { id: string }) {
  const c = { viewBox: "0 0 24 24", className: "h-[19px] w-[19px]", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (id === "bug") return (<svg {...c}><path d="M9 7.5a3 3 0 0 1 6 0" /><rect x="7.5" y="7.5" width="9" height="11" rx="4.5" /><path d="M12 10.5v8M3.5 12h4M16.5 12h4M4.5 6.5l3 2.5M19.5 6.5 16.5 9M4.5 19l3-2.5M19.5 19l-3-2.5" /></svg>);
  if (id === "idee") return (<svg {...c}><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" /></svg>);
  if (id === "jaime") return (<svg {...c}><path d="M12 20.5s-7.5-4.6-9.2-9.3C1.7 8 3.6 5 6.7 5c1.9 0 3.5 1 5.3 3 1.8-2 3.4-3 5.3-3 3.1 0 5 3 3.9 6.2-1.7 4.7-9.2 9.3-9.2 9.3Z" /></svg>);
  return (<svg {...c}><path d="M21 15a2 2 0 0 1-2 2H8l-5 4V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /><path d="M8 9h8M8 12.5h5" /></svg>);
}

const FEATURES = {
  books: ["Suivi de lecture", "Statistiques", "Badges", "Champion du jour", "Citations", "Quiz", "Clubs", "Messages", "Wrapped", "Import Goodreads"],
  manga: ["Suivi des chapitres", "Sorties", "Statistiques", "Badges", "Activité des amis", "Planches", "Messages", "Wrapped"],
};

const MAX_IMAGES = 3;

/** Réduit la capture (1600 px max, JPEG) pour rester sous la limite d'envoi du serveur. */
async function shrink(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.82));
    return blob ? new File([blob], "capture.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

/** Sous « Swena, c'est mieux entre amis » : un endroit pour signaler un bug, proposer une idée ou donner un avis. */
export default function FeedbackCard({ universe, userId }: { universe: "books" | "manga"; userId?: string }) {
  const manga = universe === "manga";
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<(typeof KINDS)[number]["id"]>("bug");
  const [message, setMessage] = useState("");
  const [liked, setLiked] = useState<string[]>([]);
  const [images, setImages] = useState<{ file: File; url: string }[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  if (!userId) return null;

  const close = () => {
    setOpen(false);
    if (done) { setDone(false); setMessage(""); setLiked([]); setImages([]); setKind("bug"); }
    setError(null);
  };

  const addFiles = async (list: FileList | null) => {
    if (!list) return;
    const picked = [...list].filter((f) => f.type.startsWith("image/")).slice(0, MAX_IMAGES - images.length);
    const small = await Promise.all(picked.map(shrink));
    setImages((prev) => [...prev, ...small.map((file) => ({ file, url: URL.createObjectURL(file) }))].slice(0, MAX_IMAGES));
    if (input.current) input.current.value = "";
  };

  const fullMessage = [kind === "jaime" && liked.length ? `J'aime : ${liked.join(", ")}` : "", message.trim()].filter(Boolean).join("\n\n");

  const send = async () => {
    setSending(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.set("kind", kind);
      fd.set("message", fullMessage);
      fd.set("page", window.location.pathname);
      images.forEach((i) => fd.append("images", i.file));
      const res = await fetch("/api/feedback", { method: "POST", body: fd });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Envoi impossible.");
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Envoi impossible.");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <section className="mt-9">
        {/* Séparateur avec titre, comme les autres rubriques */}
        <div className="mb-3 flex items-center gap-3">
          <div className="h-px flex-1 bg-line" />
          <span className="text-[9.5px] font-bold uppercase tracking-[0.2em] text-muted">La boîte à idées</span>
          <div className="h-px flex-1 bg-line" />
        </div>

        <div className={`relative overflow-hidden px-4 pb-4 pt-5 ${manga ? "manga-panel" : "rounded-3xl border border-line bg-card"}`}>
          {!manga && (
            <>
              <span className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-violet-soft" />
              <span className="pointer-events-none absolute -bottom-12 -left-8 h-28 w-28 rounded-full bg-violet-soft/60" />
            </>
          )}
          <div className="relative">
            <h3 className="font-serif text-[19px] font-black leading-tight text-ink">Swena se construit avec toi</h3>
            <p className="mt-1 max-w-[290px] text-[12.5px] leading-snug text-muted">
              Chaque message est lu. Les idées qui reviennent finissent dans une prochaine mise à jour.
            </p>

            <div className="mt-4 grid grid-cols-4 gap-2">
              {KINDS.map((k) => (
                <button
                  key={k.id}
                  title={k.short}
                  type="button"
                  onClick={() => { setKind(k.id); setOpen(true); }}
                  className={`btn-press group flex flex-col items-center gap-1.5 px-1 pb-2.5 pt-3 text-center transition-colors ${manga ? "rounded-md border-2 border-ink bg-paper shadow-[2px_2px_0_var(--color-ink)]" : "rounded-2xl border border-line bg-paper hover:border-violet/60"}`}
                >
                  <span className={`flex h-10 w-10 items-center justify-center rounded-full ${manga ? "bg-violet text-cream" : "bg-violet-soft text-violet-deep transition-colors group-hover:bg-violet group-hover:text-cream"}`}>
                    <KindIcon id={k.id} />
                  </span>
                  <span className="text-[12px] font-bold text-ink">{k.label}</span>
                </button>
              ))}
            </div>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-muted">
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="1.8" /><path d="m21 16-5-5-9 9" /></svg>
              Tu peux joindre des captures d&apos;écran
            </p>
          </div>
        </div>
      </section>

      <Modal
        open={open}
        onClose={close}
        title={done ? "Merci !" : KINDS.find((k) => k.id === kind)!.title}
        footer={
          done ? (
            <Button onClick={close} className="w-full py-2.5">Fermer</Button>
          ) : (
            <div className="flex gap-2">
              <Button variant="ghost" onClick={close} className="flex-1 py-2.5">Annuler</Button>
              <Button onClick={send} disabled={sending || fullMessage.length < 5} className="flex-1 py-2.5">{sending ? "Envoi…" : "Envoyer"}</Button>
            </div>
          )
        }
      >
        {done ? (
          <p className="text-[14px] leading-relaxed text-ink-2">Ton message est bien parti. Chaque retour est lu, et ceux qui font avancer Swena sont pris en compte.</p>
        ) : (
          <div className="flex flex-col gap-4">
            <p className="-mt-2 text-[13px] text-muted">{KINDS.find((k) => k.id === kind)!.hint}.</p>

            {kind === "jaime" && (
              <div className="flex flex-wrap gap-2">
                {FEATURES[universe].map((f) => {
                  const on = liked.includes(f);
                  return (
                    <button
                      key={f}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setLiked((l) => (on ? l.filter((x) => x !== f) : [...l, f]))}
                      className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${on ? "border-violet bg-violet text-cream" : "border-line bg-card text-ink-2 hover:border-violet/60"}`}
                    >
                      {f}
                    </button>
                  );
                })}
              </div>
            )}

            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={kind === "jaime" ? 3 : 6}
              maxLength={4000}
              placeholder={kind === "bug" ? "Que s'est-il passé ? Sur quelle page ?" : kind === "idee" ? "Décris ce que tu aimerais pouvoir faire…" : kind === "jaime" ? "Pourquoi ? (facultatif)" : "Écris ce que tu veux nous dire…"}
              className="w-full resize-none rounded-xl border border-line bg-input px-3 py-2.5 text-[14px] text-ink outline-none focus:border-violet"
            />

            <div>
              <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={(e) => addFiles(e.target.files)} />
              {images.length === 0 ? (
                <button
                  type="button"
                  onClick={() => input.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
                  className="group flex w-full items-center gap-3.5 rounded-2xl border border-dashed border-violet/50 bg-violet-soft/40 px-4 py-3.5 text-left transition-colors hover:border-violet hover:bg-violet-soft"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-violet text-cream shadow-sm transition-transform group-hover:scale-105">
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="1.8" /><path d="m21 16-5-5-9 9" /></svg>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13.5px] font-semibold text-ink">Ajouter une capture d&apos;écran</span>
                    <span className="block text-[11.5px] text-muted">Une image vaut mille mots · {MAX_IMAGES} maximum</span>
                  </span>
                </button>
              ) : (
                <div className="grid grid-cols-3 gap-2.5">
                  {images.map((img, i) => (
                    <div key={img.url} className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-line bg-card shadow-sm">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img.url} alt={`Capture ${i + 1}`} className="h-full w-full object-cover" />
                      <button type="button" onClick={() => setImages((p) => p.filter((_, j) => j !== i))} className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-[11px] text-white backdrop-blur-sm" aria-label="Retirer la capture">✕</button>
                    </div>
                  ))}
                  {images.length < MAX_IMAGES && (
                    <button type="button" onClick={() => input.current?.click()} className="flex aspect-[3/4] flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-violet/50 bg-violet-soft/40 text-violet-deep transition-colors hover:border-violet hover:bg-violet-soft">
                      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
                      <span className="text-[11px] font-semibold">Ajouter</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {error && <p className="text-[12.5px] font-semibold text-danger">{error}</p>}
          </div>
        )}
      </Modal>
    </>
  );
}
