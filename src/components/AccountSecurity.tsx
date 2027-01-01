"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient, type User } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { Button, FieldLabel, Modal, inputClass } from "./ui";

type Panel = "password" | "email" | "logout" | null;

const PROVIDERS: Record<string, string> = { google: "Google", facebook: "Facebook" };
const card = "flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-card p-4 text-left";

/** Vérifie le mot de passe actuel sans toucher à la session ouverte. */
async function checkPassword(email: string, password: string): Promise<"ok" | "wrong" | "error"> {
  const probe = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "swena-verif" },
  });
  const { error } = await probe.auth.signInWithPassword({ email, password });
  if (error) return error.code === "invalid_credentials" ? "wrong" : "error";
  await probe.auth.signOut({ scope: "local" });
  return "ok";
}

const tooMany = (m: string) => /rate|too many|seconds/i.test(m);

/** Paramètres > Compte et sécurité : adresse e-mail, mot de passe, connexion, appareils. */
export default function AccountSecurity({ user, path }: { user: User; path: string }) {
  const router = useRouter();
  const [panel, setPanel] = useState<Panel>(null);
  const [current, setCurrent] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const providers = (user.identities ?? []).map((i) => i.provider);
  // Un compte Google qui se crée un mot de passe ne gagne pas d'identité « email » : on le note à part
  const hasPassword = providers.includes("email") || user.user_metadata?.has_password === true;
  const ways = [...providers.filter((p) => p !== "email").map((p) => PROVIDERS[p] ?? p), ...(hasPassword ? ["E-mail et mot de passe"] : [])];

  const open = (p: Panel) => { setPanel(p); setError(null); setDone(null); setCurrent(""); setPw(""); setPw2(""); setEmail(""); };
  const close = () => { if (!busy) setPanel(null); };
  const finish = (message: string) => { setBusy(false); setPanel(null); setDone(message); };
  const fail = (message: string) => { setBusy(false); setError(message); };

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pw.length < 8) { setError("Le mot de passe doit faire au moins 8 caractères."); return; }
    if (pw !== pw2) { setError("Les deux mots de passe ne sont pas identiques."); return; }
    setBusy(true);
    if (hasPassword) {
      const check = await checkPassword(user.email ?? "", current);
      if (check === "wrong") return fail("Ton mot de passe actuel n'est pas le bon.");
      if (check === "error") return fail("Impossible de vérifier ton mot de passe pour le moment. Réessaie dans quelques minutes.");
    }
    const { error: err } = await supabase.auth.updateUser({
      password: pw,
      ...(hasPassword ? { current_password: current } : {}),
      data: { has_password: true },
    });
    if (err) {
      if (err.code === "same_password") return fail("Choisis un mot de passe différent de l'ancien.");
      if (err.code === "weak_password") return fail("Ce mot de passe est trop facile à deviner. Choisis-en un autre.");
      if (err.code === "reauthentication_needed") return fail("Par sécurité, déconnecte-toi, reconnecte-toi, puis recommence.");
      return fail("Impossible d'enregistrer le mot de passe. Réessaie dans quelques minutes.");
    }
    finish(hasPassword ? "Ton mot de passe est changé." : "Ton mot de passe est créé. Tu peux aussi te connecter avec ton adresse e-mail.");
  };

  const sendReset = async () => {
    if (!user.email) return;
    setError(null);
    setBusy(true);
    const { error: err } = await supabase.auth.resetPasswordForEmail(user.email, {
      redirectTo: `${window.location.origin}/api/auth/callback?next=/nouveau-mot-de-passe`,
    });
    if (err) return fail(tooMany(err.message) ? "Trop de demandes : réessaie dans quelques minutes." : "L'e-mail n'a pas pu partir. Réessaie plus tard.");
    finish(`Un lien pour choisir un nouveau mot de passe est parti à ${user.email}. Ouvre-le sur cet appareil.`);
  };

  const saveEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const next = email.trim().toLowerCase();
    if (next === user.email?.toLowerCase()) { setError("C'est déjà ton adresse actuelle."); return; }
    setBusy(true);
    if (hasPassword) {
      const check = await checkPassword(user.email ?? "", current);
      if (check === "wrong") return fail("Ton mot de passe n'est pas le bon.");
      if (check === "error") return fail("Impossible de vérifier ton mot de passe pour le moment. Réessaie dans quelques minutes.");
    }
    const { data, error: err } = await supabase.auth.updateUser(
      { email: next },
      { emailRedirectTo: `${window.location.origin}/api/auth/callback?next=${encodeURIComponent(path)}` },
    );
    if (err) {
      if (err.code === "email_exists") return fail("Cette adresse est déjà utilisée par un autre compte.");
      if (err.code === "email_address_invalid" || err.code === "validation_failed") return fail("Cette adresse n'est pas valide.");
      return fail(tooMany(err.message) ? "Trop de demandes : réessaie dans quelques minutes." : "Impossible de changer l'adresse pour le moment.");
    }
    finish(data.user?.email?.toLowerCase() === next ? "Ton adresse e-mail est changée." : "C'est presque fini : regarde tes e-mails pour confirmer.");
  };

  const logoutAll = async () => {
    setError(null);
    setBusy(true);
    // Un téléphone perdu ne doit plus recevoir de notifications ; celui-ci se réabonne à la prochaine connexion
    const { error: pushErr } = await supabase.from("user_push_subscriptions").delete().eq("user_id", user.id);
    const { error: err } = pushErr ? { error: pushErr } : await supabase.auth.signOut({ scope: "global" });
    if (err) return fail("La déconnexion n'a pas marché partout. Vérifie ta connexion internet et réessaie.");
    router.push("/login");
    router.refresh();
  };

  const row = (title: string, desc: string, action: string, onClick: () => void) => (
    <button type="button" onClick={onClick} className={`${card} transition-colors hover:border-violet/40`}>
      <span className="min-w-0">
        <span className="block font-serif text-[15px] font-medium text-ink">{title}</span>
        <span className="block break-words text-xs text-muted">{desc}</span>
      </span>
      <span className="shrink-0 text-xs font-semibold text-violet-deep">{action}</span>
    </button>
  );
  const alert = error && <p role="alert" className="rounded-xl border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger">{error}</p>;
  const currentField = hasPassword && (
    <div>
      <FieldLabel>Mot de passe actuel</FieldLabel>
      <input type="password" required autoComplete="current-password" aria-label="Mot de passe actuel" value={current} onChange={(e) => setCurrent(e.target.value)} className={inputClass} />
    </div>
  );
  const forgot = hasPassword && (
    <button type="button" onClick={() => void sendReset()} disabled={busy} className="self-center text-xs font-medium text-muted underline underline-offset-2">
      Mot de passe oublié ? Recevoir un lien par e-mail
    </button>
  );

  return (
    <div className="flex flex-col gap-2">
      {done && <p role="status" className="rounded-2xl border border-violet/30 bg-violet-soft px-4 py-3 text-[13px] leading-relaxed text-violet-deep">{done}</p>}
      {user.new_email && (
        <p className="rounded-2xl border border-line bg-card px-4 py-3 text-[13px] leading-relaxed text-ink-2">
          Changement en attente vers <b className="break-all">{user.new_email}</b>. Ouvre le lien reçu à cette adresse, et celui reçu à l&apos;ancienne s&apos;il y en a un. D&apos;ici là, rien ne change.
        </p>
      )}
      {row("Adresse e-mail", user.email ?? "Aucune", "Modifier", () => open("email"))}
      {row("Mot de passe", hasPassword ? "Au moins 8 caractères" : "Tu n'en as pas encore : crée-en un pour avoir un deuxième accès", hasPassword ? "Modifier" : "Créer", () => open("password"))}
      <div className={card}>
        <span>
          <span className="block font-serif text-[15px] font-medium text-ink">Connexion</span>
          <span className="block text-xs text-muted">{ways.join(" · ") || "E-mail"}</span>
        </span>
      </div>
      {row("Se déconnecter partout", "Téléphone perdu ou prêté : ferme Swena sur tous tes appareils", "Ouvrir", () => open("logout"))}

      <Modal open={panel === "password"} onClose={close} title={hasPassword ? "Changer le mot de passe" : "Créer un mot de passe"}>
        <form onSubmit={(e) => void savePassword(e)} className="flex flex-col gap-4">
          <input type="email" autoComplete="username" value={user.email ?? ""} readOnly hidden />
          {currentField}
          <div>
            <FieldLabel>Nouveau mot de passe</FieldLabel>
            <input type="password" required autoComplete="new-password" aria-label="Nouveau mot de passe" value={pw} onChange={(e) => setPw(e.target.value)} className={inputClass} placeholder="8 caractères ou plus" />
          </div>
          <div>
            <FieldLabel>Confirme-le</FieldLabel>
            <input type="password" required autoComplete="new-password" aria-label="Confirme le nouveau mot de passe" value={pw2} onChange={(e) => setPw2(e.target.value)} className={inputClass} />
          </div>
          {alert}
          <Button type="submit" disabled={busy} className="w-full">{busy ? "Enregistrement…" : "Enregistrer"}</Button>
          {forgot}
        </form>
      </Modal>

      <Modal open={panel === "email"} onClose={close} title="Changer l'adresse e-mail">
        <form onSubmit={(e) => void saveEmail(e)} className="flex flex-col gap-4">
          <p className="text-[13px] leading-relaxed text-ink-2">Tu vas recevoir un e-mail avec un lien. Ton adresse change seulement quand tu l&apos;as confirmée.</p>
          <div>
            <FieldLabel>Nouvelle adresse</FieldLabel>
            <input type="email" required autoComplete="email" aria-label="Nouvelle adresse e-mail" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
          </div>
          {currentField}
          {alert}
          <Button type="submit" disabled={busy} className="w-full">{busy ? "Envoi…" : "Envoyer le lien"}</Button>
          {forgot}
        </form>
      </Modal>

      <Modal open={panel === "logout"} onClose={close} title="Se déconnecter partout">
        <div className="flex flex-col gap-4">
          <p className="text-[13px] leading-relaxed text-ink-2">Swena se ferme sur tous tes appareils, y compris celui-ci, et ils ne reçoivent plus de notifications. Les autres peuvent mettre jusqu&apos;à une heure à se fermer. Tes livres ne bougent pas.</p>
          {alert}
          <Button onClick={() => void logoutAll()} disabled={busy} className="w-full">{busy ? "Déconnexion…" : "Me déconnecter partout"}</Button>
          <Button variant="ghost" onClick={close} disabled={busy} className="w-full">Annuler</Button>
        </div>
      </Modal>
    </div>
  );
}
