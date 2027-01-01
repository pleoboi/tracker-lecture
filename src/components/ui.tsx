"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { spineColor, initials } from "../lib/books";

/* ---------------- Couverture ---------------- */

/**
 * Version réduite d'une couverture quand elle est affichée en petit : Open Library propose des tailles
 * (-S, -M, -L), Google Books un niveau de zoom. Évite de télécharger une image de plusieurs centaines de Ko
 * pour une vignette de 48 px.
 */
export function coverForSize(url: string, cssWidth: number): string {
  if (cssWidth > 130) return url;
  if (/covers\.openlibrary\.org\//.test(url)) return url.replace(/-(?:L|M)\.jpg/, cssWidth <= 70 ? "-S.jpg" : "-M.jpg");
  if (/books\.google\./.test(url)) return url.replace(/([?&])zoom=\d/, "$1zoom=1");
  return url;
}

export function Cover({
  id,
  title,
  coverUrl,
  className = "w-12 h-16",
  rounded = "rounded-[3px]",
  priority = false,
}: {
  id: number;
  title: string;
  coverUrl?: string | null;
  className?: string;
  rounded?: string;
  /** Couverture principale de la page : chargée tout de suite, sans attendre le défilement. */
  priority?: boolean;
}) {
  const [bad, setBad] = useState<string | null>(null);
  if (coverUrl && bad !== coverUrl) {
        const w = className.match(/(?:^|\s)w-(\d+)(?:\s|$)/);
    const src = w ? coverForSize(coverUrl, parseInt(w[1], 10) * 4) : coverUrl;
    return (
      // La couleur de tranche reste visible pendant le chargement : plus de trou dans les listes.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={title}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={priority ? "high" : "auto"}
        onError={() => setBad(coverUrl)}
        className={`${className} ${rounded} object-cover shadow-sm`}
        style={{ backgroundColor: spineColor(id) }}
      />
    );
  }
  return (
    <div
      className={`${className} ${rounded} flex items-center justify-center shadow-sm`}
      style={{ backgroundColor: spineColor(id) }}
    >
      <span className="font-serif text-cream/95" style={{ fontSize: "1.1em" }}>
        {initials(title)}
      </span>
    </div>
  );
}

/* ---------------- Barre de progression ---------------- */

export function ProgressBar({
  value,
  color = "var(--color-violet)",
  className = "",
}: {
  value: number; // 0..1
  color?: string;
  className?: string;
}) {
  return (
    <div className={`h-2 w-full overflow-hidden rounded-full bg-[#e6decc] ${className}`}>
      <div
        className="h-full rounded-full transition-[width] duration-500"
        style={{ width: `${Math.min(Math.max(value, 0), 1) * 100}%`, backgroundColor: color }}
      />
    </div>
  );
}

/* ---------------- Pastille ---------------- */

const PILL_TONES: Record<string, string> = {
  violet: "bg-violet-soft text-violet-deep",
  sage: "bg-[color-mix(in_srgb,var(--color-sage)_16%,var(--color-paper))] text-sage",
  neutral: "bg-card text-ink-2 border border-line",
  success: "bg-success-soft text-success",
  danger: "bg-danger-soft text-danger",
  gold: "bg-amber-soft text-amber-label",
};

export function Pill({
  children,
  tone = "neutral",
  className = "",
}: {
  children: React.ReactNode;
  tone?: keyof typeof PILL_TONES | string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium ${PILL_TONES[tone] || PILL_TONES.neutral} ${className}`}
    >
      {children}
    </span>
  );
}

/* ---------------- Bouton ---------------- */

export function Button({
  children,
  variant = "primary",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost";
}) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-[13px] font-semibold transition-[colors,transform] duration-[180ms] [transition-timing-function:cubic-bezier(0.32,0.72,0,1)] active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed";
  const styles =
    variant === "primary"
      ? "bg-violet text-cream hover:bg-violet-deep"
      : "bg-card text-ink border border-line hover:bg-paper";
  return (
    <button className={`${base} ${styles} ${className}`} {...props}>
      {children}
    </button>
  );
}

/* ---------------- Étoiles ---------------- */

export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex items-center" style={{ gap: size * 0.18 }}>
      {[1, 2, 3, 4, 5].map((s) => (
        <span
          key={s}
          style={{ fontSize: size, color: s <= Math.round(value) ? "var(--color-gold)" : "#dad2c2" }}
        >
          ★
        </span>
      ))}
    </span>
  );
}

/**
 * Notation à l'étoile, demi-étoiles comprises : on pose le doigt ou la souris sur les étoiles et on glisse.
 * Un second appui sur la même note la retire.
 */
export function HalfStarPicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [hover, setHover] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const start = useRef(0);
  const calc = (x: number) => {
    if (!box.current) return 0;
    const r = box.current.getBoundingClientRect();
    const rel = Math.max(0, Math.min(r.width - 1, x - r.left));
    return Math.max(0.5, Math.min(5, Math.round((rel / r.width) * 5 * 2) / 2));
  };
  const shown = hover || value;
  return (
    <div className="flex items-center gap-3">
      <div
        ref={box}
        className="flex cursor-pointer select-none gap-1 py-1"
        style={{ touchAction: "none" }}
        onPointerDown={(e) => {
          dragging.current = true;
          start.current = value;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          const v = calc(e.clientX);
          setHover(v);
          onChange(v);
        }}
        onPointerMove={(e) => {
          const v = calc(e.clientX);
          setHover(v);
          if (dragging.current) onChange(v);
        }}
        onPointerUp={(e) => {
          if (!dragging.current) return;
          dragging.current = false;
          const v = calc(e.clientX);
          onChange(start.current === v ? 0 : v);
          setHover(0);
        }}
        onPointerLeave={() => { if (!dragging.current) setHover(0); }}
      >
        {[1, 2, 3, 4, 5].map((n) => {
          const full = shown >= n;
          const half = !full && shown >= n - 0.5;
          return (
            <span key={n} className="relative text-[34px] leading-none">
              <span style={{ color: "var(--color-line)" }}>★</span>
              {(full || half) && (
                <span className="absolute inset-0 overflow-hidden" style={{ color: "#c9a227", width: full ? "100%" : "50%" }}>★</span>
              )}
            </span>
          );
        })}
      </div>
      <span className="min-w-[44px] text-sm font-semibold tabular-nums text-muted">
        {shown > 0 ? `${shown.toFixed(1).replace(".", ",")}/5` : ""}
      </span>
    </div>
  );
}

/* ---------------- Modale / Feuille ---------------- */

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  centered = false,
  fullscreen = false,
  above = false,
  art,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Au milieu de l'écran aussi sur téléphone (sinon : panneau collé en bas). */
  centered?: boolean;
  children: React.ReactNode;
  /** Sur téléphone : plein écran (recherche avec clavier), au lieu d'un panneau qui monte du bas. */
  fullscreen?: boolean;
  /** Habillage du Wrapped : image de fond sur toute la fenêtre, texte blanc, titre seulement lu (le contenu porte le sien). */
  art?: string;
  /** Ouverte depuis la messagerie, elle-même au-dessus de la page. */
  above?: boolean;
  /** Zone d'action ancrée en bas, hors zone de défilement (reste toujours visible). */
  footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  // `open` ne passe à true que côté client, donc document est disponible ici.
  if (!open || typeof document === "undefined") return null;

  // Rendu via portal sur <body> : les pages utilisent .animate-fadeIn / .reveal,
  // dont le transform/filter persistant crée un bloc conteneur qui capturerait
  // un position:fixed enfant (modale coincée dans la zone de contenu).
  return createPortal((
    <div
      className={`fixed inset-0 ${above ? "z-[90]" : "z-[60]"} flex justify-center bg-ink/40 sm:items-center sm:px-4 [touch-action:none] ${centered ? "items-center px-4 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]" : "items-end px-0"}`}
      onClick={onClose}
    >
      <div
        // Hauteur bornée en dvh pour que le clavier virtuel / la barre Safari ne masquent rien.
        className={`animate-fadeIn flex w-full max-w-md flex-col overflow-hidden ${art ? "relative bg-[#3B1296] bg-no-repeat text-white" : "bg-paper"} shadow-2xl sm:max-h-[88dvh] sm:rounded-3xl sm:border sm:border-line ${
          fullscreen ? "h-[100dvh] pt-[env(safe-area-inset-top)] sm:h-auto sm:pt-0" : centered ? "max-h-[80dvh] rounded-3xl border border-line" : "max-h-[90dvh] rounded-t-3xl border border-line"
        }`}
        style={art ? { backgroundImage: `linear-gradient(180deg, rgba(59,18,150,0) 110px, #3B1296 205px), url(${art})`, backgroundSize: "100% 100%, 100% auto", backgroundPosition: "0 0, 0 -64px" } : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Corps défilant */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-6 [touch-action:pan-y]">
          <div className={art ? "absolute right-5 top-5" : "mb-5 flex items-center justify-between gap-3"}>
            <h2 className={art ? "sr-only" : "font-serif text-2xl font-black text-ink"}>{title}</h2>
            <button
              onClick={onClose}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${art ? "border-white/25 bg-white/15 text-white" : "border-line bg-card text-ink-2 hover:text-ink"}`}
              aria-label="Fermer"
            >
              ✕
            </button>
          </div>
          {children}
        </div>

        {/* Pied d'action ancré (sticky), toujours visible, respecte la safe-area iOS */}
        {footer && (
          <div className={`shrink-0 ${art ? "" : "border-t border-line bg-paper"} px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]`}>
            {footer}
          </div>
        )}
      </div>
    </div>
  ), document.body);
}

/* ---------------- Interrupteur ---------------- */

/**
 * Interrupteur on/off. Le rail est en inline-flex et ne peut pas se comprimer
 * (shrink-0) : le curseur restait sinon coincé hors du rail quand le libellé
 * voisin était long. Le décalage est calculé pour laisser 2px de marge des deux côtés.
 */
export function Toggle({ on, className = "" }: { on: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 ${
        on ? "bg-violet" : "bg-line"
      } ${className}`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-cream shadow transition-transform duration-200 ${
          on ? "translate-x-[22px]" : "translate-x-0.5"
        }`}
      />
    </span>
  );
}

/* ---------------- Libellé de champ ---------------- */

export function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <label className="mb-1.5 block text-[12.5px] font-bold text-ink">
      {children}
    </label>
  );
}

export const inputClass =
  "w-full min-w-0 rounded-xl border border-line bg-input px-3.5 py-3 text-sm text-ink outline-none placeholder:text-muted focus:border-violet";

/* ---------------- Avatar membre ---------------- */
export function AvatarImg({
  url,
  name,
  className = "h-10 w-10",
}: {
  url?: string | null;
  name: string;
  className?: string;
}) {
  const initial = name[0]?.toUpperCase() ?? "?";
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={name}
        className={`shrink-0 rounded-full object-cover ${className}`}
      />
    );
  }
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full bg-violet font-serif font-semibold text-cream ${className}`}
    >
      {initial}
    </span>
  );
}

