"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { Button } from "../../components/ui";
import { ALL_UNIVERSES, homeFor, type Universe } from "../../lib/universes";
import AuthScene from "../../components/AuthScene";
import { BOOK_PANEL } from "../../components/BookSheet";
import { updateGoal } from "../../lib/settings";
import { uploadProfileImage } from "../../lib/uploadImage";
import ImageCropper from "../../components/ImageCropper";

const OPTIONS: { key: Universe; label: string; desc: string }[] = [
  { key: "books", label: "Livres", desc: "Tes lectures, objectifs et ton club" },
  { key: "manga", label: "Manga", desc: "Ta mangathèque, tes chapitres, les sorties" },
];


const GOAL_BOOKS = [6, 12, 24, 36];
const GOAL_PAGES = [5000, 10000, 15000];
const fr = (n: number) => n.toLocaleString("fr-FR");

export default function BienvenuePage() {
  const router = useRouter();
  const [universes, setUniverses] = useState<Universe[]>(ALL_UNIVERSES);
  const [name, setName] = useState("");
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [booksGoal, setBooksGoal] = useState("");
  const [pagesGoal, setPagesGoal] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Pseudo proposé : celui déjà connu (inscription par e-mail) ou le nom du compte Google / Facebook
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const m = data.user?.user_metadata ?? {};
      // Compte Google / Facebook : on propose le nom du compte. Inscription par e-mail : champ vide, à choisir.
      setName(((m.full_name || m.name || "") as string).trim());
      const pic = (m.avatar_url || m.picture) as string | undefined;
      if (pic) setAvatar(pic);
      setReady(true);
    });
  }, []);

  const toggle = (u: Universe) =>
    setUniverses((cur) =>
      cur.includes(u) ? (cur.length > 1 ? cur.filter((x) => x !== u) : cur) : ALL_UNIVERSES.filter((x) => x === u || cur.includes(x)),
    );

  // Choix de la photo : on la recadre d'abord, puis on l'envoie
  const upload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) setCropFile(file);
  };

  const onCropped = async (blob: Blob) => {
    setCropFile(null);
    setUploading(true);
    setError(null);
    try {
      setAvatar(await uploadProfileImage(blob, "avatar.jpg"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Envoi de la photo impossible. Réessaie.");
    }
    setUploading(false);
  };

  const hasBooks = universes.includes("books");

  const submit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    const pseudo = name.trim();
    if (!pseudo) return setError("Ton pseudo est obligatoire.");
    setSaving(true);
    setError(null);

    const { data: auth } = await supabase.auth.getUser();
    const userId = auth.user?.id;
    const [metaRes, profileRes] = await Promise.all([
      supabase.auth.updateUser({ data: { display_name: pseudo, universes, onboarded: true } }),
      userId
        ? supabase.from("user_profiles").upsert({ id: userId, display_name: pseudo, ...(avatar ? { avatar_url: avatar } : {}) }, { onConflict: "id" })
        : Promise.resolve({ error: null }),
    ]);
    if (userId && universes.includes("books")) {
      const books = Number(booksGoal);
      const pages = Number(pagesGoal);
      await Promise.all([
        books > 0 ? updateGoal("reading_books_year", Math.round(books), userId) : null,
        pages > 0 ? updateGoal("reading_pages_year", Math.round(pages), userId) : null,
      ]).catch(() => {});
    }
    if (metaRes.error || profileRes.error) {
      setError("Enregistrement impossible pour le moment. Réessaie.");
      setSaving(false);
      return;
    }
    router.push(homeFor(universes));
    router.refresh();
  };

  return (
    <>
    <AuthScene chrome={false}>
      {(u) => (
        <form onSubmit={submit} className={`grid ${hasBooks ? "md:grid-cols-2" : "mx-auto max-w-md"} ${u === "manga" ? "manga-panel" : BOOK_PANEL}`}>
          <div className="flex flex-col gap-4 p-6 md:p-8">
            <div>
              <h2 className="font-serif text-2xl font-bold text-ink">Bienvenue sur Swena</h2>
              <p className="mt-1 text-[13px] leading-snug text-muted">Dernière étape : ton profil et ce que tu veux suivre.</p>
            </div>

            <div className="flex items-center gap-4">
              <label className="group relative flex h-20 w-20 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-line bg-paper text-muted transition-[transform,border-color] duration-[140ms] ease-[cubic-bezier(0.32,0.72,0,1)] hover:scale-[1.04] hover:border-violet/60 active:scale-[0.97]">
                {avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatar} alt="Ta photo" className="h-full w-full object-cover" />
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-7 w-7">
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                    <circle cx="12" cy="13" r="4" />
                  </svg>
                )}
                {uploading && <span className="absolute inset-0 flex items-center justify-center bg-paper/80 text-[11px] font-semibold text-ink">…</span>}
                <input type="file" accept="image/*" onChange={upload} disabled={uploading} className="sr-only" />
              </label>
              <div className="min-w-0 flex-1">
                <label className="text-[11px] font-semibold uppercase tracking-wide text-muted">Ton pseudo</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex : Léo_lit, Emma_B…"
                  className="mt-1.5 w-full rounded-xl border border-line bg-paper px-3.5 py-3 text-sm text-ink outline-none placeholder:text-muted focus:border-violet"
                />
                <p className="mt-1 text-[11px] text-muted">Obligatoire. Photo facultative, touche le cercle.</p>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-[11px] font-semibold uppercase tracking-wide text-muted">Tu veux suivre…</label>
              <div className="grid grid-cols-2 gap-2">
                {OPTIONS.map((o) => {
                  const on = universes.includes(o.key);
                  return (
                    <button
                      key={o.key}
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      onClick={() => toggle(o.key)}
                      className={`flex min-w-0 flex-col items-start gap-1 rounded-xl border-2 p-3 text-left transition-[transform,border-color,background-color] duration-[140ms] ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.97] ${
                        on ? "border-violet bg-violet-soft" : "border-line bg-paper hover:border-violet/40"
                      }`}
                    >
                      <span className="flex w-full items-center justify-between gap-2">
                        <span className="font-serif text-base font-bold text-ink">{o.label}</span>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-bold ${
                            on ? "border-violet bg-violet text-cream" : "border-line text-transparent"
                          }`}
                        >
                          ✓
                        </span>
                      </span>
                      <span className="text-[11px] leading-snug text-muted">{o.desc}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-muted">Tu pourras ajouter ou retirer un univers dans les paramètres.</p>
            </div>
          </div>

          {hasBooks && (
            <div className="flex flex-col gap-4 border-t border-line bg-violet-soft/60 p-6 md:rounded-r-[inherit] md:border-l md:border-t-0 md:p-8">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-violet-deep">Ton défi de l&apos;année</p>
                <h3 className="mt-1.5 font-serif text-[22px] font-bold leading-tight text-ink">Fixe-toi un objectif de lecture</h3>
                <p className="mt-1.5 text-[13px] leading-snug text-muted">
                  Chaque lecture compte : Swena suit ta progression pour toi, page après page, livre après livre.
                </p>
              </div>

              <div>
                <label className="text-[11px] font-semibold uppercase tracking-wide text-muted">Livres à lire cette année</label>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {GOAL_BOOKS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setBooksGoal(String(n))}
                      className={`rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-[transform,border-color,background-color] duration-[140ms] active:scale-[0.95] ${
                        Number(booksGoal) === n ? "border-violet bg-violet text-cream" : "border-line bg-paper text-ink-2 hover:border-violet/50"
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={booksGoal}
                    onChange={(e) => setBooksGoal(e.target.value)}
                    placeholder="Autre"
                    aria-label="Nombre de livres"
                    className="w-24 rounded-full border border-line bg-paper px-3.5 py-1.5 text-[13px] text-ink outline-none placeholder:text-muted focus:border-violet"
                  />
                </div>
                {Number(booksGoal) > 0 && (
                  <p className="mt-1.5 text-[11.5px] text-muted">
                    {Number(booksGoal) >= 12
                      ? `Environ ${Math.round((Number(booksGoal) / 12) * 10) / 10} livre${Number(booksGoal) >= 24 ? "s" : ""} par mois.`
                      : `Un livre tous les ${Math.round(12 / Number(booksGoal))} mois environ.`}
                  </p>
                )}
              </div>

              <div>
                <label className="text-[11px] font-semibold uppercase tracking-wide text-muted">Pages à lire cette année</label>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {GOAL_PAGES.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPagesGoal(String(n))}
                      className={`rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-[transform,border-color,background-color] duration-[140ms] active:scale-[0.95] ${
                        Number(pagesGoal) === n ? "border-violet bg-violet text-cream" : "border-line bg-paper text-ink-2 hover:border-violet/50"
                      }`}
                    >
                      {fr(n)}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={pagesGoal}
                    onChange={(e) => setPagesGoal(e.target.value)}
                    placeholder="Autre"
                    aria-label="Nombre de pages"
                    className="w-24 rounded-full border border-line bg-paper px-3.5 py-1.5 text-[13px] text-ink outline-none placeholder:text-muted focus:border-violet"
                  />
                </div>
                {Number(pagesGoal) > 0 && (
                  <p className="mt-1.5 text-[11.5px] text-muted">Soit environ {Math.max(1, Math.round(Number(pagesGoal) / 365))} pages par jour.</p>
                )}
              </div>

              <p className="text-[11px] text-muted">Facultatif : tu pourras les modifier ou les supprimer à tout moment dans Statistiques.</p>
            </div>
          )}

          <div className={`flex flex-col gap-3 border-t border-line p-6 md:px-8 ${hasBooks ? "md:col-span-2" : ""}`}>
            {error && (
              <p className="rounded-xl border border-[#e7c7bd] bg-[#f6e7e1] px-3.5 py-2.5 text-xs font-medium text-danger">{error}</p>
            )}
            <Button type="submit" disabled={saving || !ready} className="w-full">
              {saving ? "Enregistrement…" : "Commencer"}
            </Button>
          </div>
        </form>
      )}
    </AuthScene>
    {cropFile && (
      <ImageCropper file={cropFile} aspect={1} shape="circle" outputWidth={512} title="Recadre ta photo" onCancel={() => setCropFile(null)} onDone={onCropped} />
    )}
    </>
  );
}
