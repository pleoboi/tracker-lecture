"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { TourStep } from "../lib/guide-content";

type Box = { top: number; left: number; width: number; height: number };
const PAD = 6;

function findTarget(sel?: string): HTMLElement | null {
  if (!sel) return null;
  const els = Array.from(document.querySelectorAll<HTMLElement>(sel));
  return (
    els.find((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }) ?? null
  );
}

/**
 * Visite guidée sur le vrai site : l'écran s'assombrit, l'élément à toucher
 * reste lumineux et cliquable, une bulle explique. Rien n'est enregistré en
 * base pendant la visite. Les étapes viennent de guide-content.json.
 */
export default function GuidedTour({
  steps,
  open,
  onClose,
  onFx,
  label = "Visite",
  skipLabel = "Passer la visite",
  prefilter = true,
}: {
  steps: TourStep[];
  open: boolean;
  onClose: (done: boolean) => void;
  onFx: (fx: NonNullable<TourStep["fx"]>[number]) => void;
  /** Petit titre au-dessus de chaque bulle (ex. « Explorer »). */
  label?: string;
  skipLabel?: string;
  /** Retirer dès l'ouverture les étapes facultatives absentes (false si la page charge encore). */
  prefilter?: boolean;
}) {
  const [idx, setIdx] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [missing, setMissing] = useState(false);
  const [vw, setVw] = useState(0);
  const [vh, setVh] = useState(0);
  const startedAt = useRef(0);
  const scrolled = useRef(false);
  const skipped = useRef<string | null>(null);

  // Étapes facultatives dont la section n'est pas sur la page (pas de données) : retirées dès l'ouverture,
  // pour que le compteur reste juste
  const [list, setList] = useState<TourStep[]>([]);

  const step = list[idx];
  const last = idx >= list.length - 1;

  const next = useCallback(() => {
    if (last) onClose(true);
    else setIdx((i) => i + 1);
  }, [last, onClose]);

  // Départ à l'ouverture
  useEffect(() => {
    if (!open) { setList([]); return; }
    setIdx(0);
    skipped.current = null;
    setList(steps.filter((s) => !prefilter || !s.optional || !s.target || !!findTarget(s.target) || (s.fx?.length ?? 0) > 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Entrée dans une étape : actions du shell + réinitialisation
  useEffect(() => {
    if (!open || !step) return;
    startedAt.current = Date.now();
    scrolled.current = false;
    setBox(null);
    setMissing(false);
    step.fx?.forEach((f) => onFx(f));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, idx, step?.id]);

  // Suivi de l'élément visé (la page peut bouger, un menu peut s'ouvrir)
  useEffect(() => {
    if (!open || !step) return;
    const tick = () => {
      setVw(window.innerWidth);
      setVh(window.innerHeight);
      const el = findTarget(step.target);
      if (!el) {
        setBox(null);
        // Élément absent (section vide, pas de données) : une étape facultative est sautée
        if (step.optional && Date.now() - startedAt.current > 1200) {
          if (skipped.current !== step.id) { skipped.current = step.id; next(); }
          return;
        }
        if (step.target && Date.now() - startedAt.current > 2500) setMissing(true);
        return;
      }
      setMissing(false);
      let r = el.getBoundingClientRect();
      if (!scrolled.current && (r.top < 60 || r.bottom > window.innerHeight - 60)) {
        el.scrollIntoView({ block: "center", behavior: "smooth" });
        scrolled.current = true;
      }
      r = el.getBoundingClientRect();
      const b = { top: r.top, left: r.left, width: r.width, height: r.height };
      setBox((p) => (p && p.top === b.top && p.left === b.left && p.width === b.width && p.height === b.height ? p : b));
    };
    tick();
    const id = setInterval(tick, 120);
    return () => clearInterval(id);
  }, [open, step, next]);

  // Étape « click » : la personne touche vraiment l'élément surligné
  useEffect(() => {
    if (!open || !step || step.advance !== "click" || !step.target) return;
    const onClick = (e: MouseEvent) => {
      const el = findTarget(step.target);
      if (el && e.target instanceof Node && el.contains(e.target)) setTimeout(next, 250);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [open, step, next]);

  // Échap = quitter
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !step || typeof document === "undefined") return null;

  const spotlight = !!step.target && !!box && !missing;
  const cardW = Math.min(320, (vw || 360) - 24);
  const clickThrough = step.advance === "click" || step.interactive;

  let cardStyle: React.CSSProperties;
  if (spotlight && box) {
    const below = box.top + box.height + PAD + 210 < vh;
    const left = Math.max(12, Math.min(box.left + box.width / 2 - cardW / 2, vw - cardW - 12));
    cardStyle = below
      ? { top: box.top + box.height + PAD + 12, left, width: cardW }
      : { bottom: vh - box.top + PAD + 12, left, width: cardW };
  } else {
    // Carte centrée par un conteneur flex, sans transform : l'animation d'entrée (translateY) ne la décale plus
    cardStyle = { width: cardW };
  }

  // Zones bloquantes invisibles : l'assombrissement est dessiné par l'ombre du cadre (coins arrondis)
  const block = "pointer-events-auto fixed";
  const position = list.findIndex((s) => s.id === step.id) + 1;

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[300]" role="dialog" aria-label="Visite guidée">
      {spotlight && box ? (
        <>
          <div className={block} style={{ top: 0, left: 0, right: 0, height: Math.max(0, box.top - PAD) }} />
          <div className={block} style={{ top: box.top + box.height + PAD, left: 0, right: 0, bottom: 0 }} />
          <div className={block} style={{ top: box.top - PAD, left: 0, width: Math.max(0, box.left - PAD), height: box.height + PAD * 2 }} />
          <div className={block} style={{ top: box.top - PAD, left: box.left + box.width + PAD, right: 0, height: box.height + PAD * 2 }} />
          {!clickThrough && (
            <div className="pointer-events-auto fixed" style={{ top: box.top - PAD, left: box.left - PAD, width: box.width + PAD * 2, height: box.height + PAD * 2 }} />
          )}
          <div
            aria-hidden
            className="pointer-events-none fixed rounded-2xl border-2 border-violet"
            style={{
              top: box.top - PAD, left: box.left - PAD, width: box.width + PAD * 2, height: box.height + PAD * 2,
              boxShadow: "0 0 0 4px color-mix(in srgb, var(--color-violet) 30%, transparent), 0 0 0 9999px color-mix(in srgb, var(--color-ink) 60%, transparent)",
              transition: "top 200ms cubic-bezier(0.32,0.72,0,1), left 200ms cubic-bezier(0.32,0.72,0,1), width 200ms cubic-bezier(0.32,0.72,0,1), height 200ms cubic-bezier(0.32,0.72,0,1)",
            }}
          />
        </>
      ) : (
        <div className="pointer-events-auto fixed inset-0 bg-ink/60" />
      )}

      <div className={spotlight ? "contents" : "pointer-events-none fixed inset-0 flex items-center justify-center"}>
      <div
        key={step.id}
        className={`animate-fadeUp pointer-events-auto ${spotlight ? "fixed" : "relative"} rounded-3xl border border-line bg-paper p-5 shadow-2xl`}
        style={cardStyle}
      >
        <p className="text-[10.5px] font-bold uppercase tracking-[0.15em] text-violet">
          {label} · {position}/{list.length}
        </p>
        <h2 className="mt-1.5 font-serif text-[19px] font-bold leading-tight text-ink">{step.title}</h2>
        <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{step.body}</p>

        <div className="mt-4 flex items-center justify-between gap-3">
          <button
            onClick={() => onClose(false)}
            className="text-[12px] font-medium text-muted transition-colors hover:text-ink"
          >
            {skipLabel}
          </button>
          {step.advance === "next" || missing ? (
            <button
              onClick={next}
              className="rounded-2xl bg-violet px-5 py-2.5 text-[14px] font-bold text-cream transition-[opacity,transform] duration-[140ms] hover:opacity-90 active:scale-[0.97]"
            >
              {step.cta ?? (last ? "Terminer" : "Suivant")}
            </button>
          ) : (
            <button
              onClick={next}
              className="text-[12px] font-semibold text-violet-deep underline decoration-violet/40 underline-offset-2"
            >
              Passer cette étape
            </button>
          )}
        </div>
      </div>
      </div>
    </div>,
    document.body,
  );
}
