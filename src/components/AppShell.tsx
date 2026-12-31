"use client";

import { LogoLockup } from "./SwenaLogo";
import { Activity, Fragment, useCallback, useLayoutEffect, useRef, useState, useEffect, type ComponentType } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "../lib/auth-context";
import ChatPopup, { ChatButton } from "./ChatPopup";
import { reviewHref } from "../lib/reviews";
import { supabase, clearDataCache } from "../lib/supabase";
import PullToRefresh from "./PullToRefresh";
import type { Book } from "../lib/types";
import GuidedTour from "./GuidedTour";
import WhatsNewModal from "./WhatsNewModal";
import { WHATS_NEW_VERSION, TOURS, guideForPath, stepsFor, guideSeenKey, type PageGuide } from "../lib/guide-content";
import ReferralPromptModal from "./ReferralPromptModal";
import AddBookModal from "./AddBookModal";
import LogReadingModal from "./LogReadingModal";
import QuoteComposer, { type QuoteBook } from "./QuoteComposer";
import { useKeyboardOpen } from "../lib/useKeyboardOpen";
import { usePinnedBar } from "../lib/usePinnedBar";
import WrappedStory from "./WrappedStory";
import AddMangaModal from "./manga/AddMangaModal";
import LogMangaModal from "./manga/LogMangaModal";
import { getMonthlyWrapped, type WrappedStats } from "../lib/wrapped";
import { WRAPPED_YEAR_PATH, wrappedYearOpen, wrappedYearSeason, wrappedYearSeenKey } from "../lib/wrappedYear";
import { fetchWrappedYear } from "../lib/wrappedYear.client";
import { isMangaPath, mangaProfileHref } from "../lib/manga";
import { userUniverses, universeRedirect } from "../lib/universes";

type NavItem = { name: string; href: string; icon: React.ReactNode; shortName?: string };


const allNavItems: NavItem[] = [
  {
    name: "Accueil",
    href: "/accueil",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-[22px] w-[22px]">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5 12 4l9 6.5M5 9.5V20h14V9.5" />
      </svg>
    ),
  },
  {
    name: "Bibliothèque",
    shortName: "Biblio",
    href: "/bibliotheque",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-[22px] w-[22px]">
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 4h5v16H5zM14 4l4 .8-2.6 14.4L11.4 18M5 8h5M5 16h5" />
      </svg>
    ),
  },
  {
    name: "Explorer",
    href: "/communaute",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-[22px] w-[22px]">
        <circle cx="12" cy="12" r="9" />
        <path strokeLinejoin="round" d="M15.6 8.4l-2 5.2-5.2 2 2-5.2z" />
      </svg>
    ),
  },
  {
    name: "Statistiques",
    shortName: "Stats",
    href: "/dashboard",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-[22px] w-[22px]">
        <polyline points="2 17 9.5 9.5 14 14 22 5" />
        <polyline points="16 5 22 5 22 11" />
      </svg>
    ),
  },
  {
    name: "Membres",
    href: "/membres",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-[22px] w-[22px]">
        <path strokeLinecap="round" strokeLinejoin="round" d="M17 20a5 5 0 0 0-10 0M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm6 2a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm0 6a4 4 0 0 0-3-3.87M1 20a4 4 0 0 1 3-3.87" />
      </svg>
    ),
  },
  {
    name: "Profil",
    href: "/compte",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-[22px] w-[22px]">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 8a7 7 0 0 1 14 0" />
      </svg>
    ),
  },
];

const desktopNavItems = allNavItems.slice(0, 6);
// Ordre gauche → droite : Accueil, Explorer, (+), Statistiques, Profil
const mobileNavLeft  = [allNavItems[0], allNavItems[2]];  // Accueil, Explorer
const mobileNavRight = [allNavItems[3], allNavItems[5]];  // Statistiques, Compte (Profil)

// ── Mode Manga : mêmes emplacements, mais bibliothèque et stats séparées ──
const mangaHomeItem: NavItem = {
  name: "Mangathèque",
  shortName: "Manga",
  href: "/manga",
  icon: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-[22px] w-[22px]">
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 5.5C6.5 4.5 9.5 4.5 12 6c2.5-1.5 5.5-1.5 8-.5V19c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v13.5M15 9.5l2.5-.6M15 12.5l2.5-.6" />
    </svg>
  ),
};
const mangaStatsItem: NavItem = { ...allNavItems[3], name: "Statistiques", shortName: "Stats", href: "/manga/stats" };
const mangaCommunityItem: NavItem = { ...allNavItems[2], href: "/manga/communaute" };

const mangaMembersItem: NavItem = { ...allNavItems[4], href: "/manga/membres" };

const mangaDesktopNavItems = [mangaHomeItem, mangaCommunityItem, mangaStatsItem, mangaMembersItem, allNavItems[5]];
const mangaMobileNavLeft  = [mangaHomeItem, mangaCommunityItem];
const mangaMobileNavRight = [mangaStatsItem, allNavItems[5]];

// Pages publiques : elles ont leur propre en-tête et pied de page (SiteChrome)
const NO_SHELL_PATHS = ["/login", "/register", "/mot-de-passe-oublie", "/nouveau-mot-de-passe", "/", "/email-sent", "/bienvenue", "/faq", "/installer", "/rejoindre", "/conditions", "/confidentialite", "/mentions-legales"];

function isActive(pathname: string, href: string, userId?: string) {
  if (href === "/accueil") return pathname === "/accueil";
  if (href === "/manga") {
    return isMangaPath(pathname)
      && !pathname.startsWith("/manga/stats")
      && !pathname.startsWith("/manga/communaute")
      && !pathname.startsWith("/manga/membre")
      && !pathname.startsWith("/manga/compte");
  }
  // Paramètres manga : l'onglet « Profil » reste allumé
  if (href.startsWith("/manga/membre/") && pathname.startsWith("/manga/compte")) return true;
  // Son propre profil allume « Profil », pas « Membres »
  if (href === "/membres") return pathname.startsWith("/membres") || (pathname.startsWith("/membre/") && !(userId && pathname.startsWith(`/membre/${userId}`)));
  return pathname.startsWith(href);
}

function relativeTime(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "à l'instant";
  if (mins < 60) return `il y a ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `il y a ${hours}h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "hier";
  if (days < 7) return `il y a ${days} j.`;
  if (days < 30) return `il y a ${Math.floor(days / 7)} sem.`;
  return `il y a ${Math.floor(days / 30)} mois`;
}

