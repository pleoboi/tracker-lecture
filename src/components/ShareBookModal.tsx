"use client";

import { useEffect, useRef, useState } from "react";
import { renderShareCard, shareImage, openInstagramStory, type ShareCardInput } from "../lib/shareCard";

/**
 * Partage d'une lecture façon Letterboxd : un sticker PNG transparent (couverture, avatar, titre, note).
 * Sur téléphone, il est copié puis Instagram s'ouvre sur les stories : on colle le sticker et on le place où on veut.
 */
export default function ShareBookModal({ card, onClose }: { card: ShareCardInput; onClose: () => void }) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [tone, setTone] = useState("#2a1f4a");
  const [error, setError] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const made = useRef(false);
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

  useEffect(() => {
    if (made.current) return; // le mode strict rejoue les effets : une seule génération
    made.current = true;
    renderShareCard(card).then((r) => { setBlob(r.blob); setTone(r.tone); setUrl(URL.createObjectURL(r.blob)); }).catch(() => setError(true));
  }, [card]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", k); };
  }, [onClose]);

  const fileName = `swena-${card.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "lecture"}.png`;
  const text = `${card.title}${card.author ? ` — ${card.author}` : ""} · sur Swena`;
  const say = (t: string) => { setNote(t); setTimeout(() => setNote(null), 6000); };

  async function toStory() {
    if (!blob) return;
    say("Image copiée. Dans la story, touche l'écran puis « Coller ».");
    const r = await openInstagramStory(blob);
    if (r === "copy-failed") {
      const s = await shareImage(blob, fileName, text);
      say(s === "downloaded" ? "Image enregistrée : ajoute-la à ta story." : "");
    }
  }
  async function copyOnly() {
    if (!blob) return;
    try { await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); say("Image copiée."); }
    catch { await shareImage(blob, fileName, text); }
  }
  async function share() {
    if (!blob) return;
    // L'image est aussi copiée : si l'appli voulue (Snapchat…) n'est pas dans le menu, on la colle dedans.
    const copied = navigator.clipboard?.write
      ? navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]).then(() => true, () => false)
      : Promise.resolve(false);
    const r = await shareImage(blob, fileName, text);
    if (r === "downloaded") say("Image enregistrée.");
    else if (await copied) say("Image aussi copiée : tu peux la coller dans n'importe quelle appli.");
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Partager ma lecture" className="fixed inset-0 z-[95] flex items-center justify-center bg-black/70 p-4 [touch-action:none]" onClick={onClose}>
      <div className="flex max-h-full w-full max-w-[340px] flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>
        {/* Aperçu sur un fond de story : le sticker lui-même est transparent */}
        <div className="flex w-full items-center justify-center overflow-hidden rounded-2xl p-5 shadow-2xl" style={{ height: "64dvh", background: `linear-gradient(180deg, ${tone}, #0b0a10)` }}>
          {url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={url} alt="Aperçu du sticker à partager" className="max-h-full max-w-full object-contain" />
            : <div className="text-[13px] text-white/70">{error ? "Impossible de créer l'image." : "Création de l'image…"}</div>}
        </div>
        <div className="flex w-full gap-2">
          {touch ? (
            <button onClick={toStory} disabled={!blob} className="h-11 flex-1 rounded-xl bg-violet text-[14px] font-bold text-cream transition-transform active:scale-[0.98] disabled:opacity-50">
              Ouvrir dans Instagram
            </button>
          ) : (
            <button onClick={copyOnly} disabled={!blob} className="h-11 flex-1 rounded-xl bg-violet text-[14px] font-bold text-cream transition-transform active:scale-[0.98] disabled:opacity-50">
              Copier l&apos;image
            </button>
          )}
          <button onClick={share} disabled={!blob} className="h-11 rounded-xl border border-white/25 bg-white/10 px-4 text-[13.5px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-50">
            {touch ? "Autre…" : "Enregistrer"}
          </button>
        </div>
        <p className="min-h-4 text-center text-[12px] text-white/80" aria-live="polite">{note}</p>
      </div>
    </div>
  );
}
