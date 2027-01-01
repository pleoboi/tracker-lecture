"use client";

import { TIER_META, type BadgeDef, type BadgeTier } from "../lib/badges";
import { artFor, artUrl, artThumbUrl } from "../lib/badgeArt";

/**
 * Badge en marque-page d'art, coupe classique : une vraie œuvre du domaine public en bande sur du
 * papier crème, queue d'aronde et cordon. Le palier se lit à la matière du cordon (bronze, argent,
 * or, platine), au chiffre romain de l'étiquette et au liseré doré des paliers or et platine.
 * Verrouillé : l'œuvre est grise. `progress` (0 à 1) rend peu à peu ses couleurs à un badge qu'on approche.
 *
 * `size` garde le sens de l'ancien composant : la hauteur du badge vaut environ 1,42 fois `size`.
 */
const CORD: Record<BadgeTier, { cord: string; strand: string }> = {
  1: { cord: "#b4693f", strand: "#d9a077" },
  2: { cord: "#9aa5ba", strand: "#d3d9e6" },
  3: { cord: "#c99a2c", strand: "#ecd488" },
  4: { cord: "#7d69c4", strand: "#c4b8ee" },
};
const ROMAN: Record<BadgeTier, string> = { 1: "I", 2: "II", 3: "III", 4: "IV" };
const LOCKED_CORD = "#b9b6c2";

function Cord({ tier, locked }: { tier: BadgeTier; locked: boolean }) {
  const c = locked ? LOCKED_CORD : CORD[tier].cord;
  const s = locked ? "#d9d7df" : CORD[tier].strand;
  return (
    <svg viewBox="0 0 92 40" aria-hidden="true" className="pointer-events-none absolute left-0 top-0 h-auto w-full overflow-visible">
      <path d="M46 34 C30 24 33 3 46 3 C59 3 62 24 46 34" fill="none" stroke={c} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M55 8 C58 8 60 9 61 12" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" />
      <circle cx="61" cy="12.5" r="3.1" fill={c} />
      {[-3.6, -1.8, 0, 1.8, 3.6].map((d) => (
        <path key={d} d={`M${61 + d * 0.4} 14 L${61 + d} 31`} stroke={s} strokeWidth="1.4" strokeLinecap="round" />
      ))}
      <circle cx="46" cy="34" r="2.5" fill={locked ? "#a7a4b2" : "#d8b256"} stroke="rgba(0,0,0,.25)" strokeWidth=".6" />
    </svg>
  );
}

export default function BookmarkBadge({ def, unlocked, progress, size = 56 }: {
  def: BadgeDef;
  unlocked: boolean;
  unlockedAt?: string;
  /** Avancement vers ce badge (0 à 1), pour qu'il retrouve ses couleurs en s'approchant. */
  progress?: number;
  size?: number;
}) {
  const tier = def.tier as BadgeTier;
  const art = artFor(def);
  const w = Math.max(24, Math.round(size * 0.623));
  const gilded = unlocked && tier >= 3;
  const tease = !unlocked && progress != null && progress > 0 ? Math.min(1, progress) : 0;
  const grey = unlocked ? 0 : 1 - tease * 0.62;
  const showPlate = w >= 58;
  const label = def.name;

  return (
    <div
      role="img"
      aria-label={`${label}, ${TIER_META[tier].label}${unlocked ? "" : ", pas encore obtenu"}.${def.masked ? "" : " "}${def.masked ? "" : `Œuvre : ${art.title}, ${art.by}`}`}
      className="relative shrink-0"
      style={{ width: w, paddingTop: w * 0.27, filter: `drop-shadow(0 ${Math.max(2, w * 0.06)}px ${Math.max(3, w * 0.09)}px rgba(50,36,20,${unlocked ? 0.26 : 0.14}))` }}
    >
      <div
        className="relative"
        style={{
          background: unlocked ? "#faf6ec" : "#efede8",
          padding: `${w * 0.2}px ${w * 0.07}px ${w * 0.13}px`,
          borderRadius: `${w * 0.035}px ${w * 0.035}px 0 0`,
          clipPath: `polygon(0 0, 100% 0, 100% 100%, 50% calc(100% - ${w * 0.1}px), 0 100%)`,
        }}
      >
        {/* trou du marque-page */}
        <span aria-hidden className="absolute rounded-full bg-paper shadow-[inset_0_1px_1px_rgba(0,0,0,0.25)]" style={{ left: "50%", top: w * 0.075, width: w * 0.07, height: w * 0.07, marginLeft: -w * 0.035 }} />
        {gilded && (
          <span aria-hidden className="pointer-events-none absolute" style={{ inset: `${w * 0.025}px ${w * 0.025}px ${w * 0.1}px`, border: `1px solid ${tier === 4 ? "#d8b256" : "#c9a24a"}` }} />
        )}
        <div
          className="relative"
          style={{
            aspectRatio: "2 / 3.9",
            backgroundImage: def.masked ? "linear-gradient(160deg, #5A1DCA, #22085F)" : `url(${w <= 84 ? artThumbUrl(art) : artUrl(art)})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            borderRadius: 2,
            boxShadow: "inset 0 0 0 1px rgba(0,0,0,.12)",
            filter: def.masked ? undefined : unlocked ? undefined : `grayscale(${grey.toFixed(2)}) brightness(1.08) contrast(.86)`,
            opacity: unlocked ? 1 : 0.94,
          }}
        >
          {def.masked && (
            <span aria-hidden className="absolute inset-x-0 top-[26%] text-center font-serif font-black leading-none text-white/90" style={{ fontSize: w * 0.5 }}>?</span>
          )}
          {showPlate && !def.masked && (
            <div
              className="absolute text-center font-serif font-semibold uppercase leading-[1.1] text-[#2b2733]"
              style={{ left: "7%", right: "7%", bottom: "6%", background: "rgba(250,246,236,.95)", borderRadius: 2, padding: `${w * 0.04}px 2px ${w * 0.035}px`, fontSize: Math.max(7, w * 0.08), letterSpacing: "0.08em" }}
            >
              {label}
              <i className="mt-0.5 block font-medium not-italic" style={{ fontSize: "0.86em", letterSpacing: "0.14em", color: unlocked ? CORD[tier].cord : "#a7a4b2" }}>{unlocked ? ROMAN[tier] : "—"}</i>
            </div>
          )}
        </div>
      </div>
      <Cord tier={tier} locked={!unlocked} />
    </div>
  );
}
