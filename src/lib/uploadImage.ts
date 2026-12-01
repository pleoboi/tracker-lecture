import { supabase } from "./supabase";

/** Envoie une image (photo de profil, bannière) et renvoie son adresse publique. */
export async function uploadProfileImage(blob: Blob, name = "image.jpg"): Promise<string> {
  const { data: { session } } = await supabase.auth.getSession();
  const form = new FormData();
  form.append("file", new File([blob], name, { type: blob.type || "image/jpeg" }));
  const res = await fetch("/api/avatar/upload", {
    method: "POST",
    headers: { Authorization: `Bearer ${session?.access_token ?? ""}` },
    body: form,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.url) throw new Error(json.error ?? "Envoi de l'image impossible. Réessaie.");
  return json.url as string;
}
