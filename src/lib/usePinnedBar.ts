"use client";

import { useEffect, type RefObject } from "react";

/**
 * Garde les barres du bas collées au bord de l'écran. Sur iPhone, après le clavier ou au retour dans l'app,
 * un élément « fixed bottom-0 » peut rester placé par rapport à une page trop courte ou décalée : il flotte
 * alors au milieu de l'écran. On compare sa position réelle au vrai bas et on compense l'écart avec --bar-shift
 * (0 la plupart du temps). Clavier ouvert, la barre se retrouve derrière lui, jamais au-dessus.
 */
export function usePinnedBar(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv || !window.matchMedia("(pointer: coarse)").matches) return;
    const root = document.documentElement;
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    let shift = 0;
    let width = 0;
    let full = 0;
    let frame = 0;

    const place = () => {
      frame = 0;
      const el = ref.current;
      if (!el) return;
      // App installée : pas de barre d'adresse, la hauteur ne change qu'en tournant le téléphone. La plus
      // grande hauteur vue est donc la bonne ; une plus petite est une mesure périmée ou le clavier.
      if (window.innerWidth !== width) { width = window.innerWidth; full = 0; }
      full = standalone ? Math.max(full, window.innerHeight) : window.innerHeight;
      const rect = el.getBoundingClientRect();
      if (!rect.height) return; // barre masquée (ordinateur)
      const missing = standalone ? Math.max(0, full - (rect.bottom - shift)) : 0;
      const next = vv.scale > 1.02 ? 0 : Math.round(Math.max(0, vv.offsetTop) + missing);
      if (next === shift) return;
      shift = next;
      root.style.setProperty("--bar-shift", `${next}px`);
    };
    const request = () => { if (!frame) frame = requestAnimationFrame(place); };
    // iOS corrige parfois ses mesures avec retard, sans prévenir
    const timers = new Set<number>();
    const settle = () => {
      request();
      [150, 500, 1200].forEach((ms) => { const t = window.setTimeout(() => { timers.delete(t); request(); }, ms); timers.add(t); });
    };

    settle();
    vv.addEventListener("resize", settle);
    vv.addEventListener("scroll", request);
    window.addEventListener("resize", settle);
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("focusout", settle);
    window.addEventListener("pageshow", settle);
    document.addEventListener("visibilitychange", settle);
    return () => {
      cancelAnimationFrame(frame);
      timers.forEach((t) => window.clearTimeout(t));
      vv.removeEventListener("resize", settle);
      vv.removeEventListener("scroll", request);
      window.removeEventListener("resize", settle);
      window.removeEventListener("scroll", request);
      window.removeEventListener("focusout", settle);
      window.removeEventListener("pageshow", settle);
      document.removeEventListener("visibilitychange", settle);
      root.style.removeProperty("--bar-shift");
    };
  }, [ref]);
}
