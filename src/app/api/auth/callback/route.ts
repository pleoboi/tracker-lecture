import { createClient } from "../../../../lib/supabase-server";
import { NextResponse, type NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const wanted = searchParams.get("next") ?? "/";
  // Une page de Swena seulement : sans le « / » du début, l'adresse pouvait mener vers un autre site
  const next = wanted.startsWith("/") ? wanted : "/";
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");

  // Lien de récupération de mot de passe (modèle d'e-mail avec {{ .TokenHash }}) : marche même ouvert sur un autre appareil
  if (tokenHash && type === "recovery") {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: tokenHash });
    if (!error) return NextResponse.redirect(`${origin}${next === "/" ? "/nouveau-mot-de-passe" : next}`);
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const dest = next === "/" ? "/accueil" : next;
      return NextResponse.redirect(`${origin}${dest}`);
    }
  }

  // Lien de récupération expiré, déjà utilisé ou ouvert depuis un autre appareil : on repart de la demande
  if (next.startsWith("/nouveau-mot-de-passe") || type === "recovery") return NextResponse.redirect(`${origin}/mot-de-passe-oublie?erreur=1`);
  // Changement d'adresse e-mail : le premier des deux liens n'ouvre pas de session, on revient aux paramètres
  if (/^\/(manga\/)?compte\b/.test(next)) return NextResponse.redirect(`${origin}${next}`);
  return NextResponse.redirect(`${origin}/login`);
}
