"use client";

import { useEffect, useState } from "react";
import { useAuth } from "../lib/auth-context";

/**
 * Écran de lancement : le nuage Swena sur fond violet pendant que l'app démarre et que la session est lue,
 * puis il s'efface en fondu. Le nuage se pose, ses étincelles apparaissent, puis la goutte apparaît et il glisse pour laisser apparaître le nom.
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
        <svg viewBox="96 106 546 272" className="swena-splash-cloud" fill="white">
          <path d="M450.0 373.0 L152.0 373.0 L142.0 371.4 L136.0 369.2 L129.0 365.1 L124.0 361.1 L119.0 355.8 L114.7 350.0 L109.6 341.0 L106.7 334.0 L102.5 319.0 L100.5 303.0 L100.2 293.0 L100.9 280.0 L103.8 262.0 L106.7 251.0 L110.7 240.0 L114.7 231.0 L120.0 221.2 L128.5 209.0 L135.5 201.0 L143.0 194.3 L151.0 188.8 L162.0 183.6 L170.0 181.7 L180.0 181.4 L188.0 182.7 L194.0 184.9 L202.5 190.0 L208.0 194.8 L214.1 202.0 L220.1 212.0 L224.6 223.0 L226.0 224.4 L228.0 224.5 L229.0 222.9 L233.7 205.0 L240.7 186.0 L249.8 168.0 L260.3 152.0 L266.0 144.9 L275.0 135.3 L288.0 124.6 L296.0 119.6 L302.0 116.6 L309.0 113.8 L317.0 111.6 L324.0 110.6 L335.0 110.7 L341.0 111.7 L348.0 113.6 L355.0 116.7 L362.0 120.8 L370.0 127.2 L374.6 132.0 L380.3 139.0 L386.0 148.2 L393.2 164.0 L398.2 181.0 L400.3 192.0 L401.6 204.0 L403.0 205.7 L404.0 206.1 L405.0 206.2 L406.0 205.5 L408.7 200.0 L415.8 188.0 L426.4 174.0 L438.0 162.6 L448.0 155.3 L455.0 151.5 L462.0 148.6 L468.0 146.8 L475.0 145.7 L487.0 145.9 L498.0 148.8 L509.0 154.7 L515.0 159.5 L519.4 164.0 L524.2 170.0 L528.2 176.0 L533.3 186.0 L536.4 194.0 L539.4 204.0 L541.4 214.0 L542.4 221.0 L543.5 237.0 L542.3 258.0 L539.3 276.0 L535.3 291.0 L531.3 303.0 L523.3 322.0 L518.0 332.0 L513.0 340.0 L504.1 351.0 L499.0 356.0 L491.0 362.2 L479.0 368.4 L473.0 370.4 L463.0 372.4 Z" />
          <path className="s1" d="M593.0 373.0 L586.0 372.3 L583.0 371.4 L577.0 368.1 L573.0 364.6 L569.9 361.0 L565.6 354.0 L562.6 346.0 L560.5 337.0 L559.6 325.0 L560.6 312.0 L563.7 299.0 L567.9 288.0 L572.9 279.0 L578.9 271.0 L585.1 265.0 L593.0 259.8 L598.0 257.8 L603.0 256.7 L610.0 256.8 L616.0 258.5 L623.0 262.7 L629.0 269.3 L633.4 277.0 L636.3 285.0 L638.3 296.0 L638.5 311.0 L637.5 319.0 L635.2 329.0 L631.2 340.0 L625.3 351.0 L620.0 358.0 L614.0 364.0 L608.0 368.4 L602.0 371.3 Z" />
        </svg>
        <span className="swena-splash-word">SWENA</span>
      </div>
    </div>
  );
}
