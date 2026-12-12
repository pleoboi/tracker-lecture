"use client";

import { useEffect, useState } from "react";
import { useAuth } from "../lib/auth-context";

/**
 * Écran de lancement : le nuage Swena sur fond violet pendant que l'app démarre et que la session est lue,
 * puis il s'efface en fondu. Le nuage se pose, ses étincelles apparaissent, puis il glisse pour laisser apparaître le nom.
 */
// Le temps de jouer toute l'animation (nuage, goutte, nom)
const MIN_MS = 1700;

export default function Splash() {
  const { loading } = useAuth();
  const [hide, setHide] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    if (loading) return;
    const wait = Math.max(0, MIN_MS - performance.now());
    const t1 = setTimeout(() => setHide(true), wait);
    const t2 = setTimeout(() => setGone(true), wait + 600);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [loading]);

  if (gone) return null;
  return (
    <div id="swena-splash" className={hide ? "hide" : ""} aria-hidden="true">
      <div className="swena-splash-lock">
        <svg viewBox="0 0 100 76" className="swena-splash-cloud" fill="white">
          <path d="M8,68 C2,68 0,64 0,60 C0,52 4,48 12,48 C10,38 16,32 26,32 C24,24 30,18 40,18 C50,18 56,24 58,32 C62,30 70,30 74,36 C82,32 92,38 90,48 C90,56 86,64 78,66 C78,68 76,68 70,68 Z" />
          <path className="s1" d="M22,17 L22.6,19.4 L25,20 L22.6,20.6 L22,23 L21.4,20.6 L19,20 L21.4,19.4 Z" />
          <path className="s2" d="M42,2 L42.8,5.2 L46,6 L42.8,6.8 L42,10 L41.2,6.8 L38,6 L41.2,5.2 Z" />
          <path className="s3" d="M68,15 L68.6,17.4 L71,18 L68.6,18.6 L68,21 L67.4,18.6 L65,18 L67.4,17.4 Z" />
        </svg>
        <span className="swena-splash-word">SWENA</span>
      </div>
    </div>
  );
}
