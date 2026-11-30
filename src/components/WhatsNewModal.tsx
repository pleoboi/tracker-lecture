"use client";

import { createPortal } from "react-dom";
import { useState } from "react";
import { WHATS_NEW_SLIDES as SLIDES } from "../lib/guide-content";
import GuideShot from "./GuideShot";

/**
 * Annonce des nouveautés récentes, montrée une fois aux comptes déjà en
 * place (onboarding déjà vu). Le contenu vient de guide-content.json, avec de
 * vraies captures de l'application (npm run guide:shots). La version est
 * calculée sur le texte des nouveautés (WHATS_NEW_VERSION) : modifier ou
 * ajouter une nouveauté suffit à la refaire apparaître. Purement local
 * (localStorage), pas de colonne DB dédiée.
 */
export default function WhatsNewModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [step, setStep] = useState(0);

  if (!open || typeof document === "undefined") return null;

  const slide = SLIDES[step];
  const isLast = step === SLIDES.length - 1;

  const handleClose = () => {
    setStep(0);
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-[95] flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-ink/50 backdrop-blur-sm" onClick={handleClose} />

      <div className="relative z-10 flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] bg-paper shadow-2xl sm:rounded-3xl">
        <div className="flex shrink-0 items-center justify-between px-6 pb-2 pt-4">
          <span className="text-[10.5px] font-bold uppercase tracking-[0.15em] text-violet">
            {slide.label} · {step + 1}/{SLIDES.length}
          </span>
          <button
            onClick={handleClose}
            className="text-[11.5px] font-medium text-muted transition-colors hover:text-ink"
          >
            Passer
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6">
          <GuideShot key={slide.id} shot={slide.shot} title={slide.title} />

          <h2 className="font-serif text-[22px] font-bold leading-tight text-ink">
            {slide.title}
          </h2>
          <p className="mt-2.5 text-[13.5px] leading-relaxed text-muted" style={{ whiteSpace: "pre-line" }}>
            {slide.body}
          </p>
        </div>

        <div className="shrink-0 px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-5">
          <div className="mb-4 flex items-center justify-center gap-1.5">
            {SLIDES.map((_, i) => (
              <button
                key={i}
                onClick={() => setStep(i)}
                className={`h-2 rounded-full transition-all duration-200 ${
                  i === step ? "w-6 bg-violet" : "w-2 bg-line hover:bg-muted/40"
                }`}
                aria-label={`Nouveauté ${i + 1}`}
              />
            ))}
          </div>

          <div className="flex gap-2">
            {step > 0 && (
              <button
                onClick={() => setStep((s) => s - 1)}
                className="rounded-2xl border border-line bg-card px-5 py-3.5 text-[14px] font-medium text-ink-2 transition-colors hover:text-ink"
              >
                Retour
              </button>
            )}
            <button
              onClick={isLast ? handleClose : () => setStep((s) => s + 1)}
              className="flex-1 rounded-2xl bg-violet py-3.5 text-[15px] font-bold text-cream transition-[opacity,transform] duration-[140ms] hover:opacity-90 active:scale-[0.98]"
            >
              {isLast ? "Compris !" : "Suivant →"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
