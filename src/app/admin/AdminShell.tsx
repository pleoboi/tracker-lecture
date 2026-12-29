"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { adminJson } from "../../lib/adminFetch";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "../../lib/auth-context";
import { useKeyboardOpen } from "../../lib/useKeyboardOpen";
import { usePinnedBar } from "../../lib/usePinnedBar";
import { CLOUD, LOGO_CLOUD_VIEWBOX } from "../../components/SwenaLogo";
import { isAdminUser } from "../../lib/admins";

const NAV: { href: string; label: string; icon: React.ReactNode }[] = [
  { href: "/admin", label: "Tableau de bord", icon: <path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-4H4zM14 4v4h6V4z" /> },
  { href: "/admin/catalogue", label: "Catalogue", icon: <path d="M5 4h4v16H5zM10 4h4v16h-4zM15.5 5l3.5-1 3 15-3.5 1z" /> },
  { href: "/admin/completer", label: "Compléter", icon: <path d="M12 5v14M5 12h14M4 4h16v16H4z" /> },
  { href: "/admin/quiz", label: "Quiz", icon: <path d="M9.5 9a2.5 2.5 0 115 .5c0 1.5-2.5 2-2.5 3.5M12 17h.01M4 4h16v16H4z" /> },
  { href: "/admin/moderation", label: "Modération", icon: <path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z" /> },
  { href: "/admin/suggestions", label: "Suggestions", icon: <path d="M4 5h16v11H9l-5 4zM8.5 9.5h7M8.5 12.5h4" /> },
  { href: "/admin/membres", label: "Membres", icon: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.5a3.5 3.5 0 010 7M18.5 14.8c1.8.7 2.8 2.4 3 5.2" /></> },
  { href: "/admin/outils", label: "Outils", icon: <path d="M14.7 6.3a4 4 0 015 5L12 19l-4 1 1-4 7.7-7.7M13 8l3 3" /> },
];

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
}

/** Habillage de Swena Admin : palette graphite, navigation propre, accès réservé aux comptes admin. */
export default function AdminShell({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname() ?? "/admin";
  const keyboardOpen = useKeyboardOpen(pathname);
  const bar = useRef<HTMLElement>(null);
  usePinnedBar(bar);

  useEffect(() => {
    const html = document.documentElement;
    html.classList.add("admin");
    html.classList.remove("manga");
    return () => html.classList.remove("admin");
  }, []);

  const allowed = isAdminUser(user);

  // Pastille : nombre de suggestions à traiter (mise à jour à chaque changement de page, au retour sur l'appli et après un traitement)
  const [openSuggestions, setOpenSuggestions] = useState(0);
  const refreshOpen = useCallback(() => {
    adminJson<{ open: number }>("/api/admin/suggestions?count=1").then((d) => setOpenSuggestions(d.open)).catch(() => {});
  }, []);
  useEffect(() => {
    if (!allowed) return;
    refreshOpen();
    window.addEventListener("focus", refreshOpen);
    window.addEventListener("swena-admin:suggestions", refreshOpen);
    return () => { window.removeEventListener("focus", refreshOpen); window.removeEventListener("swena-admin:suggestions", refreshOpen); };
  }, [allowed, pathname, refreshOpen]);
  const [toComplete, setToComplete] = useState(0);
  const refreshComplete = useCallback(() => {
    adminJson<{ count: number }>("/api/admin/completer?count=1").then((d) => setToComplete(d.count)).catch(() => {});
  }, []);
  useEffect(() => {
    if (!allowed) return;
    refreshComplete();
    window.addEventListener("swena-admin:completer", refreshComplete);
    return () => window.removeEventListener("swena-admin:completer", refreshComplete);
  }, [allowed, pathname, refreshComplete]);
  const badge = (href: string) => (href === "/admin/suggestions" ? openSuggestions : href === "/admin/completer" ? toComplete : 0);

  return (
    <div className="min-h-dvh bg-paper text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <Link href="/admin" className="flex items-center gap-2.5">
            <svg viewBox={LOGO_CLOUD_VIEWBOX} className="h-5 w-auto fill-violet-deep" aria-hidden="true">
              {CLOUD.map((d) => <path key={d} d={d} />)}
            </svg>
            <span className="text-[15px] font-bold tracking-tight">Swena <span className="text-violet-deep">Admin</span></span>
          </Link>
          <Link href="/accueil" className="ml-auto rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-ink-2 hover:text-ink">
            Ouvrir Swena
          </Link>
        </div>
      </header>

      {loading ? (
        <div className="flex h-[60dvh] items-center justify-center text-sm text-muted">Chargement…</div>
      ) : !allowed ? (
        <div className="mx-auto flex max-w-sm flex-col items-center gap-3 px-6 py-24 text-center">
          <h1 className="text-lg font-bold">Accès réservé</h1>
          <p className="text-sm text-muted">Cet espace est réservé aux administrateurs de Swena.</p>
          <Link href={user ? "/accueil" : "/login"} className="mt-2 rounded-full bg-violet px-4 py-2 text-sm font-semibold text-white">
            {user ? "Retour à Swena" : "Se connecter"}
          </Link>
        </div>
      ) : (
        <div className="mx-auto flex max-w-6xl gap-8 px-4 pb-28 pt-5 md:pb-12">
          <nav className="sticky top-20 hidden h-fit w-48 shrink-0 flex-col gap-1 md:flex">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors ${isActive(pathname, n.href) ? "bg-violet-soft text-violet-deep" : "text-ink-2 hover:bg-card hover:text-ink"}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" className="h-4 w-4">{n.icon}</svg>
                {n.label}
                {badge(n.href) > 0 && <span className="ml-auto rounded-full bg-danger px-1.5 text-[10.5px] font-bold leading-[18px] text-white">{badge(n.href)}</span>}
              </Link>
            ))}
          </nav>
          <main className="min-w-0 flex-1">{children}</main>
        </div>
      )}

      {allowed && (
        <nav ref={bar} className={`fixed inset-x-0 bottom-0 z-30 grid grid-cols-8 border-t border-line bg-paper md:hidden ${keyboardOpen ? "invisible" : ""}`} style={{ paddingBottom: "env(safe-area-inset-bottom)", transform: "translateY(var(--bar-shift, 0px))" }}>
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={`flex min-w-0 flex-col items-center gap-1 py-2.5 text-[9.5px] font-semibold ${isActive(pathname, n.href) ? "text-violet-deep" : "text-muted"}`}>
              <span className="relative">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" className="h-5 w-5">{n.icon}</svg>
                {badge(n.href) > 0 && <span className="absolute -right-2 -top-1.5 rounded-full bg-danger px-1 text-[9px] font-bold leading-[14px] text-white">{badge(n.href)}</span>}
              </span>
              <span className="max-w-full truncate">{n.label === "Tableau de bord" ? "Accueil" : n.label === "Suggestions" ? "Idées" : n.label === "Modération" ? "Modér." : n.label}</span>
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
