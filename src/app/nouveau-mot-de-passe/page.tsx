"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { Button } from "../../components/ui";
import { SiteHeader } from "../../components/SiteChrome";

/** Arrivée par le lien reçu par e-mail : la session de récupération est déjà ouverte, on choisit le nouveau mot de passe. */
export default function NewPasswordPage() {
  const router = useRouter();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    if (pw.length < 8) { setError("Le mot de passe doit faire au moins 8 caractères."); return; }
    if (pw !== pw2) { setError("Les deux mots de passe ne sont pas identiques."); return; }
    setLoading(true);
    const { error: err } = await supabase.auth.updateUser({ password: pw, data: { has_password: true } });
    if (err) {
      setLoading(false);
      setError(/same|different/i.test(err.message) ? "Choisis un mot de passe différent de l'ancien." : "Impossible de changer le mot de passe. Refais une demande depuis la page de connexion.");
      return;
    }
    router.push("/accueil");
    router.refresh();
  };

  const field = "rounded-xl border border-line bg-paper px-3.5 py-3 text-sm text-ink outline-none placeholder:text-muted focus:border-violet";
  return (
    <div className="min-h-dvh bg-paper">
      <SiteHeader />
      <main className="mx-auto max-w-md px-5 pb-20 pt-10">
        <h1 className="font-serif text-[30px] font-black leading-tight text-ink">Nouveau mot de passe</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-muted">Choisis un mot de passe d&apos;au moins 8 caractères. Tu seras ensuite connecté.</p>
        <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wide text-muted">Nouveau mot de passe</label>
            <input type="password" required autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className={field} placeholder="••••••••" />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wide text-muted">Confirme-le</label>
            <input type="password" required autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} className={field} placeholder="••••••••" />
          </div>
          {error && <p className="rounded-xl border border-[#e7c7bd] bg-[#f6e7e1] px-3.5 py-2.5 text-xs font-medium text-danger">{error}</p>}
          <Button type="submit" disabled={loading} className="w-full">{loading ? "Enregistrement…" : "Enregistrer le mot de passe"}</Button>
        </form>
      </main>
    </div>
  );
}
