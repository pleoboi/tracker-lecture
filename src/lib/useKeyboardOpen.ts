"use client";

import { useEffect, useState } from "react";

const NO_KEYBOARD = new Set(["checkbox", "radio", "range", "file", "button", "submit", "reset", "color", "date", "time", "month", "week", "datetime-local"]);

/** Le champ actif ouvre-t-il le clavier du téléphone ? */
function editing(): boolean {
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  if (el.tagName === "INPUT") return !NO_KEYBOARD.has((el as HTMLInputElement).type);
  return el.tagName === "TEXTAREA" || el.isContentEditable;
}

/**
 * Vrai tant que le clavier est à l'écran (ou en train d'arriver ou de partir). Les barres fixées en bas se
 * cachent pendant ce temps : iOS les colle sinon au-dessus du clavier, au milieu de l'écran.
 */
export function useKeyboardOpen(pathname: string): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv || !window.matchMedia("(pointer: coarse)").matches) return;
    // Zone visible rétrécie de plus de 150 px sans zoom = clavier à l'écran
    const shrunk = () => vv.scale <= 1.02 && window.innerHeight - vv.height > 150;
    let typed = false; // un champ a été touché depuis l'ouverture de l'app ou le dernier clavier fermé
    let seen = false; // le clavier est apparu depuis que ce champ a été touché
    const timers = new Set<number>();
    const after = (ms: number, fn: () => void) => { const t = window.setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };

    const update = () => {
      const s = shrunk();
      // Clavier arrivé en retard, ou toujours là après un changement de page
      if (!typed && s && editing()) typed = true;
      if (typed && s) seen = true;
      // Clavier refermé : la barre revient, même si le champ garde le focus (Android)
      if (typed && !s && (seen || !editing())) {
        typed = false;
        seen = false;
        // iOS garde parfois la page décalée après le clavier : un défilement nul la recale
        if (vv.offsetTop > 1) window.scrollTo(window.scrollX, window.scrollY);
      }
      setOpen(typed);
    };
    const start = () => {
      typed = true;
      seen = shrunk();
      setOpen(true);
      // Champ actif sans clavier (focus automatique, clavier externe) : la barre ne reste pas cachée
      after(1000, () => { if (typed && !seen && !shrunk()) { typed = false; setOpen(false); } });
    };
    const onFocusIn = () => { if (editing()) start(); };
    const onFocusOut = () => after(150, update);
    // Champ resté actif : le toucher de nouveau ne redéclenche pas « focusin »
    const onTouch = (e: PointerEvent) => { if (!typed && editing() && e.target === document.activeElement) start(); };
    const reset = () => { typed = false; seen = false; setOpen(false); };
    // En quittant l'app on ferme le clavier : iOS le rouvrait au retour avec des mesures périmées
    const onVisibility = () => {
      if (document.visibilityState === "hidden" && editing()) (document.activeElement as HTMLElement).blur();
      reset();
    };

    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    window.addEventListener("focusin", onFocusIn);
    window.addEventListener("focusout", onFocusOut);
    window.addEventListener("pointerdown", onTouch);
    window.addEventListener("pageshow", reset);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      setOpen(false);
      timers.forEach((t) => window.clearTimeout(t));
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      window.removeEventListener("focusin", onFocusIn);
      window.removeEventListener("focusout", onFocusOut);
      window.removeEventListener("pointerdown", onTouch);
      window.removeEventListener("pageshow", reset);
      document.removeEventListener("visibilitychange", onVisibility);
    };
    // Changer de page remet la barre à sa place
  }, [pathname]);

  return open;
}
