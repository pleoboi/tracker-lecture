"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { Button } from "../../components/ui";
import AuthScene, { AuthSplit } from "../../components/AuthScene";
import SocialAuthButtons from "../../components/SocialAuthButtons";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const registered = params.get("registered") === "1";
  // Page à rouvrir après connexion (ex. /admin) : chemin interne uniquement
  const rawNext = params.get("next") ?? "";
  const next = /^\/[\w\-/]*$/.test(rawNext) && !rawNext.startsWith("//") ? rawNext : "/";
  const prefillEmail = params.get("email") ?? "";

  const [email, setEmail] = useState(prefillEmail);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (prefillEmail) setEmail(prefillEmail);
  }, [prefillEmail]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setError("Email ou mot de passe incorrect.");
      setLoading(false);
      return;
    }
    // "/" laisse le proxy choisir : dernière page manga si c'est là qu'on était, sinon l'accueil
    router.push(next);
    router.refresh();
  };

  const wanted = params.get("univers");
  return (
    <AuthScene current="login" initial={wanted === "manga" ? "manga" : wanted === "livres" ? "livres" : null}>
      {(u) => (
      <>

        {registered && (
          <div className="mb-4 flex items-start gap-3 rounded-2xl border border-[#cfe0cf] bg-[#eaf1ea] px-4 py-3.5">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 h-4 w-4 shrink-0 text-success">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
            <div>
              <p className="text-[13px] font-semibold text-success">Compte créé avec succès !</p>
              <p className="mt-0.5 text-[12px] text-ink-2">
                Connecte-toi avec ton email et ton mot de passe.
              </p>
            </div>
          </div>
        )}

        <AuthSplit u={u} eyebrow="Pas encore membre ?" title="Rejoins les lecteurs Swena" cta={{ href: "/register", label: "Créer mon compte gratuitement" }}>
        <div>
          <h2 className="font-serif text-2xl font-bold text-ink">Je me connecte</h2>
          <p className="mt-1 text-[13px] leading-snug text-muted">Retrouve ta bibliothèque, tes lectures et tes statistiques.</p>
        </div>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">

          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Adresse e-mail
            </label>
            <input
              type="email"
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
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="rounded-xl border border-line bg-paper px-3.5 py-3 text-sm text-ink outline-none placeholder:text-muted focus:border-violet"
            />
            <Link
              href={`/mot-de-passe-oublie${email ? `?email=${encodeURIComponent(email)}` : ""}`}
              className="self-end text-[12.5px] font-semibold text-violet-deep underline decoration-violet/40 underline-offset-2"
            >
              Mot de passe oublié ?
            </Link>
          </div>

          {error && (
            <p className="rounded-xl border border-[#e7c7bd] bg-[#f6e7e1] px-3.5 py-2.5 text-xs font-medium text-danger">
              {error}
            </p>
          )}

          <Button type="submit" disabled={loading} className="w-full">
            {loading ? "Connexion…" : "Se connecter"}
          </Button>

        </form>
        <SocialAuthButtons next={next} />
        </AuthSplit>

        <p className="mt-5 text-center text-sm text-muted md:hidden">
          Pas encore de compte ?{" "}
          <Link
            href="/register"
            className="font-semibold text-violet-deep underline decoration-violet/40 underline-offset-2"
          >
            S&apos;inscrire
          </Link>
        </p>
      </>
      )}
    </AuthScene>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
