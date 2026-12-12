"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Tirer vers le bas depuis le haut de la page pour actualiser (comme Goodreads ou Letterboxd).
 * Rien ne se recharge tout seul quand on change d'onglet : c'est ce geste qui remet les données à jour.
 */
const THRESHOLD = 80;

export default function PullToRefresh({ onRefresh }: { onRefresh: () => void | Promise<void> }) {
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const start = useRef<number | null>(null);
  const pullRef = useRef(0);
  const busyRef = useRef(false);

  useEffect(() => {
    const blocked = (t: EventTarget | null) => {
      // Pas de geste dans une fenêtre ouverte ni dans une zone qui défile elle-même
      if (document.body.style.overflow === "hidden") return true;
      let el = t as HTMLElement | null;
      while (el && el !== document.body) {
        if (el.dataset?.noPull !== undefined) return true;
        const oy = getComputedStyle(el).overflowY;
        if ((oy === "auto" || oy === "scroll") && el.scrollHeight > el.clientHeight && el.scrollTop > 0) return true;
        if (getComputedStyle(el).position === "fixed" && el.getAttribute("role") === "dialog") return true;
        el = el.parentElement;
      }
      return false;
    };
    const onStart = (e: TouchEvent) => {
      if (busyRef.current || window.scrollY > 0 || e.touches.length !== 1 || blocked(e.target)) { start.current = null; return; }
      start.current = e.touches[0].clientY;
    };
    const onMove = (e: TouchEvent) => {
      if (start.current == null) return;
      const d = e.touches[0].clientY - start.current;
      if (d <= 0 || window.scrollY > 0) { if (pullRef.current) { pullRef.current = 0; setPull(0); } if (d <= 0) start.current = null; return; }
      pullRef.current = Math.min(d * 0.5, THRESHOLD * 1.5);
      setPull(pullRef.current);
    };
    const onEnd = async () => {
      const done = pullRef.current >= THRESHOLD && start.current != null;
      start.current = null;
      pullRef.current = 0;
      setPull(0);
      if (!done || busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      try { await onRefresh(); } finally {
        setTimeout(() => { busyRef.current = false; setBusy(false); }, 700);
      }
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [onRefresh]);

  const y = busy ? 56 : pull;
  if (y <= 0 && !busy) return null;
  const ready = pull >= THRESHOLD;
  return (
    <div className="pointer-events-none fixed inset-x-0 z-[60] flex justify-center md:hidden" style={{ top: "calc(env(safe-area-inset-top) + 8px)", transform: `translateY(${Math.min(y, 64) - 40}px)`, transition: pull ? "none" : "transform 0.25s ease" }}>
      <div className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-card shadow-lg">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={`text-violet ${busy ? "animate-spin" : ""}`} style={busy ? undefined : { transform: `rotate(${Math.min(pull / THRESHOLD, 1) * 270}deg)`, opacity: ready ? 1 : 0.5 + Math.min(pull / THRESHOLD, 1) * 0.5 }}>
          <path d="M21 12a9 9 0 1 1-3-6.7" />
          <path d="M21 4v5h-5" />
        </svg>
      </div>
    </div>
  );
}
