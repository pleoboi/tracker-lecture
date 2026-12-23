"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const KEY = "swena-install-banner-until";
const SNOOZE_DAYS = 14;

/** Invite à installer Swena sur l'écran d'accueil (téléphone, hors appli déjà installée), avec un lien vers le guide pas à pas. */
export default function InstallBanner() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const mobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const installed = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    let until = 0;
    try { until = Number(localStorage.getItem(KEY) ?? 0); } catch { /* stockage bloqué */ }
    setShow(mobile && !installed && Date.now() > until);
  }, []);

  if (!show) return null;
  const later = () => {
    try { localStorage.setItem(KEY, String(Date.now() + SNOOZE_DAYS * 86400000)); } catch { /* stockage bloqué */ }
    setShow(false);
  };

  return (
    <section className="rounded-2xl border border-violet/30 bg-violet-soft p-4">
      <p className="font-serif text-[16px] font-bold text-violet-deep">Installe Swena sur ton téléphone</p>
      <p className="mt-1 text-[13px] leading-relaxed text-ink-2">Une icône sur ton écran d&apos;accueil, le plein écran et les notifications. Ça prend une minute.</p>
      <div className="mt-3 flex items-center gap-2">
        <Link href="/installer" className="rounded-xl bg-violet px-4 py-2 text-[13px] font-bold text-cream transition-transform active:scale-95">Voir comment faire</Link>
        <button type="button" onClick={later} className="rounded-xl px-3 py-2 text-[13px] font-semibold text-muted hover:text-ink">Plus tard</button>
      </div>
    </section>
  );
}
