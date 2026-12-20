"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "../lib/auth-context";
import { LogoCloud, LogoWord } from "./SwenaLogo";

/**
 * Écran de lancement : le nuage Swena sur fond violet pendant que l'app démarre et que la session est lue,
 * puis il s'efface en fondu. Le nuage se pose, ses étincelles apparaissent, puis la goutte apparaît et il glisse pour laisser apparaître le nom.
 */
// Le temps de jouer toute l'animation (nuage, goutte, nom)
// puis une courte pause sur le logo complet : 2 s au total, comptées depuis l affichage de l ecran
const MIN_MS = 2000;

export default function Splash() {
  const { loading } = useAuth();
  const admin = usePathname()?.startsWith("/admin") ?? false;
  const [hide, setHide] = useState(false);
  const [gone, setGone] = useState(false);
  const [start] = useState(() => performance.now());

  useEffect(() => {
    if (loading) return;
    const wait = Math.max(0, MIN_MS - (performance.now() - start));
    const t1 = setTimeout(() => setHide(true), wait);
    const t2 = setTimeout(() => setGone(true), wait + 600);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [loading, start]);

  // Swena Admin : pas d écran de lancement Swena
  if (gone || admin) return null;
  return (
    <div id="swena-splash" className={hide ? "hide" : ""} aria-hidden="true">
      <div className="swena-splash-lock">
        <LogoCloud className="swena-splash-cloud" />
        <span className="swena-splash-word"><LogoWord className="h-full w-auto" /></span>
      </div>
    </div>
  );
}
