"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { supabase } from "../lib/supabase";
import { uploadProfileImage } from "../lib/uploadImage";
import ImageCropper from "./ImageCropper";

type Universe = "books" | "manga";
type Row = {
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  manga_avatar_url: string | null;
  manga_banner_url: string | null;
};

const inputClass =
  "w-full rounded-xl border border-line bg-paper px-3.5 py-3 text-sm text-ink outline-none placeholder:text-muted focus:border-violet";

/**
 * « Modifier mon profil », ouvert depuis le crayon de la bannière : bannière,
 * photo (recadrables), pseudo et bio. Côté manga, la photo et la bannière sont
 * propres au manga (sans valeur, celles du côté livres sont reprises).
 */
export default function ProfileEditModal({
  userId,
  universe,
  open,
  onClose,
  onSaved,
}: {
  userId: string;
  universe: Universe;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const manga = universe === "manga";
  const [row, setRow] = useState<Row | null>(null);
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [crop, setCrop] = useState<{ file: File; kind: "avatar" | "banner" } | null>(null);
  const [busy, setBusy] = useState<"avatar" | "banner" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const avatarInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    supabase
      .from("user_profiles")
      .select("display_name, bio, avatar_url, banner_url, manga_avatar_url, manga_banner_url")
      .eq("id", userId)
      .single()
      .then(async ({ data, error }) => {
        // Repli si les colonnes de bannière ne sont pas encore en base
        if (error) {
          const res = await supabase.from("user_profiles").select("display_name, bio, avatar_url").eq("id", userId).single();
          data = res.data as typeof data;
        }
        const r = (data ?? {}) as Row;
        setRow(r);
        setName(r.display_name ?? "");
        setBio(r.bio ?? "");
        setAvatar((manga ? r.manga_avatar_url : r.avatar_url) ?? null);
        setBanner((manga ? r.manga_banner_url : r.banner_url) ?? null);
      });
  }, [open, userId, manga]);

  if (!open || typeof document === "undefined") return null;

  // Côté manga, sans photo propre : celle des livres s'affiche (en aperçu)
  const shownAvatar = avatar ?? (manga ? row?.avatar_url ?? null : null);
  const shownBanner = banner ?? (manga ? row?.banner_url ?? null : null);

  const pick = (kind: "avatar" | "banner") => (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) setCrop({ file: f, kind });
  };

  const onCropped = async (blob: Blob) => {
    if (!crop) return;
    const kind = crop.kind;
    setCrop(null);
    setBusy(kind);
    setError(null);
    try {
      const url = await uploadProfileImage(blob, `${kind}.jpg`);
      if (kind === "avatar") setAvatar(url);
      else setBanner(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Envoi impossible. Réessaie.");
    }
    setBusy(null);
  };

  const save = async () => {
    const pseudo = name.trim();
    if (!pseudo) return setError("Ton pseudo est obligatoire.");
    setBusy("save");
    setError(null);
    const media = manga
      ? { manga_avatar_url: avatar, manga_banner_url: banner }
      : { avatar_url: avatar, banner_url: banner };
    const [{ error: e1 }, { error: e2 }] = await Promise.all([
      supabase.from("user_profiles").upsert({ id: userId, display_name: pseudo, bio: bio.trim() || null, ...media }, { onConflict: "id" }),
      supabase.auth.updateUser({ data: { display_name: pseudo } }),
    ]);
    setBusy(null);
    if (e1 || e2) {
      setError("Enregistrement impossible pour le moment. Réessaie.");
      return;
    }
    window.dispatchEvent(new CustomEvent("profile-updated"));
    onSaved();
    onClose();
  };

  const smallBtn =
    "rounded-full border border-line bg-paper/90 px-3 py-1.5 text-[12px] font-semibold text-ink backdrop-blur transition-[transform,border-color] duration-[140ms] hover:border-violet/50 active:scale-[0.96] disabled:opacity-50";

  return createPortal(
    <div className="fixed inset-0 z-[95] flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-ink/50 backdrop-blur-sm" onClick={onClose} />
      <div className="animate-fadeUp relative z-10 flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] bg-paper shadow-2xl sm:rounded-3xl">
        <div className="flex shrink-0 items-center justify-between px-6 pb-3 pt-5">
          <h2 className="font-serif text-xl font-bold text-ink">
            Modifier mon profil {manga ? "manga" : ""}
          </h2>
          <button onClick={onClose} aria-label="Fermer" className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-card hover:text-ink">✕</button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-2">
          {/* Bannière + photo, comme sur le profil */}
          <div className="relative">
            <div
              className={`relative h-28 w-full overflow-hidden ${manga ? "rounded-lg border-2 border-ink" : "rounded-2xl"} bg-violet-soft`}
              style={shownBanner ? undefined : { background: manga ? "repeating-linear-gradient(135deg, color-mix(in srgb, var(--color-violet) 22%, var(--color-card)) 0 10px, var(--color-card) 10px 20px)" : "linear-gradient(135deg, color-mix(in srgb, var(--color-violet) 35%, var(--color-paper)), color-mix(in srgb, var(--color-violet) 12%, var(--color-paper)))" }}
            >
              {shownBanner && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={shownBanner} alt="" className="h-full w-full object-cover" />
              )}
              <div className="absolute bottom-2 right-2 flex gap-1.5">
                {banner && <button type="button" onClick={() => setBanner(null)} className={smallBtn}>Retirer</button>}
                <button type="button" disabled={busy === "banner"} onClick={() => bannerInput.current?.click()} className={smallBtn}>
                  {busy === "banner" ? "Envoi…" : shownBanner ? "Changer la bannière" : "Ajouter une bannière"}
                </button>
              </div>
            </div>
            <div className="-mt-10 flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => avatarInput.current?.click()}
                aria-label="Changer la photo de profil"
                className={`group relative h-20 w-20 overflow-hidden rounded-full bg-card ${manga ? "border-2 border-ink" : "ring-4 ring-paper"} transition-transform duration-[140ms] hover:scale-[1.04] active:scale-[0.97]`}
              >
                {shownAvatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={shownAvatar} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center font-serif text-2xl font-bold text-violet-deep">{(name[0] ?? "?").toUpperCase()}</span>
                )}
                <span className="absolute inset-0 flex items-center justify-center bg-ink/40 text-cream opacity-0 transition-opacity duration-[140ms] group-hover:opacity-100">
                  {busy === "avatar" ? "…" : (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" /><circle cx="12" cy="13" r="4" /></svg>
                  )}
                </span>
              </button>
              <div className="flex gap-1.5">
                <button type="button" onClick={() => avatarInput.current?.click()} className={smallBtn}>Changer la photo</button>
                {avatar && <button type="button" onClick={() => setAvatar(null)} className={smallBtn}>Retirer</button>}
              </div>
              {manga && !avatar && !banner && (
                <p className="text-center text-[11.5px] text-muted">Pour l&apos;instant, ton profil manga reprend la photo et la bannière du côté livres.</p>
              )}
            </div>
          </div>

          <input ref={avatarInput} type="file" accept="image/*" className="sr-only" onChange={pick("avatar")} />
          <input ref={bannerInput} type="file" accept="image/*" className="sr-only" onChange={pick("banner")} />

          <div className="mt-5 flex flex-col gap-4">
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wide text-muted">Ton pseudo</label>
              <input value={name} onChange={(e) => setName(e.target.value)} className={`mt-1.5 ${inputClass}`} placeholder="Ton pseudo" />
            </div>
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wide text-muted">Bio</label>
              <textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={3} maxLength={300} className={`mt-1.5 resize-none ${inputClass}`} placeholder="Tes goûts de lecture, ce que tu aimes en ce moment…" />
            </div>
            {error && <p className="rounded-xl border border-[#e7c7bd] bg-[#f6e7e1] px-3.5 py-2.5 text-xs font-medium text-danger">{error}</p>}
          </div>
        </div>

        <div className="flex shrink-0 gap-2 px-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-4">
          <button onClick={onClose} className="flex-1 rounded-2xl border border-line bg-card py-3 text-[14px] font-medium text-ink-2 transition-colors hover:text-ink">Annuler</button>
          <button
            onClick={save}
            disabled={busy !== null}
            className="flex-1 rounded-2xl bg-violet py-3 text-[14px] font-bold text-cream transition-[opacity,transform] duration-[140ms] hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
          >
            {busy === "save" ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </div>

      {crop && (
        <ImageCropper
          file={crop.file}
          aspect={crop.kind === "avatar" ? 1 : 3}
          shape={crop.kind === "avatar" ? "circle" : "rect"}
          outputWidth={crop.kind === "avatar" ? 512 : 1500}
          title={crop.kind === "avatar" ? "Recadre ta photo" : "Recadre ta bannière"}
          onCancel={() => setCrop(null)}
          onDone={onCropped}
        />
      )}
    </div>,
    document.body,
  );
}
