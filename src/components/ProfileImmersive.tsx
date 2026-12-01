"use client";

import { AvatarImg } from "./ui";

/**
 * Carte de profil « immersive » : la bannière occupe le haut de la carte, la photo et le nom se
 * posent dessus, puis viennent la bio, les abonnés, les actions et les quatre chiffres en bandeau.
 * Tout tient dans une seule carte, sans grand vide. `manga` : habillage manga (bordures d'encre) et
 * bannière plus haute, avec un voile plus léger pour qu'on la voie davantage.
 */
export default function ProfileImmersive({
  name,
  avatarUrl,
  bannerUrl,
  memberSince,
  bio,
  isOwn,
  onEdit,
  counts,
  stats,
  manga = false,
  corner,
  children,
}: {
  name: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  memberSince: string;
  bio?: string | null;
  isOwn: boolean;
  onEdit?: () => void;
  /** Abonnés et abonnements (boutons cliquables). */
  counts: React.ReactNode;
  stats: { value: string; label: string }[];
  manga?: boolean;
  /** Bouton facultatif dans le coin de la bannière (ex. message). */
  corner?: React.ReactNode;
  /** Amis en commun et boutons d'action, sous la bio. */
  children?: React.ReactNode;
}) {
  const defaultBanner = manga
    ? "repeating-linear-gradient(135deg, #17141a 0 12px, #2a1a1e 12px 24px)"
    : "linear-gradient(135deg, color-mix(in srgb, var(--color-violet-deep) 88%, #000) 0%, color-mix(in srgb, var(--color-violet) 62%, #1a1230) 100%)";
  const scrim = manga
    ? "bg-gradient-to-t from-[rgba(10,8,14,0.78)] via-[rgba(10,8,14,0.12)] to-transparent"
    : "bg-gradient-to-t from-[rgba(14,10,22,0.82)] via-[rgba(14,10,22,0.28)] to-[rgba(14,10,22,0.02)]";
  const line = manga ? "border-ink" : "border-line";

  return (
    <article className={manga ? "manga-panel min-w-0 overflow-hidden p-0" : "overflow-hidden rounded-2xl border border-line bg-card"}>
      {/* Bannière + nom */}
      <div
        className={`relative flex items-end ${manga ? "h-[205px] border-b-2 border-ink sm:h-[260px]" : "h-[172px] sm:h-[212px]"}`}
        style={bannerUrl ? undefined : { background: defaultBanner }}
      >
        {bannerUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={bannerUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
        )}
        <div aria-hidden className={`absolute inset-0 ${scrim}`} />

        <div className="absolute right-3 top-3 z-[2] flex gap-2">
          {corner}
          {isOwn && onEdit && (
            <button
              type="button"
              onClick={onEdit}
              aria-label="Modifier mon profil"
              title="Modifier mon profil"
              className={`flex h-9 w-9 items-center justify-center rounded-full text-ink transition-[transform,background-color] duration-[140ms] ease-[cubic-bezier(0.32,0.72,0,1)] hover:scale-[1.08] active:scale-[0.93] ${
                manga ? "border-2 border-ink bg-card" : "bg-paper/90 shadow-sm backdrop-blur hover:bg-paper"
              }`}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
            </button>
          )}
        </div>

        <div className="relative z-[1] flex w-full items-end gap-3.5 px-4 py-4 sm:px-6 sm:py-5">
          <div className={`shrink-0 rounded-full shadow-lg ${manga ? "border-[3px] border-white bg-card" : "ring-[3px] ring-white/90"}`}>
            <AvatarImg url={avatarUrl} name={name} className="h-[68px] w-[68px] text-2xl sm:h-[88px] sm:w-[88px] sm:text-3xl" />
          </div>
          <div className="min-w-0 pb-1">
            <h1 className="break-words font-serif text-[23px] font-black leading-tight text-white [text-shadow:0_1px_8px_rgba(0,0,0,0.55)] sm:text-[30px]">{name}</h1>
            <p className="mt-0.5 text-[12px] font-medium text-white/85 [text-shadow:0_1px_6px_rgba(0,0,0,0.6)]">Membre depuis {memberSince}</p>
          </div>
        </div>
      </div>

      {/* Bio, abonnés, actions */}
      <div className="flex flex-col gap-3 px-4 py-4 sm:px-6">
        {bio && <p className="max-w-prose break-words text-[13px] leading-relaxed text-ink-2" style={{ whiteSpace: "pre-line" }}>{bio}</p>}
        {counts}
        {children}
      </div>

      {/* Les quatre chiffres */}
      <div className={`grid grid-cols-4 border-t ${manga ? "border-t-2" : ""} ${line}`}>
        {stats.map((s, i) => (
          <div key={s.label} className={`min-w-0 px-1.5 pb-3 pt-3.5 text-center ${i > 0 ? `border-l ${manga ? "border-l-2" : ""} ${line}` : ""}`}>
            <p className="nums font-serif text-[18px] font-extrabold leading-tight text-ink sm:text-[22px]">{s.value}</p>
            <p className="mt-0.5 text-[8.5px] font-semibold uppercase tracking-wide text-muted sm:text-[10px] sm:tracking-[0.08em]">{s.label}</p>
          </div>
        ))}
      </div>
    </article>
  );
}