function SwenaWordmark() {
  return <LogoLockup className="h-[27px] w-auto" />;
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-[18px] w-[18px]">
      <path strokeLinecap="round" strokeLinejoin="round" d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

// ── Avatar circulaire (photo ou initiale) ──────────────────────────────────
function AvatarRound({
  avatarUrl,
  initial,
  size = "md",
  active = false,
}: {
  avatarUrl: string | null;
  initial: string;
  size?: "sm" | "md" | "lg";
  active?: boolean;
}) {
  const sizeClass =
    size === "sm" ? "h-8 w-8 text-xs" :
    size === "lg" ? "h-14 w-14 text-xl" :
    "h-9 w-9 text-sm";
  const ring = active ? "ring-2 ring-violet ring-offset-1" : "";
  if (avatarUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={avatarUrl}
        alt="Avatar"
        className={`shrink-0 rounded-full object-cover ${sizeClass} ${ring}`}
      />
    );
  }
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full bg-violet font-serif font-semibold text-cream ${sizeClass} ${ring}`}
    >
      {initial}
    </span>
  );
}

// ── Paramètres (remplace l'avatar en haut à droite : le profil reste
//    accessible depuis la nav). Mode sombre et déconnexion restent
//    uniquement sur /compte — pas de doublon ici, juste le lien. ──────────
function AccountSettingsButton({ manga }: { manga: boolean }) {
  return (
    <Link
      href={manga ? "/manga/compte" : "/compte"}
      aria-label="Paramètres"
      className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-card text-muted transition-colors hover:border-violet hover:text-violet-deep"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9c.13.31.35.58.62.78" />
      </svg>
    </Link>
  );
}

// ── Bascule Livres / Manga ─────────────────────────────────────────────────
function ModeSwitch({ manga, compact = false }: { manga: boolean; compact?: boolean }) {
  const { user } = useAuth();
  // Un seul univers activé sur le compte : rien à basculer
  if (userUniverses(user).length < 2) return null;
  const options = [
    { key: "books", label: "Livres", href: "/accueil", active: !manga },
    { key: "manga", label: "Manga", href: "/manga", active: manga },
  ];
  return (
    <div
      role="tablist"
      aria-label="Basculer entre livres et manga"
      data-tour="mode"
      className={`flex items-center rounded-full border border-line bg-card p-0.5 ${manga ? "border-2 border-ink" : ""}`}
    >
      {options.map((o) => (
        <Link
          key={o.key}
          href={o.href}
          role="tab"
          aria-selected={o.active}
          className={`rounded-full font-semibold transition-colors ${compact ? "px-2.5 py-1 text-[11px]" : "px-3 py-1.5 text-[12px]"} ${
            o.active ? (manga ? "bg-ink text-paper" : "bg-violet text-cream") : "text-muted hover:text-ink"
          }`}
        >
          {o.label}
        </Link>
      ))}
    </div>
  );
}

// ── Header mobile ──────────────────────────────────────────────────────────
function MobileTopBar({
  onGuide,
  newFollowersCount,
  onNotifClick,
  manga,
}: {
  onGuide: () => void;
  newFollowersCount: number;
  onNotifClick: () => void;
  manga: boolean;
}) {
  return (
    <header
      className="sticky top-0 z-50 flex items-center justify-between gap-3 max-[380px]:gap-2 border-b border-line bg-paper px-5 max-[380px]:px-4 pb-2.5 md:hidden"
      style={{
        // Fond opaque, sans flou ni transformation : sticky + backdrop-filter + transform est un bug
        // WebKit connu (PWA iOS) qui rend la barre floue, laisse un fragment de l'ancienne page
        // visible dessous, ou la met sous une couche qui bloque les boutons.
        paddingTop: "max(var(--sat), 0.625rem)",
      }}
    >
      <Link href={manga ? "/manga" : "/accueil"} className="shrink-0 [&_svg]:h-[17px] min-[380px]:[&_svg]:h-[19px] min-[430px]:[&_svg]:h-[24px]">
        <SwenaWordmark />
      </Link>
      <div className="flex items-center gap-2">
        <ModeSwitch manga={manga} compact />
        <button
          onClick={onGuide}
          data-tour="guide"
          aria-label="Guide d'utilisation"
          className="hidden h-8 w-8 items-center justify-center rounded-full border border-line bg-card text-xs font-bold text-muted min-[460px]:flex"
        >
          ?
        </button>
        <div className="relative">
          <button
            onClick={onNotifClick}
            aria-label="Notifications"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-card text-muted"
          >
            <BellIcon />
          </button>
          {newFollowersCount > 0 && (
            <span className="pointer-events-none absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-violet text-[9px] font-bold text-cream">
              {newFollowersCount > 9 ? "9+" : newFollowersCount}
            </span>
          )}
        </div>
        <AccountSettingsButton manga={manga} />
      </div>
    </header>
  );
}

// ── Header desktop ─────────────────────────────────────────────────────────
function TopBar({
  pathname,
  userId,
  onGuide,
  newFollowersCount,
  onNotifClick,
  manga,
}: {
  pathname: string;
  userId: string | undefined;
  onGuide: () => void;
  newFollowersCount: number;
  onNotifClick: () => void;
  manga: boolean;
}) {
  return (
    <header
      className="sticky top-0 z-50 hidden border-b border-line bg-paper md:block"
      style={{ paddingTop: "var(--sat)" }}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-10">
        <div className="flex items-center gap-4">
          <Link href={manga ? "/manga" : "/accueil"}>
            <SwenaWordmark />
          </Link>
          <ModeSwitch manga={manga} />
        </div>

        <nav data-tour="top-nav" className="flex items-center gap-0.5">
          {(manga ? mangaDesktopNavItems : desktopNavItems).map((item) => {
            // "Profil" doit pointer vers la page profil publique (/membre/[id]),
            // pas vers les réglages du compte (/compte) — même résolution que la nav mobile.
            // En mode manga : le profil manga (/manga/membre/[id]), pas celui des livres.
            const resolved = item.href === "/compte" && userId
              ? { ...item, href: manga ? mangaProfileHref(userId) : `/membre/${userId}` }
              : item;
            const active = isActive(pathname, resolved.href, userId);
            return (
              <Link
                key={resolved.href}
                href={resolved.href}
                data-tour={`nav:${resolved.href}`}
                className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-medium"
                style={{
                  background: active ? "color-mix(in srgb, var(--color-violet) 12%, transparent)" : "transparent",
                  color: active ? "var(--color-violet-deep)" : "var(--color-ink-2)",
                  fontWeight: active ? 600 : 500,
                  boxShadow: active ? "0 0 0 1px color-mix(in srgb, var(--color-violet) 20%, transparent)" : "none",
                  transition: "background 0.2s cubic-bezier(0.32,0.72,0,1), color 0.2s cubic-bezier(0.32,0.72,0,1), box-shadow 0.2s cubic-bezier(0.32,0.72,0,1)",
                }}
              >
                <span style={{ color: active ? "var(--color-violet-deep)" : "var(--color-muted)" }} className="[&>svg]:h-[17px] [&>svg]:w-[17px]">
                  {item.icon}
                </span>
                {item.name}
              </Link>
            );
          })}
        </nav>

        {/* Séparateur : les boutons ronds ne collent plus à « Profil » */}
        <div className="flex shrink-0 items-center gap-2 border-l border-line pl-4">
          <button
            onClick={onGuide}
          data-tour="guide"
            title="Guide d'utilisation"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-card text-sm font-bold text-muted transition-colors hover:border-violet hover:text-violet-deep"
          >
            ?
          </button>
          <ChatButton />
          <div className="relative">
            <button
              onClick={onNotifClick}
              title="Notifications"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-card text-muted transition-colors hover:border-violet hover:text-violet-deep"
            >
              <BellIcon />
            </button>
            {newFollowersCount > 0 && (
              <span className="pointer-events-none absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-violet text-[9px] font-bold text-cream">
                {newFollowersCount > 9 ? "9+" : newFollowersCount}
              </span>
            )}
          </div>
          <AccountSettingsButton manga={manga} />
        </div>
      </div>
    </header>
  );
}

// ── Nav basse mobile ───────────────────────────────────────────────────────
function NavLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = isActive(pathname, item.href);
  return (
    <Link
      href={item.href}
      aria-label={item.shortName ?? item.name}
      data-tour={`nav:${item.href}`}
      className="flex flex-1 flex-col items-center py-1"
      style={{ transition: "opacity 0.18s cubic-bezier(0.32,0.72,0,1)" }}
    >
      <span
        className={`flex h-9 w-9 items-center justify-center rounded-2xl [&>svg]:h-[20px] [&>svg]:w-[20px]`}
        style={{
          background: active
            ? "color-mix(in srgb, var(--color-violet) 14%, transparent)"
            : "transparent",
          color: active ? "var(--color-violet-deep)" : "var(--color-muted)",
          transition: "background 0.22s cubic-bezier(0.32,0.72,0,1), color 0.22s cubic-bezier(0.32,0.72,0,1)",
          boxShadow: active
            ? "0 0 0 1px color-mix(in srgb, var(--color-violet) 22%, transparent)"
            : "none",
        }}
      >
        {item.icon}
      </span>
    </Link>
  );
}

function BottomNav({ pathname, onPlus, userId, manga }: { pathname: string; onPlus: () => void; userId?: string; manga: boolean }) {
  const navLeft = manga ? mangaMobileNavLeft : mobileNavLeft;
  const navRight = manga ? mangaMobileNavRight : mobileNavRight;
  const keyboardOpen = useKeyboardOpen(pathname);
  const bar = useRef<HTMLDivElement>(null);
  usePinnedBar(bar);
  return (
    <div
      ref={bar}
      className={`fixed inset-x-0 bottom-0 z-50 md:hidden ${keyboardOpen ? "invisible" : ""}`}
      style={{ paddingBottom: "max(env(safe-area-inset-bottom), 8px)", transform: "translateY(var(--bar-shift, 0px))" }}
    >
      {/* Fond avec dégradé de masque vers le bas */}
      <div
        className="absolute inset-x-0 bottom-0 top-[-20px] pointer-events-none"
        style={{
          background: "linear-gradient(to top, color-mix(in srgb, var(--color-paper) 92%, transparent) 60%, transparent)",
        }}
      />
      <nav
        data-tour="bottom-nav"
        className="relative mx-auto flex max-w-[340px] items-end rounded-[24px] border border-line px-2 pt-1.5 pb-2"
        style={{
          // Fond plein, sans backdrop-filter : un élément fixe avec backdrop-filter se décroche et "saute"
          // au milieu de l'écran quand la barre d'adresse de Safari iOS apparaît ou disparaît au scroll.
          background: "var(--color-card)",
          boxShadow: "0 8px 32px color-mix(in srgb, var(--color-ink) 10%, transparent), 0 1px 0 color-mix(in srgb, var(--color-violet) 8%, transparent) inset",
        }}
      >
        {navLeft.map((item) => (
          <NavLink key={item.href} item={item} pathname={pathname} />
        ))}

        {/* Bouton + central */}
        <div className="flex flex-1 flex-col items-center pb-0.5">
          <button
            onClick={onPlus}
            aria-label="Actions rapides"
            data-tour="plus"
            className="-mt-6 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-violet"
            style={{
              boxShadow: "0 6px 20px color-mix(in srgb, var(--color-violet) 55%, transparent), 0 2px 6px color-mix(in srgb, var(--color-violet) 30%, transparent)",
              transition: "transform 0.14s cubic-bezier(0.32,0.72,0,1), box-shadow 0.14s cubic-bezier(0.32,0.72,0,1)",
            }}
            onMouseEnter={e => (e.currentTarget.style.transform = "scale(1.07)")}
            onMouseLeave={e => (e.currentTarget.style.transform = "scale(1)")}
            onMouseDown={e => (e.currentTarget.style.transform = "scale(0.93)")}
            onMouseUp={e => (e.currentTarget.style.transform = "scale(1)")}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.4" className="h-6 w-6">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
            </svg>
          </button>
        </div>

        {navRight.map((item) => {
          // "Profil" doit pointer vers la page profil publique (/membre/[id]),
          // pas vers les réglages du compte (/compte). En mode manga : le profil manga.
          const resolved = item.href === "/compte" && userId
            ? { ...item, href: manga ? mangaProfileHref(userId) : `/membre/${userId}` }
            : item;
          return <NavLink key={item.href} item={resolved} pathname={pathname} />;
        })}
      </nav>
    </div>
  );
}

// ── AppShell ───────────────────────────────────────────────────────────────
/**
 * Écrans principaux gardés en vie : une fois ouverts, ils restent montés (cachés) quand on change d'onglet.
 * En revenant dessus, rien ne se recharge : même contenu, même position de défilement.
 */
const TAB_SCREENS: Record<string, ComponentType> = {
  "/accueil": dynamic(() => import("../app/accueil/page"), { ssr: false }),
  "/bibliotheque": dynamic(() => import("../app/bibliotheque/page"), { ssr: false }),
  "/communaute": dynamic(() => import("../app/communaute/page"), { ssr: false }),
  "/dashboard": dynamic(() => import("../app/dashboard/page"), { ssr: false }),
  "/manga": dynamic(() => import("../app/manga/page"), { ssr: false }),
  "/manga/communaute": dynamic(() => import("../app/manga/communaute/page"), { ssr: false }),
  "/manga/stats": dynamic(() => import("../app/manga/stats/page"), { ssr: false }),
};

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  // « Tirer pour actualiser » : on vide le cache des lectures et on remonte la page, qui recharge ses données
  const [refreshKey, setRefreshKey] = useState(0);
  const openedTabs = useRef(new Set<string>());
  if (TAB_SCREENS[pathname]) openedTabs.current.add(pathname);
  // Chaque écran garde sa position de défilement
  const scrolls = useRef(new Map<string, number>());
  const lastPath = useRef(pathname);
  useEffect(() => {
    const onScroll = () => { if (TAB_SCREENS[lastPath.current] && window.location.pathname === lastPath.current) scrolls.current.set(lastPath.current, window.scrollY); };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useLayoutEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (!TAB_SCREENS[pathname]) return;
    const y = scrolls.current.get(pathname) ?? 0;
    const t = setTimeout(() => window.scrollTo(0, y), 0);
    return () => clearTimeout(t);
  }, [pathname]);
  const refreshAll = useCallback(() => { clearDataCache(); setRefreshKey((k) => k + 1); window.dispatchEvent(new Event("swena-refresh")); }, []);
  const { user } = useAuth();

  // Univers non activé sur le compte (lien partagé, notification...) : on renvoie
  // vers l'univers disponible, ou vers la version adaptée de la page.
  useEffect(() => {
    if (!user) return;
    const target = universeRedirect(pathname, userUniverses(user));
    if (target && target !== pathname) router.replace(target);
  }, [user, pathname, router]);
  const [showGuide, setShowGuide] = useState(false);
  const [showWhatsNew, setShowWhatsNew] = useState(false);
  const [showReferralPrompt, setShowReferralPrompt] = useState(false);
  const [showActionMenu, setShowActionMenu] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [showAddManga, setShowAddManga] = useState(false);
  const [showLogManga, setShowLogManga] = useState(false);
  // Mini-guide de l'onglet ouvert (lancé la première fois), et feu vert une fois la visite de départ vue
  const [pageGuide, setPageGuide] = useState<PageGuide | null>(null);
  const [guidesReady, setGuidesReady] = useState(false);
  const [readingBooks, setReadingBooks] = useState<Book[]>([]);
  const [showQuote, setShowQuote] = useState(false);
  const [quoteBooks, setQuoteBooks] = useState<QuoteBook[]>([]);
  const [shellToast, setShellToast] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [showNotif, setShowNotif] = useState(false);
  const [newFollowersCount, setNewFollowersCount] = useState(0);
  const [notifFollowers, setNotifFollowers] = useState<{
    id: string;
    display_name: string;
    avatar_url: string | null;
    created_at: string;
    isNew: boolean;
  }[]>([]);
  const [likeNotifs, setLikeNotifs] = useState<{
    id: string;
    from_user_id: string;
    from_name: string;
    book_id: number;
    book_title: string;
    manga?: boolean;
    kind?: "activity" | "review" | "comment" | "quote" | "review_comment";
    created_at: string;
    isNew: boolean;
  }[]>([]);
  const [challengeInvites, setChallengeInvites] = useState<{
    id: string;
    from_name: string;
    challenge_id: string;
    challenge_title: string;
    created_at: string;
    isNew: boolean;
  }[]>([]);
  const [dmNotifs, setDmNotifs] = useState<{
    id: string;
    from_user_id: string;
    from_name: string;
    message: string;
    created_at: string;
    isNew: boolean;
  }[]>([]);
  // Clubs : invitations et nouvelles du livre du moment (lien direct vers le club)
  const [clubNotifs, setClubNotifs] = useState<{
    id: string;
    club_id: string;
    club_name: string;
    from_name: string;
    kind: "invite" | "update";
    book_title: string | null;
    created_at: string;
    isNew: boolean;
  }[]>([]);
  // Nouveaux chapitres sortis pour les mangas en cours de lecture
  const [mangaNotifs, setMangaNotifs] = useState<{
    id: string;
    manga_id: number;
    title: string;
    chapter: number;
    chapter_title: string | null;
    created_at: string;
    isNew: boolean;
  }[]>([]);
  const [wrapped, setWrapped] = useState<WrappedStats | null>(null);
  const [weeklyRecap, setWeeklyRecap] = useState<{
    weekLabel: string;
    totalPages: number;      // tout le club
    totalSessions: number;   // tout le club
    booksCompleted: number;  // tout le club
    activeReaders: number;   // nombre de membres actifs
    myPages: number;         // ma contribution — pages
    mySessions: number;      // ma contribution — activités
    myBookTitles: string[];  // mes livres terminés cette semaine
    podium: { name: string; pages: number; isMe: boolean }[];
  } | null>(null);

  const displayName =
    user?.user_metadata?.display_name || user?.email?.split("@")[0] || "?";

  const fetchAvatar = async (uid: string) => {
    const { data } = await supabase
      .from("user_profiles")
      .select("avatar_url, has_seen_onboarding, created_at")
      .eq("id", uid)
      .single();
    setAvatarUrl((data as { avatar_url?: string | null } | null)?.avatar_url ?? null);

    // Nouveau compte : on ouvre d'abord la personnalisation du profil, puis le
    // tutoriel s'enchaîne (ProfileSetupModal.onClose déclenche setShowGuide).
    // Compte déjà en place : on montre plutôt le rappel des nouveautés
    // récentes, une fois par version (WHATS_NEW_VERSION).
    const hasSeen = (data as { has_seen_onboarding?: boolean | null } | null)?.has_seen_onboarding;
    let showingWhatsNew = false;
    if (hasSeen === false) {
      setShowGuide(true);
    } else if (data === null && typeof window !== "undefined") {
      const lsKey = `onboarding_done_${uid}`;
      if (!localStorage.getItem(lsKey)) setShowGuide(true);
      else setGuidesReady(true);
    } else if (hasSeen === true && typeof window !== "undefined") {
      setGuidesReady(true);
      const wnKey = `whats_new_seen_${uid}_${WHATS_NEW_VERSION}`;
      if (!localStorage.getItem(wnKey)) {
        setShowWhatsNew(true);
        showingWhatsNew = true;
      }
    }

    // Rappel de parrainage : une fois, à partir du 7e jour du compte.
    // On évite de l'empiler par-dessus le rappel des nouveautés.
    const createdAt = (data as { created_at?: string | null } | null)?.created_at;
    if (createdAt && typeof window !== "undefined" && !showingWhatsNew) {
      const ageDays = (Date.now() - new Date(createdAt).getTime()) / 86_400_000;
      const seenKey = `referral_prompt_seen_${uid}`;
      if (ageDays >= 7 && !localStorage.getItem(seenKey)) {
        setShowReferralPrompt(true);
      }
    }
  };

  const fetchNotifications = async (uid: string) => {
    const { data: followRows } = await supabase
      .from("user_follows")
      .select("follower_id, created_at")
      .eq("following_id", uid)
      .order("created_at", { ascending: false })
      .limit(20);

    const lastSeen = typeof window !== "undefined"
      ? (localStorage.getItem(`notif_last_seen_${uid}`) ?? "1970-01-01")
      : "1970-01-01";

    // Likes + invitations challenges + messages directs (parallèle). Les
    // recommandations d'amis sont gérées séparément dans la liste dédiée (page Découverte).
    const [{ data: likeRows }, { data: inviteRows }, { data: dmRows }, { data: clubRows }] = await Promise.all([
      supabase
        .from("notifications")
        .select("id, type, from_user_id, book_id, book_title, created_at")
        .eq("user_id", uid)
        .in("type", ["review_like", "session_like", "session_comment", "manga_like", "quote_like", "review_comment"])
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("notifications")
        .select("id, from_user_id, challenge_id, book_title, created_at")
        .eq("user_id", uid)
        .eq("type", "challenge_invite")
        .order("created_at", { ascending: false })
        .limit(10),
      supabase
        .from("notifications")
        .select("id, from_user_id, message, created_at")
        .eq("user_id", uid)
        .eq("type", "direct_message")
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("notifications")
        .select("id, type, from_user_id, club_id, book_title, created_at")
        .eq("user_id", uid)
        .in("type", ["club_invite", "club_book_update"])
        .not("club_id", "is", null)
        .order("created_at", { ascending: false })
        .limit(15),
    ]);

    // Abonnés
    let enriched: { id: string; created_at: string; display_name: string; avatar_url: string | null; isNew: boolean }[] = [];
    if (followRows && followRows.length > 0) {
      const ids = (followRows as { follower_id: string; created_at: string }[]).map((r) => r.follower_id);
      const { data: profiles } = await supabase
        .from("user_profiles")
        .select("id, display_name, avatar_url")
        .in("id", ids);
      const profileMap = new Map(
        ((profiles || []) as { id: string; display_name: string; avatar_url: string | null }[]).map((p) => [p.id, p])
      );
      enriched = (followRows as { follower_id: string; created_at: string }[]).map((r) => ({
        id: r.follower_id,
        created_at: r.created_at,
        display_name: profileMap.get(r.follower_id)?.display_name ?? "Membre",
        avatar_url: profileMap.get(r.follower_id)?.avatar_url ?? null,
        isNew: r.created_at > lastSeen,
      }));
    }
    setNotifFollowers(enriched);

    // Likes
    let enrichedLikes: { id: string; from_user_id: string; from_name: string; book_id: number; book_title: string; manga?: boolean; kind?: "activity" | "review" | "comment" | "quote" | "review_comment"; created_at: string; isNew: boolean }[] = [];
    if (likeRows && likeRows.length > 0) {
      type LikeRow = { id: string; type: string; from_user_id: string; book_id: number; book_title: string; created_at: string };
      const senderIds = [...new Set((likeRows as LikeRow[]).map((r) => r.from_user_id))];
      const { data: senderProfiles } = await supabase.from("user_profiles").select("id, display_name").in("id", senderIds);
      const senderMap = new Map(((senderProfiles || []) as { id: string; display_name: string }[]).map((p) => [p.id, p.display_name]));
      enrichedLikes = (likeRows as LikeRow[]).map((r) => ({
        id: r.id,
        from_user_id: r.from_user_id,
        from_name: senderMap.get(r.from_user_id) ?? "Membre",
        book_id: r.book_id,
        book_title: r.book_title ?? (r.type === "manga_like" ? "un manga" : "un livre"),
        manga: r.type === "manga_like",
        kind: r.type === "session_like" || r.type === "manga_like" ? "activity" : r.type === "session_comment" ? "comment" : r.type === "quote_like" ? "quote" : r.type === "review_comment" ? "review_comment" : "review",
        created_at: r.created_at,
        isNew: r.created_at > lastSeen,
      }));
    }
    setLikeNotifs(enrichedLikes);

    // Invitations challenges
    let enrichedInvites: typeof challengeInvites = [];
    if (inviteRows && inviteRows.length > 0) {
      type InviteRow = { id: string; from_user_id: string; challenge_id: string; book_title: string; created_at: string };
      const fromIds = [...new Set((inviteRows as InviteRow[]).map((r) => r.from_user_id))];
      const { data: fromProfiles } = await supabase.from("user_profiles").select("id, display_name").in("id", fromIds);
      const fromMap = new Map(((fromProfiles || []) as { id: string; display_name: string }[]).map((p) => [p.id, p.display_name]));
      enrichedInvites = (inviteRows as InviteRow[]).map((r) => ({
        id: r.id,
        from_name: fromMap.get(r.from_user_id) ?? "Membre",
        challenge_id: r.challenge_id,
        challenge_title: r.book_title ?? "Challenge",
        created_at: r.created_at,
        isNew: r.created_at > lastSeen,
      }));
    }
    setChallengeInvites(enrichedInvites);

    // Messages directs
    let enrichedDms: typeof dmNotifs = [];
    if (dmRows && dmRows.length > 0) {
      type DmRow = { id: string; from_user_id: string; message: string | null; created_at: string };
      const fromIds = [...new Set((dmRows as DmRow[]).map((r) => r.from_user_id))];
      const { data: fromProfiles } = await supabase.from("user_profiles").select("id, display_name").in("id", fromIds);
      const fromMap = new Map(((fromProfiles || []) as { id: string; display_name: string }[]).map((p) => [p.id, p.display_name]));
      enrichedDms = (dmRows as DmRow[]).map((r) => ({
        id: r.id,
        from_user_id: r.from_user_id,
        from_name: fromMap.get(r.from_user_id) ?? "Membre",
        message: r.message ?? "",
        created_at: r.created_at,
        isNew: r.created_at > lastSeen,
      }));
    }
    setDmNotifs(enrichedDms);

    // Clubs
    let enrichedClubs: typeof clubNotifs = [];
    if (clubRows && clubRows.length > 0) {
      type ClubRow = { id: string; type: string; from_user_id: string; club_id: string; book_title: string | null; created_at: string };
      const rows = clubRows as ClubRow[];
      const [{ data: cl }, { data: fromProfiles }] = await Promise.all([
        supabase.from("book_clubs").select("id, name").in("id", [...new Set(rows.map((r) => r.club_id))]),
        supabase.from("user_profiles").select("id, display_name").in("id", [...new Set(rows.map((r) => r.from_user_id))]),
      ]);
      const clubMap = new Map(((cl || []) as { id: string; name: string }[]).map((c) => [c.id, c.name]));
      const fromMap = new Map(((fromProfiles || []) as { id: string; display_name: string }[]).map((p) => [p.id, p.display_name]));
      enrichedClubs = rows
        .filter((r) => clubMap.has(r.club_id)) // club supprimé : on n'affiche rien
        .map((r) => ({
          id: r.id,
          club_id: r.club_id,
          club_name: clubMap.get(r.club_id) ?? "Club",
          from_name: fromMap.get(r.from_user_id) ?? "Membre",
          kind: r.type === "club_invite" ? "invite" as const : "update" as const,
          book_title: r.book_title,
          created_at: r.created_at,
          isNew: r.created_at > lastSeen,
        }));
    }
    setClubNotifs(enrichedClubs);

    // Nouveaux chapitres (14 derniers jours) des mangas en cours, pas encore lus
    const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
    const { data: mangaRows } = await supabase
      .from("mangas")
      .select("id, title, current_chapter, latest_chapter, latest_chapter_title, latest_chapter_at")
      .eq("user_id", uid)
      .eq("status", "reading")
      .eq("publication_status", "RELEASING")
      .not("latest_chapter_at", "is", null)
      .gte("latest_chapter_at", since);
    const enrichedManga = ((mangaRows ?? []) as {
      id: number; title: string; current_chapter: number; latest_chapter: number | null;
      latest_chapter_title: string | null; latest_chapter_at: string;
    }[])
      .filter((m) => m.latest_chapter != null && Math.floor(Number(m.latest_chapter)) > m.current_chapter)
      .map((m) => ({
        id: `${m.id}-${m.latest_chapter}`,
        manga_id: m.id,
        title: m.title,
        chapter: Math.floor(Number(m.latest_chapter)),
        chapter_title: m.latest_chapter_title,
        created_at: m.latest_chapter_at,
        isNew: m.latest_chapter_at > lastSeen,
      }));
    setMangaNotifs(enrichedManga);

    setNewFollowersCount(
      enriched.filter((f) => f.isNew).length +
      enrichedLikes.filter((l) => l.isNew).length +
      enrichedInvites.filter((i) => i.isNew).length +
      enrichedDms.filter((d) => d.isNew).length +
      enrichedClubs.filter((c) => c.isNew).length +
      enrichedManga.filter((m) => m.isNew).length
    );
  };

  const openNotif = () => {
    setShowNotif(true);
    if (user?.id && typeof window !== "undefined") {
      localStorage.setItem(`notif_last_seen_${user.id}`, new Date().toISOString());
      setNewFollowersCount(0);
      setNotifFollowers((prev) => prev.map((f) => ({ ...f, isNew: false })));
    }
  };

  useEffect(() => {
    if (user?.id) { fetchAvatar(user.id); fetchNotifications(user.id); }
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // La cloche se met à jour dès qu'une notification arrive, et quand on revient sur l'appli (au plus une fois toutes les 20 s)
  const lastNotifFetch = useRef(0);
  useEffect(() => {
    const uid = user?.id;
    if (!uid) return;
    const refresh = () => { lastNotifFetch.current = Date.now(); void fetchNotifications(uid); };
    const onVisible = () => { if (!document.hidden && Date.now() - lastNotifFetch.current > 20_000) refresh(); };
    const onMsg = (e: MessageEvent) => { if ((e.data as { type?: string } | null)?.type === "swena:notification") { refresh(); window.dispatchEvent(new Event("swena:chat-groups")); } };
    document.addEventListener("visibilitychange", onVisible);
    navigator.serviceWorker?.addEventListener("message", onMsg);
    return () => { document.removeEventListener("visibilitychange", onVisible); navigator.serviceWorker?.removeEventListener("message", onMsg); };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Clic sur une notification push alors que l'appli est ouverte : le service worker nous
  // envoie la page liée (conversation, club, livre…) et on y va directement.
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const onMsg = (e: MessageEvent) => {
      const d = e.data as { type?: string; url?: string } | null;
      if (d?.type === "swena:navigate" && typeof d.url === "string" && d.url.startsWith("/")) {
        setShowNotif(false);
        router.push(d.url);
      }
    };
    navigator.serviceWorker.addEventListener("message", onMsg);
    return () => navigator.serviceWorker.removeEventListener("message", onMsg);
  }, [router]);

  // Parrainage : si l'inscription vient d'un lien /register?ref=..., on l'attribue
  // une fois connecté (le code a été mémorisé en localStorage sur la page d'inscription).
  useEffect(() => {
    if (!user?.id || typeof window === "undefined") return;
    const referrerId = localStorage.getItem("swena_ref");
    if (!referrerId) return;
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      try {
        await fetch("/api/referral/claim", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session?.access_token ?? ""}`,
          },
          body: JSON.stringify({ referrerId }),
        });
      } catch { /* on retentera à la prochaine connexion si ça échoue */ }
      finally { localStorage.removeItem("swena_ref"); }
    })();
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id || typeof window === "undefined") return;
    if (!userUniverses(user).includes("books")) return; // récap de lecture de livres
    const today = new Date();
    if (today.getDay() !== 1) return; // seulement le lundi
    const localDate = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const mondayKey = localDate(today);
    if (localStorage.getItem(`weeklyRecap_${mondayKey}`)) return; // déjà vu

    // Semaine passée : lundi dernier → dimanche dernier
    const prevWeekEnd = new Date(today);
    prevWeekEnd.setDate(today.getDate() - 1);
    const prevWeekStart = new Date(today);
    prevWeekStart.setDate(today.getDate() - 7);
    const startStr = localDate(prevWeekStart);
    const endStr = localDate(prevWeekEnd);

    const weekLabel = `${prevWeekStart.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })} – ${prevWeekEnd.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`;

    (async () => {
      const uid = user.id;

      // Récap GLOBAL + PERSO sur la semaine passée.
      const [{ data: allLogsData }, booksRes, { data: myBooksData }] = await Promise.all([
        supabase.from("reading_logs").select("user_id, pages_read").gte("date", startStr).lte("date", endStr),
        supabase.from("books").select("id", { count: "exact", head: true })
          .eq("status", "completed").gte("date_read", startStr).lte("date_read", endStr),
        supabase.from("books").select("title").eq("user_id", uid)
          .eq("status", "completed").gte("date_read", startStr).lte("date_read", endStr),
      ]);

      const logs = (allLogsData ?? []) as { user_id: string; pages_read: number | null }[];
      const totalPages = logs.reduce((s, l) => s + (l.pages_read || 0), 0);
      const totalSessions = logs.length;
      const booksCompleted = booksRes.count ?? 0;

      const pagesByUser = new Map<string, number>();
      logs.forEach((l) => pagesByUser.set(l.user_id, (pagesByUser.get(l.user_id) ?? 0) + (l.pages_read || 0)));
      const myPages = pagesByUser.get(uid) ?? 0;
      const mySessions = logs.filter((l) => l.user_id === uid).length;
      const myBookTitles = ((myBooksData ?? []) as { title: string }[]).map((b) => b.title);
      const activeReaders = [...pagesByUser.values()].filter((p) => p > 0).length;

      // Podium des 3 plus gros lecteurs du club
      const top = [...pagesByUser.entries()].filter(([, p]) => p > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
      let podium: { name: string; pages: number; isMe: boolean }[] = [];
      if (top.length > 0) {
        const { data: profs } = await supabase.from("user_profiles").select("id, display_name").in("id", top.map(([id]) => id));
        const nameMap = new Map(((profs ?? []) as { id: string; display_name: string }[]).map((p) => [p.id, p.display_name]));
        podium = top.map(([id, pages]) => ({
          name: id === uid ? "Toi" : (nameMap.get(id) ?? "Membre"),
          pages,
          isMe: id === uid,
        }));
      }

      if (totalSessions > 0 || totalPages > 0) {
        setWeeklyRecap({ weekLabel, totalPages, totalSessions, booksCompleted, activeReaders, myPages, mySessions, myBookTitles, podium });
      }
    })();
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Wrapped mensuel : proposé automatiquement en tout début de mois (1er → 7),
  // une seule fois, pour le mois qui vient de se terminer.
  useEffect(() => {
    if (!user?.id || typeof window === "undefined") return;
    const today = new Date();
    // En janvier, celui de l'année passe devant (celui de décembre reste sur l'accueil)
    if (wrappedYearSeason(today)) return;
    if (today.getDate() > 7) return;
    const prevMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const year = prevMonthDate.getFullYear();
    const month = prevMonthDate.getMonth() + 1; // 1-12
    const seenKey = `swena_wrapped_seen_${user.id}_${year}-${String(month).padStart(2, "0")}`;
    if (localStorage.getItem(seenKey)) return;

    getMonthlyWrapped(user.id, year, month).then((stats) => {
      if (stats) setWrapped(stats);
    }).catch(() => {});
  }, [user?.id]);

  // Wrapped de l'année : du 1er janvier 9 h (heure du téléphone) au 7, ouvert une fois tout seul, depuis un écran principal
  const onTabScreen = !!TAB_SCREENS[pathname];
  useEffect(() => {
    if (!user?.id || !onTabScreen || showGuide) return;
    const key = wrappedYearSeenKey(user.id);
    let alive = true;
    const check = () => {
      if (document.visibilityState === "hidden" || !wrappedYearSeason() || !wrappedYearOpen() || new Date().getDate() > 7 || localStorage.getItem(key)) return;
      fetchWrappedYear().then((data) => {
        if (!alive || localStorage.getItem(key)) return;
        if (data) router.push(WRAPPED_YEAR_PATH);
        else localStorage.setItem(key, "1");
      }).catch(() => { /* on réessaiera au prochain retour dans l'app */ });
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => { alive = false; document.removeEventListener("visibilitychange", check); };
  }, [user?.id, onTabScreen, showGuide, router]);

  // Habillage manga (palette « Encre & trame ») sur toutes les pages /manga
  const manga = isMangaPath(pathname);
  useEffect(() => {
    document.documentElement.classList.toggle("manga", manga);
  }, [manga]);

  // Mémorise l'univers en cours pour la prochaine ouverture de l'app : la page
  // manga où l'on était, ou rien (= accueil livres). Lu par le proxy sur "/".
  useEffect(() => {
    if (NO_SHELL_PATHS.includes(pathname) || pathname.startsWith("/admin") || pathname.startsWith("/l/") || pathname.startsWith("/decouvrir")) return;
    document.cookie = manga
      ? `swena_last_manga=${pathname}; path=/; max-age=31536000; samesite=lax`
      : "swena_last_manga=; path=/; max-age=0; samesite=lax";
  }, [manga, pathname]);

  // Nouveau badge manga (après une session, une série terminée...) : annonce en toast
  useEffect(() => {
    const onAwarded = (e: Event) => {
      const list = (e as CustomEvent<{ id: string; name: string }[]>).detail ?? [];
      if (!list.length) return;
      setShellToast(list.length === 1 ? `Badge manga débloqué : ${list[0].name}` : `${list.length} nouveaux badges manga débloqués`);
      setTimeout(() => setShellToast(null), 4500);
    };
    window.addEventListener("swena:manga-badges-awarded", onAwarded);
    return () => window.removeEventListener("swena:manga-badges-awarded", onAwarded);
  }, []);

  // Restaure le thème persisté dès le montage
  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("theme") : null;
    if (saved === "dark") document.documentElement.classList.add("dark");
    else document.documentElement.classList.remove("dark");
  }, []);

  useEffect(() => {
    const onUpdate = () => { if (user?.id) fetchAvatar(user.id); };
    window.addEventListener("profile-updated", onUpdate);
    return () => window.removeEventListener("profile-updated", onUpdate);
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Guide de l'onglet : lancé la première fois qu'on ouvre une page qui en a un, une fois la visite
  // de départ passée et sans se superposer aux autres fenêtres (récap, nouveautés, ajout…)
  const busy = showGuide || showWhatsNew || !!weeklyRecap || !!wrapped || showReferralPrompt
    || showActionMenu || showAdd || showLog || showAddManga || showLogManga || !!pageGuide;
  useEffect(() => {
    if (!user?.id || !guidesReady || busy) return;
    const g = guideForPath(pathname, user.id, manga);
    if (!g) return;
    try { if (localStorage.getItem(guideSeenKey(g.key, user.id))) return; } catch { return; }
    // On laisse la page se charger avant de surligner ses sections
    const t = setTimeout(() => setPageGuide(g), 1400);
    return () => clearTimeout(t);
  }, [pathname, user?.id, guidesReady, busy, manga]);

  // « Revoir les guides » (réglages du compte) : on efface les guides vus et on relance la visite de départ
  useEffect(() => {
    const onReplay = () => {
      if (!user?.id) return;
      try {
        Object.keys(localStorage).filter((k) => k.startsWith("swena_guide_") && k.endsWith(`_${user.id}`)).forEach((k) => localStorage.removeItem(k));
      } catch { /* ignore */ }
      setPageGuide(null);
      router.push(manga ? "/manga" : "/accueil");
      setTimeout(() => setShowGuide(true), 600);
    };
    window.addEventListener("swena:replay-guides", onReplay);
    return () => window.removeEventListener("swena:replay-guides", onReplay);
  }, [user?.id, manga, router]);

  // Rappel d'un badge collector : « Noter ma lecture »
  useEffect(() => {
    const onOpen = async () => {
      if (!user?.id) return;
      const { data } = await supabase.from("books").select("*").eq("user_id", user.id).eq("status", "reading");
      setReadingBooks((data as Book[]) || []);
      setShowLog(true);
    };
    window.addEventListener("swena:open-log", onOpen);
    return () => window.removeEventListener("swena:open-log", onOpen);
  }, [user?.id]);

  // Swena Admin : appli à part, avec son propre habillage (src/app/admin/layout.tsx)
  if (NO_SHELL_PATHS.includes(pathname) || pathname.startsWith("/admin") || pathname.startsWith("/l/") || pathname.startsWith("/decouvrir")) {
    return <>{children}</>;
  }

  const showToast = (msg: string) => {
    setShellToast(msg);
    setTimeout(() => setShellToast(null), 3500);
  };

  // Visite guidée : actions demandées par les étapes (menu +, fenêtres ouvertes pendant la visite)
  const onTourFx = (fx: "menuOpen" | "menuClose" | "closeModals" | "scrollTop") => {
    // Remonter en haut : le bouton de chat flottant réapparaît (il se cache quand on descend)
    if (fx === "scrollTop") window.scrollTo({ top: 0, behavior: "smooth" });
    if (fx === "menuOpen") setShowActionMenu(true);
    if (fx === "menuClose") setShowActionMenu(false);
    if (fx === "closeModals") {
      setShowAdd(false);
      setShowAddManga(false);
      setShowLog(false);
      setShowLogManga(false);
      // Fenetres propres a une page (ex. « + Livre » de l'accueil) : elles se ferment avec Echap
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    }
  };

  const finishTour = async () => {
    setShowGuide(false);
    setGuidesReady(true);
    setShowActionMenu(false);
    onTourFx("closeModals");
    if (!user?.id) return;
    try {
      localStorage.setItem(`onboarding_done_${user.id}`, "1");
      // La visite vient de tout montrer : pas de fenêtre de nouveautés juste après
      localStorage.setItem(`whats_new_seen_${user.id}_${WHATS_NEW_VERSION}`, "1");
    } catch { /* ignore */ }
    await supabase.from("user_profiles").upsert({ id: user.id, has_seen_onboarding: true }, { onConflict: "id" });
  };

  // Bouton « ? » : le guide de la page affichée s'il y en a un, sinon la visite de départ
  const openGuide = () => {
    const g = guideForPath(pathname, user?.id, manga);
    if (g) setPageGuide(g);
    else setShowGuide(true);
  };
  const closePageGuide = () => {
    if (pageGuide && user?.id) {
      try { localStorage.setItem(guideSeenKey(pageGuide.key, user.id), "1"); } catch { /* ignore */ }
    }
    setPageGuide(null);
  };
  const isMobileView = typeof window !== "undefined" && window.innerWidth < 768;

  const openAdd = () => { setShowActionMenu(false); setShowAdd(true); };

  const openLog = async () => {
    setShowActionMenu(false);
    if (user) {
      const { data } = await supabase
        .from("books")
        .select("*")
        .eq("user_id", user.id)
        .eq("status", "reading");
      setReadingBooks((data as Book[]) || []);
    }
    setShowLog(true);
  };

  const openQuote = async () => {
    setShowActionMenu(false);
    if (user) {
      const { data } = await supabase.from("books").select("id, title, author, cover_url, status").eq("user_id", user.id).order("title");
      // Les lectures en cours d'abord
      setQuoteBooks(((data as QuoteBook[]) || []).sort((a, b) => Number(b.status === "reading") - Number(a.status === "reading")));
    }
    setShowQuote(true);
  };

  const handleAdded = (msg: string) => {
    setShowAdd(false);
    showToast(msg);
    window.dispatchEvent(new CustomEvent("books-updated"));
    router.refresh();
  };

  const handleSaved = (msg: string) => {
    setShowLog(false);
    showToast(msg);
    window.dispatchEvent(new CustomEvent("books-updated"));
    router.refresh();
  };

  const handleMangaDone = (msg: string) => {
    setShowAddManga(false);
    setShowLogManga(false);
    showToast(msg);
    window.dispatchEvent(new CustomEvent("mangas-updated"));
  };

  // Le bouton + agit sur l'univers affiché
  const actionItems = manga
    ? [
        { onClick: () => { setShowActionMenu(false); setShowAddManga(true); }, title: "Ajouter un manga", sub: "Rechercher une série ou la saisir", icon: "M12 5v14M5 12h14" },
        { onClick: () => { setShowActionMenu(false); setShowLogManga(true); }, title: "Noter ma lecture", sub: "Chapitres ou tomes", icon: "M12 20h9M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z" },
      ]
    : [
        { onClick: openAdd, title: "Ajouter un livre", sub: "Rechercher ou saisir manuellement", icon: "M12 5v14M5 12h14" },
        { onClick: openLog, title: "Noter ma lecture", sub: "Enregistrer une session", icon: "M12 20h9M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z" },
        { onClick: () => void openQuote(), title: "Ajouter une citation", sub: "Photo, galerie ou à la main", icon: "M7 7h4v4H7zM13 7h4v4h-4zM7 11c0 3-1 4-3 5M13 11c0 3-1 4-3 5" },
      ];

  return (
    <div className="min-h-screen">
      <TopBar
        pathname={pathname}
        userId={user?.id}
        onGuide={openGuide}
        newFollowersCount={newFollowersCount}
        onNotifClick={openNotif}
        manga={manga}
      />
      <MobileTopBar
        onGuide={openGuide}
        newFollowersCount={newFollowersCount}
        onNotifClick={openNotif}
        manga={manga}
      />

      <main className="mx-auto w-full max-w-2xl px-5 pb-32 pt-3 md:max-w-6xl md:px-10 md:pb-12 md:pt-6">
        {[...openedTabs.current].map((path) => {
          const Screen = TAB_SCREENS[path];
          return (
            <Activity key={`${path}-${refreshKey}`} mode={path === pathname ? "visible" : "hidden"}>
              <Screen />
            </Activity>
          );
        })}
        {!TAB_SCREENS[pathname] && <Fragment key={refreshKey}>{children}</Fragment>}
      </main>
      <PullToRefresh onRefresh={refreshAll} />

      <ChatPopup />

      <BottomNav pathname={pathname} onPlus={() => setShowActionMenu(true)} userId={user?.id} manga={manga} />

      {/* Menu d'actions rapides */}
      {showActionMenu && (
        <div
          className="fixed inset-0 z-[45] md:hidden"
          onClick={() => setShowActionMenu(false)}
        >
          <div
            className="absolute left-1/2 -translate-x-1/2 w-64 rounded-3xl border border-line bg-paper p-2.5 shadow-2xl"
            style={{ bottom: "calc(max(env(safe-area-inset-bottom), 1rem) + 5rem)" }}
            onClick={(e) => e.stopPropagation()}
          >
            {actionItems.map((a, i) => (
              <button
                key={a.title}
                data-tour={`action-${i}`}
                onClick={a.onClick}
                className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition-colors hover:bg-violet-soft active:bg-violet-soft"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-soft">
                  <svg viewBox="0 0 24 24" fill="none" stroke="var(--color-violet-deep)" strokeWidth="1.8" className="h-5 w-5">
                    <path strokeLinecap="round" strokeLinejoin="round" d={a.icon} />
                  </svg>
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink">{a.title}</p>
                  <p className="text-[11px] text-muted">{a.sub}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Panel notifications */}
      {showNotif && (
        <div
          className="fixed inset-0 z-[60]"
          onClick={() => setShowNotif(false)}
        >
          <div
            className="absolute right-5 top-[3.5rem] w-72 overflow-hidden rounded-2xl border border-line bg-paper shadow-2xl md:right-10 md:top-[4.5rem]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h3 className="font-serif text-[15px] font-semibold text-ink">Notifications</h3>
              <button onClick={() => setShowNotif(false)} className="text-xs text-muted">✕</button>
            </div>

            {notifFollowers.length === 0 && likeNotifs.length === 0 && challengeInvites.length === 0 && mangaNotifs.length === 0 && dmNotifs.length === 0 && clubNotifs.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-muted">
                Aucune notification pour l&apos;instant.
              </p>
            ) : (
              <div className="max-h-[28rem] overflow-y-auto">
                {/* Invitations challenges — toujours en tête */}
                {challengeInvites.map((inv) => (
                  <div key={`inv-${inv.id}`} className="border-b border-line px-4 py-3">
                    <div className="flex items-start gap-2">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-soft text-sm">⚡</span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[12.5px] font-semibold text-ink">
                          {inv.from_name} <span className="font-normal text-muted">t&apos;invite au challenge</span>
                        </p>
                        <p className="truncate text-[11px] font-medium text-violet-deep">{inv.challenge_title}</p>
                        <p className="text-[10px] text-muted">{relativeTime(inv.created_at)}</p>
                        <div className="mt-2 flex gap-2">
                          <button
                            onClick={async () => {
                              if (!user?.id) return;
                              await supabase.from("challenge_participants").update({ status: "accepted" }).eq("challenge_id", inv.challenge_id).eq("user_id", user.id);
                              await supabase.from("notifications").delete().eq("id", inv.id);
                              setChallengeInvites((prev) => prev.filter((i) => i.id !== inv.id));
                              setNewFollowersCount((n) => Math.max(0, n - (inv.isNew ? 1 : 0)));
                            }}
                            className="flex-1 rounded-xl bg-violet py-1.5 text-[11px] font-bold text-cream"
                          >
                            Rejoindre
                          </button>
                          <button
                            onClick={async () => {
                              if (!user?.id) return;
                              await supabase.from("challenge_participants").update({ status: "declined" }).eq("challenge_id", inv.challenge_id).eq("user_id", user.id);
                              await supabase.from("notifications").delete().eq("id", inv.id);
                              setChallengeInvites((prev) => prev.filter((i) => i.id !== inv.id));
                              setNewFollowersCount((n) => Math.max(0, n - (inv.isNew ? 1 : 0)));
                            }}
                            className="flex-1 rounded-xl border border-line bg-card py-1.5 text-[11px] font-medium text-muted"
                          >
                            Refuser
                          </button>
                        </div>
                      </div>
                      {inv.isNew && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-violet" />}
                    </div>
                  </div>
                ))}

                {/* Les recommandations d'amis sont désormais regroupées dans une liste
                    dédiée sur la page Découverte (elles ne s'affichent plus ici). */}

                {/* Likes + abonnés + messages directs triés par date */}
                {[
                  ...likeNotifs.map((n) => ({ ...n, _type: "like" as const })),
                  ...notifFollowers.map((f) => ({ ...f, _type: "follow" as const })),
                  ...dmNotifs.map((d) => ({ ...d, _type: "dm" as const })),
                  ...mangaNotifs.map((m) => ({ ...m, _type: "manga" as const })),
                  ...clubNotifs.map((c) => ({ ...c, _type: "club" as const })),
                ]
                  .sort((a, b) => b.created_at.localeCompare(a.created_at))
                  .map((item) =>
                    item._type === "club" ? (
                      <Link
                        key={`club-${item.id}`}
                        href={`/communaute/clubs/${(item as typeof clubNotifs[0]).club_id}`}
                        onClick={() => setShowNotif(false)}
                        className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-violet-soft"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-soft text-violet-deep">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.04A8.97 8.97 0 0 0 6 3.75c-1.05 0-2.06.18-3 .51v14.25A8.99 8.99 0 0 1 6 18c2.3 0 4.4.87 6 2.29m0-14.25a8.97 8.97 0 0 1 6-2.29c1.05 0 2.06.18 3 .51v14.25A8.99 8.99 0 0 0 18 18a8.97 8.97 0 0 0-6 2.29m0-14.25v14.25" />
                          </svg>
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12.5px] font-semibold text-ink">
                            {(item as typeof clubNotifs[0]).kind === "invite" ? (item as typeof clubNotifs[0]).from_name : (item as typeof clubNotifs[0]).club_name}{" "}
                            <span className="font-normal text-muted">
                              {(item as typeof clubNotifs[0]).kind === "invite" ? "t'invite dans son club" : "· actu du club"}
                            </span>
                          </p>
                          <p className="truncate text-[11px] text-muted italic">
                            {(item as typeof clubNotifs[0]).kind === "invite" ? (item as typeof clubNotifs[0]).club_name : ((item as typeof clubNotifs[0]).book_title ?? "Livre du moment")} · {relativeTime(item.created_at)}
                          </p>
                        </div>
                        {item.isNew && <span className="h-2 w-2 shrink-0 rounded-full bg-violet" />}
                      </Link>
                    ) : item._type === "manga" ? (
                      <Link
                        key={`manga-${item.id}`}
                        href={`/manga/${(item as typeof mangaNotifs[0]).manga_id}`}
                        onClick={() => setShowNotif(false)}
                        className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-violet-soft"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-[#111] bg-[#e1252c] text-[10px] font-black text-white">
                          NEW
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12.5px] font-semibold text-ink">
                            {(item as typeof mangaNotifs[0]).title}{" "}
                            <span className="font-normal text-muted">· chapitre {(item as typeof mangaNotifs[0]).chapter} sorti</span>
                          </p>
                          <p className="truncate text-[11px] text-muted italic">
                            {(item as typeof mangaNotifs[0]).chapter_title
                              ? `« ${(item as typeof mangaNotifs[0]).chapter_title} » · `
                              : ""}
                            {relativeTime(item.created_at)}
                          </p>
                        </div>
                        {item.isNew && <span className="h-2 w-2 shrink-0 rounded-full bg-danger" />}
                      </Link>
                    ) : item._type === "dm" ? (
                      <Link
                        key={`dm-${item.id}`}
                        href={`/membre/${(item as typeof dmNotifs[0] & { _type: "dm" }).from_user_id}`}
                        onClick={() => setShowNotif(false)}
                        className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-violet-soft"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-soft text-sm text-violet-deep">✉</span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12.5px] font-semibold text-ink">
                            {(item as typeof dmNotifs[0] & { _type: "dm" }).from_name}{" "}
                            <span className="font-normal text-muted">vous a envoyé un message</span>
                          </p>
                          <p className="truncate text-[11px] text-muted italic">
                            «{(item as typeof dmNotifs[0] & { _type: "dm" }).message}» · {relativeTime(item.created_at)}
                          </p>
                        </div>
                        {item.isNew && <span className="h-2 w-2 shrink-0 rounded-full bg-danger" />}
                      </Link>
                    ) : item._type === "like" ? (
                      <Link
                        key={`like-${item.id}`}
                        href={(item as typeof likeNotifs[0] & { _type: "like" }).manga ? "/manga" : (item as typeof likeNotifs[0] & { _type: "like" }).book_id ? (user && (item as typeof likeNotifs[0] & { _type: "like" }).kind?.startsWith("review") ? reviewHref((item as typeof likeNotifs[0] & { _type: "like" }).book_id, user.id) : `/livre/${(item as typeof likeNotifs[0] & { _type: "like" }).book_id}`) : "/compte"}
                        onClick={() => setShowNotif(false)}
                        className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-violet-soft"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-danger-soft text-sm text-danger">♥</span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12.5px] font-semibold text-ink">
                            {(item as typeof likeNotifs[0] & { _type: "like" }).from_name}{" "}
                            <span className="font-normal text-muted">
                              {(() => { const k = (item as typeof likeNotifs[0] & { _type: "like" }).kind; return k === "review" ? "a aimé ta critique sur" : k === "review_comment" ? "a commenté ta critique sur" : k === "comment" ? "a commenté ton activité sur" : k === "quote" ? "a aimé ta citation de" : "a aimé ton activité sur"; })()}
                            </span>
                          </p>
                          <p className="truncate text-[11px] text-muted italic">
                            {(item as typeof likeNotifs[0] & { _type: "like" }).book_title} · {relativeTime(item.created_at)}
                          </p>
                        </div>
                        {item.isNew && <span className="h-2 w-2 shrink-0 rounded-full bg-danger" />}
                      </Link>
                    ) : (
                      <Link
                        key={`follow-${item.id}`}
                        href={`/membre/${item.id}`}
                        onClick={() => setShowNotif(false)}
                        className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-violet-soft"
                      >
                        <AvatarRound
                          avatarUrl={(item as typeof notifFollowers[0] & { _type: "follow" }).avatar_url}
                          initial={(item as typeof notifFollowers[0] & { _type: "follow" }).display_name[0]?.toUpperCase() ?? "?"}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12.5px] font-semibold text-ink">
                            {(item as typeof notifFollowers[0] & { _type: "follow" }).display_name}
                          </p>
                          <p className="text-[11px] text-muted">
                            s&apos;est abonné · {relativeTime(item.created_at)}
                          </p>
                        </div>
                        {item.isNew && <span className="h-2 w-2 shrink-0 rounded-full bg-violet" />}
                      </Link>
                    )
                  )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Toast global — ancré au-dessus de la barre de navigation flottante (safe-area iOS).
          Couleurs explicites (indépendantes du thème) pour rester lisible en mode sombre comme clair. */}
      {shellToast && (
        <div className="fixed bottom-[calc(env(safe-area-inset-bottom)+6.5rem)] left-1/2 z-[70] -translate-x-1/2 rounded-2xl border border-[#a78bfa]/45 bg-[#252131] px-4 py-2.5 text-sm font-medium text-[#fdfbf7] shadow-[0_8px_28px_rgba(0,0,0,0.4)] md:bottom-6">
          {shellToast}
        </div>
      )}

      <GuidedTour
        steps={(manga ? TOURS.manga : TOURS.books)[isMobileView ? "mobile" : "desktop"]}
        open={showGuide}
        onClose={finishTour}
        onFx={onTourFx}
        prefilter={false}
      />

      <GuidedTour
        steps={pageGuide ? stepsFor(pageGuide.steps, isMobileView) : []}
        open={!!pageGuide && !showGuide}
        onClose={closePageGuide}
        onFx={onTourFx}
        label={pageGuide?.title ?? "Guide"}
        skipLabel="Fermer"
      />

      <WhatsNewModal
        open={showWhatsNew}
        onClose={() => {
          setShowWhatsNew(false);
          if (user?.id && typeof window !== "undefined") {
            localStorage.setItem(`whats_new_seen_${user.id}_${WHATS_NEW_VERSION}`, "1");
          }
        }}
      />

      <ReferralPromptModal
        open={showReferralPrompt && !showGuide}
        onClose={() => setShowReferralPrompt(false)}
        userId={user?.id}
      />

      {/* Wrapped mensuel (après la visite guidée, jamais par-dessus) */}
      {wrapped && !showGuide && (
        <WrappedStory
          stats={wrapped}
          profile={{ displayName, avatarUrl }}
          onClose={() => {
            if (user?.id) {
              const seenKey = `swena_wrapped_seen_${user.id}_${wrapped.year}-${String(wrapped.month).padStart(2, "0")}`;
              localStorage.setItem(seenKey, "1");
            }
            setWrapped(null);
          }}
        />
      )}

      {/* Récap hebdo du lundi (après la visite guidée, jamais par-dessus) */}
      {weeklyRecap && !showGuide && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-5">
          <div className="w-full max-w-sm overflow-hidden rounded-3xl bg-paper shadow-2xl">
            {/* Header */}
            <div className="relative flex flex-col items-center gap-1 px-6 pb-4 pt-7"
              style={{ background: "linear-gradient(135deg, #723fd1 0%, #6d28d9 60%, #5a1dca 100%)" }}>
              <div className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full bg-white/10" />
              <span className="text-3xl">📚</span>
              <h2 className="font-serif text-xl font-black text-white">Récap du club</h2>
              <p className="text-[11px] font-medium text-white/60">{weeklyRecap.weekLabel}</p>
            </div>

            {/* Stats globales du club */}
            <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
              {[
                { value: weeklyRecap.totalPages.toLocaleString("fr-FR"), label: "pages lues" },
                { value: String(weeklyRecap.totalSessions), label: "sessions" },
                { value: String(weeklyRecap.booksCompleted), label: weeklyRecap.booksCompleted > 1 ? "livres finis" : "livre fini" },
              ].map(({ value, label }) => (
                <div key={label} className="flex flex-col items-center gap-0.5 py-5">
                  <span className="font-serif text-2xl font-black text-ink">{value}</span>
                  <span className="text-center text-[10px] text-muted">{label}</span>
                </div>
              ))}
            </div>

            {/* Podium des lecteurs de la semaine */}
            <div className="flex flex-col gap-2 px-6 py-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                Podium de la semaine · {weeklyRecap.activeReaders} membre{weeklyRecap.activeReaders > 1 ? "s" : ""} actif{weeklyRecap.activeReaders > 1 ? "s" : ""}
              </p>
              {weeklyRecap.podium.length > 0 ? (
                weeklyRecap.podium.map((p, i) => (
                  <div
                    key={i}
                    className={`flex items-center gap-3 rounded-2xl border px-4 py-2.5 ${
                      p.isMe ? "border-violet/40 bg-violet-soft" : "border-line bg-card"
                    }`}
                  >
                    <span className="text-lg">{["🥇", "🥈", "🥉"][i]}</span>
                    <p className={`min-w-0 flex-1 truncate font-serif text-[15px] font-bold ${p.isMe ? "text-violet-deep" : "text-ink"}`}>
                      {p.name}
                    </p>
                    <p className="shrink-0 text-[12px] font-semibold text-muted">
                      {p.pages.toLocaleString("fr-FR")} p.
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-center text-[12px] text-muted">Pas encore d&apos;activité dans le club cette semaine.</p>
              )}
            </div>

            {/* Ta semaine (perso) */}
            <div className="flex flex-col gap-2 px-6">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Ta semaine</p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { value: weeklyRecap.myPages.toLocaleString("fr-FR"), label: "pages" },
                  { value: String(weeklyRecap.mySessions), label: weeklyRecap.mySessions > 1 ? "activités" : "activité" },
                  { value: String(weeklyRecap.myBookTitles.length), label: weeklyRecap.myBookTitles.length > 1 ? "livres finis" : "livre fini" },
                ].map(({ value, label }) => (
                  <div key={label} className="flex flex-col items-center gap-0.5 rounded-2xl bg-input py-3">
                    <span className="font-serif text-xl font-black text-violet-deep">{value}</span>
                    <span className="text-center text-[10px] text-muted">{label}</span>
                  </div>
                ))}
              </div>
              {weeklyRecap.myBookTitles.length > 0 && (
                <div className="rounded-2xl border border-violet/20 bg-violet-soft px-4 py-2.5">
                  <p className="text-[11px] font-medium text-violet-deep">
                    🎉 Tu as terminé {weeklyRecap.myBookTitles.map((t) => `« ${t} »`).join(", ")}
                  </p>
                </div>
              )}
            </div>

            <div className="px-6 pb-6 pt-4">
              <button
                onClick={() => {
                  if (user?.id && typeof window !== "undefined") {
                    const t = new Date();
                    const mondayKey = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
                    localStorage.setItem(`weeklyRecap_${mondayKey}`, "1");
                  }
                  setWeeklyRecap(null);
                }}
                className="w-full rounded-2xl bg-violet py-3.5 text-[14px] font-bold text-cream"
              >
                C&apos;est parti pour cette semaine 🚀
              </button>
            </div>
          </div>
        </div>
      )}

      <AddBookModal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        onAdded={handleAdded}
      />
      <LogReadingModal
        open={showLog}
        onClose={() => setShowLog(false)}
        books={readingBooks}
        onSaved={handleSaved}
      />
      <QuoteComposer
        open={showQuote}
        onClose={() => setShowQuote(false)}
        books={quoteBooks}
        onSaved={() => { showToast("Citation ajoutée"); window.dispatchEvent(new CustomEvent("quotes-updated")); router.refresh(); }}
      />
      <AddMangaModal
        open={showAddManga}
        onClose={() => setShowAddManga(false)}
        onAdded={handleMangaDone}
      />
      <LogMangaModal
        open={showLogManga}
        onClose={() => setShowLogManga(false)}
        onSaved={handleMangaDone}
      />
    </div>
  );
}
