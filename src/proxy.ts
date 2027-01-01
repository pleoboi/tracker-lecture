import { createServerClient } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { userUniverses, homeFor, needsWelcome } from "./lib/universes";

// Ancienne adresse du même site (second projet Vercel) : Google n'y renvoie jamais, la connexion n'y était donc
// jamais retenue et il fallait se reconnecter à chaque ouverture. On passe sur la bonne adresse.
const OLD_HOST = "tracker-lectureoboi.vercel.app";
const SITE = "https://tracker-lecture-nine.vercel.app";

export async function proxy(request: NextRequest) {
  const reqPath = request.nextUrl.pathname;

  // Pages seulement : les routes /api (tâches programmées comprises) et le service worker restent en place
  if (request.headers.get("host") === OLD_HOST && request.method === "GET" && !reqPath.startsWith("/api/") && reqPath !== "/sw.js") {
    return NextResponse.redirect(SITE + reqPath + request.nextUrl.search, 307);
  }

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
    reqPath === "/rejoindre" ||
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

  // Attente plafonnée : la librairie réessaie pendant 25 s, or Vercel coupe le proxy à 25 s.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const auth = await Promise.race([
    supabase.auth.getUser(),
    new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), 8000); }),
  ]);
  clearTimeout(timer);
  const user = auth?.data.user ?? null;
  const unreachable = !auth || isAuthRetryableFetchError(auth.error);

  const { pathname } = request.nextUrl;

  // Redirection qui transmet la session renouvelée : sans ça, le téléphone gardait l'ancienne, déjà
  // consommée, et finissait déconnecté (ouverture de l'app sur « / » après plus d'une heure).
  const redirectTo = (path: string, params?: Record<string, string>) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = params ? new URLSearchParams(params).toString() : "";
    const res = NextResponse.redirect(url);
    if (user) supabaseResponse.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };

  // Service de connexion injoignable (réseau, panne passagère) : ce n'est pas une déconnexion.
  // La page s'ouvre avec la session du téléphone ; les données restent protégées par la base.
  if (!user && unreachable && request.cookies.getAll().some((c) => /^sb-.+-auth-token/.test(c.name))) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Connexion momentanément indisponible." }, { status: 503 });
    return pathname === "/" ? redirectTo("/accueil") : supabaseResponse;
  }

  // Safari (ITP) plafonne à 7 jours les cookies écrits par JavaScript : une appli ouverte rarement
  // (Swena Admin installée sur l'écran d'accueil) perdait sa session. Un cookie posé par le serveur
  // (Set-Cookie) n'est pas plafonné : on ré-émet donc la session avec sa durée longue.
  // Seulement à l'ouverture d'une page ou juste après un renouvellement (/api/session) : ailleurs, une réponse
  // lente pouvait reposer une ancienne session par-dessus celle que le téléphone venait de renouveler.
  const opensPage = request.method === "GET" && !request.headers.has("rsc") && (request.headers.get("accept") ?? "").includes("text/html");
  if (user && (opensPage || pathname === "/api/session")) {
    for (const c of request.cookies.getAll()) {
      if (c.name.startsWith("sb-") && !refreshedCookies.has(c.name)) {
        supabaseResponse.cookies.set(c.name, c.value, { path: "/", sameSite: "lax", maxAge: 400 * 24 * 60 * 60, secure: process.env.NODE_ENV === "production" });
      }
    }
  }

  const isAuthPage = pathname === "/login" || pathname === "/register" || pathname === "/mot-de-passe-oublie";
  const isLanding = pathname === "/";

  // Compte tout neuf sans choix d'univers : page Bienvenue d'abord (une seule fois)
  const welcome = needsWelcome(user);
  if (pathname === "/bienvenue") {
    if (!user) return redirectTo("/login");
    if (!welcome) return redirectTo(homeFor(userUniverses(user)));
    return supabaseResponse;
  }
  if (user && welcome && !pathname.startsWith("/api")) return redirectTo("/bienvenue");

  // Landing page : accessible à tous
  if (isLanding) {
    if (user) {
      // Ouverture de l'app : retour côté manga si c'est là qu'on était la
      // dernière fois (cookie posé par AppShell), sinon l'accueil livres.
      const universes = userUniverses(user);
      const last = request.cookies.get("swena_last_manga")?.value;
      return redirectTo(universes.includes("manga") && last && /^\/manga(\/[\w-]+)*$/.test(last) ? last : homeFor(universes));
    }
    return supabaseResponse;
  }

  // Pages auth : accessibles seulement si déconnecté
  if (isAuthPage) return user ? redirectTo(homeFor(userUniverses(user))) : supabaseResponse;

  // Toutes les autres pages : requièrent une session.
  // Swena Admin : après la reconnexion, on revient dans l'admin (sinon on tombait sur Swena normal)
  if (!user) {
    const admin = pathname === "/admin" || pathname.startsWith("/admin/");
    return redirectTo("/login", admin ? { next: pathname } : undefined);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/auth/callback|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
