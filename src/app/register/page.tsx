"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { Button } from "../../components/ui";
import { ALL_UNIVERSES, homeFor, type Universe } from "../../lib/universes";
import AuthScene, { AuthSplit } from "../../components/AuthScene";
import SocialAuthButtons from "../../components/SocialAuthButtons";

const UNIVERSE_OPTIONS: { key: Universe; label: string; desc: string }[] = [
  { key: "books", label: "Livres", desc: "Tes lectures, objectifs et ton club" },
  { key: "manga", label: "Manga", desc: "Ta mangathèque, tes chapitres, les sorties" },
];

const REFERRAL_STORAGE_KEY = "swena_ref";

// useSearchParams() exige un contexte Suspense pour ne pas bloquer la
// génération statique de la page.
export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterForm />
    </Suspense>
  );
}

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Le lien de parrainage contient l'id du parrain (?ref=uuid). On le mémorise
  // dès l'arrivée sur la page : la confirmation d'e-mail peut recharger la page
  // sans le paramètre, donc on ne peut pas compter sur l'URL au moment du submit.
  useEffect(() => {
    const ref = searchParams.get("ref");
    if (ref) {
      try { localStorage.setItem(REFERRAL_STORAGE_KEY, ref); } catch { /* ignore */ }
    }
  }, [searchParams]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    setError(null);

    setLoading(true);

    const { data, error: signUpErr } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/api/auth/callback?next=/`,
      },
    });

    if (signUpErr) {
      const msg = signUpErr.message.includes("already registered")
        ? "Un compte existe déjà avec cet email."
        : signUpErr.message;
      setError(msg);
      setLoading(false);
      return;
    }

    // Si "Confirm email" est désactivé dans Supabase, la session est disponible immédiatement
    if (data.session) {
      router.push("/");
      router.refresh();
      return;
    }

    // Sinon, email de confirmation envoyé
    router.push(`/email-sent?email=${encodeURIComponent(email)}`);
  };

  const wanted = searchParams.get("univers");
  return (
    <AuthScene current="register" initial={wanted === "manga" ? "manga" : wanted === "livres" || wanted === "books" ? "livres" : null}>
      {(u) => (
      <>

        <AuthSplit u={u} eyebrow="Déjà membre ?" title="Tout pour suivre tes lectures" cta={{ href: "/login", label: "Je me connecte" }}>
        <div>
          <h2 className="font-serif text-2xl font-bold text-ink">Créer un compte</h2>
          <p className="mt-1 text-[13px] leading-snug text-muted">Gratuit, en moins d&apos;une minute.</p>
        </div>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">

          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Adresse e-mail
            </label>
            <input
              type="email"
              autoFocus
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="toi@exemple.fr"
              className="rounded-xl border border-line bg-paper px-3.5 py-3 text-sm text-ink outline-none placeholder:text-muted focus:border-violet"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Mot de passe
            </label>
            <input
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 caractères"
              className="rounded-xl border border-line bg-paper px-3.5 py-3 text-sm text-ink outline-none placeholder:text-muted focus:border-violet"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-danger-soft bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger">
              {error}
            </p>
          )}

          <Button type="submit" disabled={loading} className="w-full">
            {loading ? "Création…" : "Créer mon compte"}
          </Button>
        </form>
        <SocialAuthButtons next="/" />
        </AuthSplit>

        <p className="mt-5 text-center text-sm text-muted md:hidden">
          Déjà un compte ?{" "}
          <Link
            href="/login"
            className="font-semibold text-violet-deep underline decoration-violet/40 underline-offset-2"
          >
            Se connecter
          </Link>
        </p>
      </>
      )}
    </AuthScene>
  );
}
