import type { CSSProperties, ReactNode } from "react";

/**
 * Bulle de citation en forme de nuage : les bosses viennent d'une image (public/quote),
 * le reste de la bulle est un aplat. Toutes les mesures sont en cqw (largeur de la bulle),
 * donc la forme garde ses proportions quelle que soit la largeur.
 * strip = hauteur de la bande à bosses, safe = où le texte peut commencer (en % de la largeur).
 */
const SHAPES = {
  a: { img: "/quote/nuage-a.webp", strip: 41.5, safe: 26 },
  b: { img: "/quote/nuage-b.webp", strip: 48.1, safe: 33 },
} as const;

export default function CloudBubble({ variant = "a", className = "", children }: { variant?: keyof typeof SHAPES; className?: string; children: ReactNode }) {
  const v = SHAPES[variant];
  const mask: CSSProperties = {
    height: `${v.strip}cqw`,
    WebkitMaskImage: `url(${v.img})`, maskImage: `url(${v.img})`,
    WebkitMaskSize: "100% 100%", maskSize: "100% 100%",
    WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat",
  };
  return (
    <div className={`relative [container-type:inline-size] ${className}`}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 bg-violet-soft" style={mask} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 rounded-b-[26px] bg-violet-soft" style={{ top: `${v.strip - 1}cqw` }} />
      <div className="relative" style={{ paddingTop: `${v.safe + 2}cqw` }}>{children}</div>
    </div>
  );
}
