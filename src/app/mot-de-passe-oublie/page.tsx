"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { Button } from "../../components/ui";
import { SiteHeader } from "../../components/SiteChrome";

function ForgotForm() {
  const params = useSearchParams();
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const expired = params.get("erreur") === "1";

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/api/auth/callback?next=/nouveau-mot-de-passe`,
    });
    setLoading(false);
    // Même réponse que le compte existe ou non (on ne révèle pas qui est inscrit)
    if (err && /rate|too many|seconds/i.test(err.message)) { setError("Trop de demandes : réessaie dans quelques minutes."); return; }
    setSent(true);
  };

  return (
    <div className="min-h-dvh bg-paper">
      <SiteHeader current="login" />
      <main className="mx-auto max-w-md px-5 pb-20 pt-10">
        <h1 className="font-serif text-[30px] font-black leading-tight text-ink">Mot de passe oublié</h1>
        {sent ? (
          <div className="mt-5 rounded-2xl border border-violet/30 bg-violet-soft p-5">
            <p className="font-serif text-[17px] font-bold text-violet-deep">Regarde ta boîte mail</p>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-2">
              Si un compte existe avec l&apos;adresse <b>{email.trim()}</b>, tu vas recevoir un e-mail avec un lien pour choisir un nouveau mot de passe. Pense à regarder dans les courriers indésirables.
            </p>
            <p className="mt-2 text-[12.5px] text-muted">Ouvre le lien depuis le même téléphone ou ordinateur que celui où tu viens de faire la demande.</p>
          </div>
        ) : (
          <>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">Entre l&apos;adresse e-mail de ton compte : on t&apos;envoie un lien pour choisir un nouveau mot de passe.</p>
            {expired && (
              <p className="mt-4 rounded-xl border border-[#e7c7bd] bg-[#f6e7e1] px-3.5 py-2.5 text-xs font-medium text-danger">Ce lien a expiré ou a été ouvert depuis un autre appareil. Refais une demande ci-dessous.</p>
            )}
            <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-semibold uppercase tracking-wide text-muted">Adresse e-mail</label>
                <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="toi@exemple.fr"
                  className="rounded-xl border border-line bg-paper px-3.5 py-3 text-sm text-ink outline-none placeholder:text-muted focus:border-violet" />
              </div>
              {error && <p className="rounded-xl border border-[#e7c7bd] bg-[#f6e7e1] px-3.5 py-2.5 text-xs font-medium text-danger">{error}</p>}
              <Button type="submit" disabled={loading || !email.trim()} className="w-full">{loading ? "Envoi…" : "Recevoir le lien par e-mail"}</Button>
            </form>
          </>
        )}
        <p className="mt-6 text-center text-sm text-muted">
          <Link href="/login" className="font-semibold text-violet-deep underline decoration-violet/40 underline-offset-2">Retour à la connexion</Link>
        </p>
      </main>
    </div>
  );
}

export default function ForgotPasswordPage() {
  return <Suspense><ForgotForm /></Suspense>;
}
