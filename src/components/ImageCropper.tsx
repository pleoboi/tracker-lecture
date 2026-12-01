"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Recadrage d'une image avant envoi : on la déplace au doigt (ou à la souris)
 * et on zoome avec le curseur. Rond pour une photo de profil, rectangle large
 * pour une bannière. Renvoie un JPEG prêt à envoyer.
 */
export default function ImageCropper({
  file,
  aspect,
  shape,
  title,
  outputWidth,
  onCancel,
  onDone,
}: {
  file: File;
  /** largeur / hauteur de la zone gardée (1 pour une photo, 3 pour une bannière) */
  aspect: number;
  shape: "circle" | "rect";
  title: string;
  /** largeur de l'image produite, en pixels */
  outputWidth: number;
  onCancel: () => void;
  onDone: (blob: Blob) => void;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [frameW, setFrameW] = useState(320);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const frameH = Math.round(frameW / aspect);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    const fit = () => setFrameW(Math.min(aspect > 1 ? 480 : 300, window.innerWidth - 64));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [aspect]);

  // Échelle de base : l'image couvre exactement la zone gardée
  const base = natural ? Math.max(frameW / natural.w, frameH / natural.h) : 1;
  const scale = base * zoom;
  const dispW = natural ? natural.w * scale : 0;
  const dispH = natural ? natural.h * scale : 0;

  const clamp = useCallback(
    (x: number, y: number) => {
      const maxX = Math.max(0, (dispW - frameW) / 2);
      const maxY = Math.max(0, (dispH - frameH) / 2);
      return { x: Math.min(maxX, Math.max(-maxX, x)), y: Math.min(maxY, Math.max(-maxY, y)) };
    },
    [dispW, dispH, frameW, frameH],
  );

  // Le zoom ne doit jamais laisser apparaître de vide
  useEffect(() => { setOffset((o) => clamp(o.x, o.y)); }, [clamp]);

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    setOffset(clamp(drag.current.ox + e.clientX - drag.current.x, drag.current.oy + e.clientY - drag.current.y));
  };
  const onPointerUp = () => { drag.current = null; };

  const onWheel = (e: React.WheelEvent) => {
    setZoom((z) => Math.min(4, Math.max(1, z - e.deltaY * 0.0015)));
  };

  const confirm = () => {
    const img = imgRef.current;
    if (!img || !natural) return;
    const outW = outputWidth;
    const outH = Math.round(outputWidth / aspect);
    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    // Zone visible, exprimée en pixels de l'image d'origine
    const left = (dispW - frameW) / 2 - offset.x;
    const top = (dispH - frameH) / 2 - offset.y;
    ctx.drawImage(img, left / scale, top / scale, frameW / scale, frameH / scale, 0, 0, outW, outH);
    canvas.toBlob((blob) => { if (blob) onDone(blob); }, "image/jpeg", 0.9);
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[400] flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-ink/60 backdrop-blur-sm" onClick={onCancel} />
      <div className="animate-fadeUp relative z-10 w-full max-w-lg rounded-t-[28px] bg-paper p-6 shadow-2xl sm:rounded-3xl">
        <h2 className="font-serif text-xl font-bold text-ink">{title}</h2>
        <p className="mt-1 text-[12.5px] text-muted">Fais glisser l&apos;image pour la placer, et zoome avec le curseur.</p>

        <div className="mt-5 flex justify-center">
          {failed ? (
            <p className="rounded-2xl border border-line bg-card px-4 py-6 text-center text-[13px] text-muted" style={{ width: frameW }}>
              Ce format ne peut pas être recadré ici. Choisis une image JPG ou PNG.
            </p>
          ) : (
            <div
              className={`relative cursor-grab touch-none select-none overflow-hidden bg-card active:cursor-grabbing ${shape === "circle" ? "rounded-full" : "rounded-2xl"}`}
              style={{ width: frameW, height: frameH }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onWheel={onWheel}
            >
              {src && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  ref={imgRef}
                  src={src}
                  alt=""
                  draggable={false}
                  onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
                  onError={() => setFailed(true)}
                  className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
                  style={{
                    width: dispW || undefined,
                    height: dispH || undefined,
                    transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                    opacity: natural ? 1 : 0,
                  }}
                />
              )}
              <div aria-hidden className={`pointer-events-none absolute inset-0 ring-2 ring-inset ring-white/70 ${shape === "circle" ? "rounded-full" : "rounded-2xl"}`} />
            </div>
          )}
        </div>

        {!failed && (
          <div className="mt-5 flex items-center gap-3">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4 shrink-0 text-muted" aria-hidden="true"><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5M8.5 11h5" strokeLinecap="round" /></svg>
            <input
              type="range"
              min={1}
              max={4}
              step={0.01}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              aria-label="Zoom"
              className="h-1.5 flex-1 cursor-pointer accent-[var(--color-violet)]"
            />
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5 shrink-0 text-muted" aria-hidden="true"><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5M8.5 11h5M11 8.5v5" strokeLinecap="round" /></svg>
          </div>
        )}

        <div className="mt-6 flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-2xl border border-line bg-card py-3 text-[14px] font-medium text-ink-2 transition-colors hover:text-ink"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={failed || !natural}
            className="flex-1 rounded-2xl bg-violet py-3 text-[14px] font-bold text-cream transition-[opacity,transform] duration-[140ms] hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
          >
            Valider
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
