"use client";

import { useState } from "react";
import { guideShotUrl } from "../lib/guide-content";

/**
 * Capture réelle de l'application dans un cadre de téléphone. Les images sont
 * refaites par `npm run guide:shots` : elles suivent donc toujours le vrai site.
 * Sans image (ou sans capture prévue), rien n'est affiché.
 */
export default function GuideShot({ shot, title }: { shot: string | null; title: string }) {
  const [failed, setFailed] = useState(false);

  // Pas de capture prévue (ou image introuvable) : le texte seul suffit
  if (!shot || failed) return null;

  return (
    <div className="relative mb-5 flex justify-center overflow-hidden rounded-2xl bg-violet-soft/60 pt-5">
      <div className="relative h-[320px] w-[240px] overflow-hidden rounded-t-[26px] border-[6px] border-b-0 border-ink/85 bg-paper shadow-[0_10px_30px_-12px_rgba(0,0,0,0.45)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={guideShotUrl(shot)}
          alt={`Aperçu : ${title}`}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover object-top"
          draggable={false}
        />
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-violet-soft/70 to-transparent" />
    </div>
  );
}
