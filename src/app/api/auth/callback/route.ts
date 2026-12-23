import { createClient } from "../../../../lib/supabase-server";
import { NextResponse, type NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/";
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");

  // Lien de récupération de mot de passe (modèle d'e-mail avec {{ .TokenHash }}) : marche même ouvert sur un autre appareil
  if (tokenHash && type === "recovery") {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: tokenHash });
    if (!error) return NextResponse.redirect(`${origin}${next.startsWith("/") ? next : "/nouveau-mot-de-passe"}`);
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
  return NextResponse.redirect(`${origin}/login`);
}
