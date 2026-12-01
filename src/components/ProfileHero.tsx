"use client";

import { AvatarImg } from "./ui";

/**
 * En-tête de profil : bannière (photo ou motif par défaut), photo centrée qui
 * mord sur la bannière, crayon de modification sur son propre profil.
 * Même structure côté livres et côté manga, avec le style de chaque univers.
 */
export default function ProfileHero({
  universe,
  name,
  avatarUrl,
  bannerUrl,
  isOwn,
  onEdit,
  corner,
  children,
}: {
  universe: "books" | "manga";
  name: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  isOwn: boolean;
  onEdit?: () => void;
  /** Bouton facultatif dans le coin de la bannière (ex. message) */
  corner?: React.ReactNode;
  children: React.ReactNode;
}) {
  const manga = universe === "manga";
  const defaultBanner = manga
    ? "repeating-linear-gradient(135deg, color-mix(in srgb, var(--color-violet) 22%, var(--color-card)) 0 10px, var(--color-card) 10px 20px)"
    : "linear-gradient(135deg, color-mix(in srgb, var(--color-violet) 38%, var(--color-paper)) 0%, color-mix(in srgb, var(--color-violet) 14%, var(--color-paper)) 100%)";

  return (
    <div className={`relative min-w-0 overflow-hidden ${manga ? "manga-panel p-0" : "rounded-2xl bg-violet-soft"}`}>
      {/* Bannière */}
      <div
        className={`relative h-28 w-full sm:h-36 ${manga ? "border-b-2 border-ink" : ""}`}
        style={bannerUrl ? undefined : { background: defaultBanner }}
      >
        {bannerUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={bannerUrl} alt="" className="h-full w-full object-cover" />
        )}
        <div className="absolute right-3 top-3 flex gap-2">
          {corner}
          {isOwn && onEdit && (
            <button
              type="button"
              onClick={onEdit}
              aria-label="Modifier mon profil"
              title="Modifier mon profil"
              className={`flex h-9 w-9 items-center justify-center rounded-full text-ink backdrop-blur transition-[transform,background-color] duration-[140ms] ease-[cubic-bezier(0.32,0.72,0,1)] hover:scale-[1.08] active:scale-[0.93] ${
                manga ? "border-2 border-ink bg-card" : "bg-paper/85 shadow-sm hover:bg-paper"
              }`}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* Photo centrée + informations */}
      <div className="flex flex-col items-center px-5 pb-6 text-center">
        <div className={`relative z-10 -mt-12 rounded-full ${manga ? "border-2 border-ink bg-card" : "ring-4 ring-[var(--color-violet-soft)]"}`}>
          <AvatarImg url={avatarUrl} name={name} className="h-24 w-24 text-3xl" />
        </div>
        <div className="mt-3 flex w-full min-w-0 flex-col items-center">{children}</div>
      </div>
    </div>
  );
}
