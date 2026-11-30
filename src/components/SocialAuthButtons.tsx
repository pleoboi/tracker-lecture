"use client";

import { useState } from "react";
import { supabase } from "../lib/supabase";

type Provider = "google" | "facebook";

// Facebook : à passer à true quand l'app Meta est publiée (mode Live). Tant qu'elle ne l'est pas,
// seuls les comptes administrateurs/testeurs peuvent se connecter et les autres verraient une erreur.
const FACEBOOK_ENABLED = false;

function GoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.81z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3a7.2 7.2 0 0 1-10.7-3.78H1.4v3.09A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.36 14.31a7.2 7.2 0 0 1 0-4.62V6.6H1.4a12 12 0 0 0 0 10.8l3.96-3.09z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.4 6.6l3.96 3.09A7.2 7.2 0 0 1 12 4.77z" />
    </svg>
  );
}

function FacebookLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path fill="#1877F2" d="M24 12a12 12 0 1 0-13.88 11.85v-8.38H7.08V12h3.04V9.36c0-3 1.79-4.67 4.53-4.67 1.31 0 2.69.23 2.69.23v2.96h-1.52c-1.49 0-1.96.93-1.96 1.88V12h3.34l-.53 3.47h-2.8v8.38A12 12 0 0 0 24 12z" />
    </svg>
  );
}

/**
 * Boutons « Continuer avec Google / Facebook ».
 * `next` = page d'arrivée après la connexion (le callback la relit).
 * Les fournisseurs doivent être activés dans Supabase > Authentication > Providers.
 */
export default function SocialAuthButtons({ next = "/" }: { next?: string }) {
  const [busy, setBusy] = useState<Provider | null>(null);
  const [error, setError] = useState<string | null>(null);

  const go = async (provider: Provider) => {
    setError(null);
    setBusy(provider);
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/api/auth/callback?next=${encodeURIComponent(next)}`,
      },
    });
    if (error) {
      setError("Connexion impossible pour le moment. Réessaie ou utilise ton e-mail.");
      setBusy(null);
    }
    // sinon : le navigateur part vers le fournisseur
  };

  const btn =
    "flex h-12 w-12 items-center justify-center rounded-full border border-line bg-white transition-[transform,border-color] duration-[140ms] ease-[cubic-bezier(0.32,0.72,0,1)] hover:scale-[1.06] hover:border-violet/50 active:scale-[0.94] disabled:opacity-60";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3 text-[11px] font-medium text-muted">
        <span className="h-px flex-1 bg-line" />
        ou
        <span className="h-px flex-1 bg-line" />
      </div>
      <div className="flex justify-center gap-4">
        <button type="button" onClick={() => go("google")} disabled={busy !== null} aria-label="Continuer avec Google" title="Continuer avec Google" className={btn}>
          {busy === "google" ? <span className="text-xs text-muted">…</span> : <GoogleLogo />}
        </button>
        {FACEBOOK_ENABLED && (
          <button type="button" onClick={() => go("facebook")} disabled={busy !== null} aria-label="Continuer avec Facebook" title="Continuer avec Facebook" className={btn}>
            {busy === "facebook" ? <span className="text-xs text-muted">…</span> : <FacebookLogo />}
          </button>
        )}
      </div>
      {error && (
        <p className="rounded-xl border border-[#e7c7bd] bg-[#f6e7e1] px-3.5 py-2.5 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
