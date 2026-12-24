import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { userUniverses, homeFor, needsWelcome } from "./lib/universes";

export async function proxy(request: NextRequest) {
  const reqPath = request.nextUrl.pathname;

  // Aperçus de développement (ex. /dev/wrapped) : uniquement en local, jamais en prod
  if (process.env.NODE_ENV === "development" && (reqPath.startsWith("/dev/") || reqPath.startsWith("/manga/apercu-") || reqPath === "/api/image-proxy")) {
    return NextResponse.next();
  }

  // PWA / Safari — ces routes doivent être accessibles sans session
  if (
    reqPath === "/icon" ||
    reqPath === "/apple-icon" ||
    reqPath === "/manifest.json" ||
    // Service worker (notifications push) : sa mise à jour doit passer même sans session
    reqPath === "/sw.js" ||
    reqPath === "/apple-touch-icon.png" ||
    reqPath === "/apple-touch-icon-precomposed.png" ||
    // Swena Admin (appli à part) : son icône et son manifest
    reqPath === "/admin/icon" ||
    reqPath === "/admin/apple-icon.png" ||
    reqPath === "/admin.webmanifest"
  ) {
    return NextResponse.next();
  }

  // Routes API push : elles s'authentifient elles-mêmes via token Bearer.
  // Le contrôle par cookie du proxy est redondant et bloque le push quand le
  // cookie de session est désynchronisé du token (ex. envoi de notification
  // depuis un appareil dont le cookie a expiré mais le token localStorage est valide).
  if (reqPath.startsWith("/api/push/")) {
    return NextResponse.next();
  }

  // Routes cron : invoquées par Vercel avec le CRON_SECRET (pas de cookie de
  // session). Elles valident elles-mêmes ce secret. Sans cette exclusion, le
  // proxy les redirige vers /login et les notifications programmées ne partent jamais.
  if (reqPath.startsWith("/api/cron/")) {
    return NextResponse.next();
  }

  // Endpoint de stats en lecture seule, appelé serveur à serveur (ex: mon app
  // Bingo Perso) avec STATS_API_SECRET, pas de cookie de session. Même
  // raisonnement que /api/cron/.
  if (reqPath.startsWith("/api/stats")) {
    return NextResponse.next();
  }

  // Export de mes données pour mon assistant Jarvis, appelé avec
  // JARVIS_API_SECRET, pas de cookie de session. Même raisonnement que /api/stats.
  if (reqPath === "/api/jarvis") {
    return NextResponse.next();
  }

  // Attribution de parrainage : appelée juste après l'inscription, avec token
  // Bearer, avant que le cookie de session ne soit forcément stabilisé. Même
  // raisonnement que /api/push/ — la route valide déjà son propre token.
  if (reqPath.startsWith("/api/referral/")) {
    return NextResponse.next();
  }

  // Pages légales : doivent rester consultables sans compte (obligation LCEN/RGPD).
  if (
    reqPath === "/faq" ||
    reqPath === "/installer" ||
    reqPath === "/mentions-legales" ||
    reqPath === "/confidentialite" ||
    reqPath === "/conditions"
  ) {
    return NextResponse.next();
  }

  // Pages publiques (fiche livre, listes) : lisibles sans compte. Une personne connectée y est
  // redirigée par la page elle-même vers l'équivalent dans l'appli.
  if (reqPath.startsWith("/l/") || reqPath === "/decouvrir" || reqPath.startsWith("/decouvrir/")) {
    return NextResponse.next();
  }

  let supabaseResponse = NextResponse.next({ request });
  const refreshedCookies = new Set<string>();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name }) => refreshedCookies.add(name));
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Safari (ITP) plafonne à 7 jours les cookies écrits par JavaScript : une appli ouverte rarement
  // (Swena Admin installée sur l'écran d'accueil) perdait sa session. Un cookie posé par le serveur
  // (Set-Cookie) n'est pas plafonné : on ré-émet donc la session avec sa durée longue.
  if (user) {
    for (const c of request.cookies.getAll()) {
      if (c.name.startsWith("sb-") && !refreshedCookies.has(c.name)) {
        supabaseResponse.cookies.set(c.name, c.value, { path: "/", sameSite: "lax", maxAge: 400 * 24 * 60 * 60, secure: process.env.NODE_ENV === "production" });
      }
    }
  }

  const { pathname } = request.nextUrl;
  const isAuthPage = pathname === "/login" || pathname === "/register" || pathname === "/mot-de-passe-oublie";
  const isLanding = pathname === "/";

  // Compte tout neuf sans choix d'univers : page Bienvenue d'abord (une seule fois)
  const welcome = needsWelcome(user);
  if (pathname === "/bienvenue") {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      return NextResponse.redirect(url);
    }
    if (!welcome) {
      const url = request.nextUrl.clone();
      url.pathname = homeFor(userUniverses(user));
      return NextResponse.redirect(url);
    }
    return supabaseResponse;
  }
  if (user && welcome && !pathname.startsWith("/api")) {
    const url = request.nextUrl.clone();
    url.pathname = "/bienvenue";
    return NextResponse.redirect(url);
  }

  // Landing page : accessible à tous
  if (isLanding) {
    if (user) {
      const url = request.nextUrl.clone();
      // Ouverture de l'app : retour côté manga si c'est là qu'on était la
      // dernière fois (cookie posé par AppShell), sinon l'accueil livres.
      const universes = userUniverses(user);
      const last = request.cookies.get("swena_last_manga")?.value;
      url.pathname =
        universes.includes("manga") && last && /^\/manga(\/[\w-]+)*$/.test(last) ? last : homeFor(universes);
      return NextResponse.redirect(url);
    }
    return supabaseResponse;
  }

  // Pages auth : accessibles seulement si déconnecté
  if (isAuthPage) {
    if (user) {
      const url = request.nextUrl.clone();
      url.pathname = homeFor(userUniverses(user));
      return NextResponse.redirect(url);
    }
    return supabaseResponse;
  }

  // Toutes les autres pages : requièrent une session
  if (!user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    // Swena Admin : après la reconnexion, on revient dans l'admin (sinon on tombait sur Swena normal)
    if (pathname === "/admin" || pathname.startsWith("/admin/")) url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/auth/callback|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
