"use client";

import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { supabase } from "../lib/supabase";
import ImageCropper from "./ImageCropper";

/** À partir de cette ressemblance, on annonce la couverture comme trouvée. */
const LOOKS_LIKE = 0.62;

async function sendPhoto(photo: Blob, fields: Record<string, string>) {
  const { data } = await supabase.auth.getSession();
  const form = new FormData();
  form.append("photo", new File([photo], "couverture.jpg", { type: "image/jpeg" }));
  Object.entries(fields).forEach(([k, v]) => form.append(k, v));
  const res = await fetch("/api/books/cover-photo", { method: "POST", headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` }, body: form });
  if (!res.ok) throw new Error();
  return res.json();
}

interface Props {
  title: string;
  author: string;
  isbn?: string | null;
  /** Numéro de tome, quand le titre ne le dit pas. */
  tome?: number | null;
  currentCover?: string | null;
  onPick: (url: string) => void;
  onClose: () => void;
}

export default function CoverPickerModal({ title, author, isbn, tome, currentCover, onPick, onClose }: Props) {
  const [covers, setCovers] = useState<string[]>([]);
  const [others, setOthers] = useState<string[]>([]);
  const [showOthers, setShowOthers] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<Set<string>>(new Set());
  // Photo de son propre livre : on cherche la couverture la plus ressemblante
  const fileRef = useRef<HTMLInputElement>(null);
  const [toCrop, setToCrop] = useState<File | null>(null);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [matches, setMatches] = useState<string[] | null>(null);
  const [photoState, setPhotoState] = useState<"idle" | "searching" | "saving" | "error">("idle");
  const photoUrl = photo?.url;
  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl); }, [photoUrl]);

  const searchByPhoto = async (blob: Blob) => {
    setToCrop(null);
    setPhoto({ blob, url: URL.createObjectURL(blob) });
    setMatches(null);
    setPhotoState("searching");
    try {
      const data = (await sendPhoto(blob, { urls: JSON.stringify([...covers, ...others]) })) as { matches: { url: string; score: number }[] };
      setMatches(data.matches.filter((m) => m.score >= LOOKS_LIKE).slice(0, 3).map((m) => m.url));
      setPhotoState("idle");
    } catch { setPhotoState("error"); }
  };

  const keepPhoto = async () => {
    if (!photo) return;
    setPhotoState("saving");
    try {
      const { url } = (await sendPhoto(photo.blob, { save: "1" })) as { url: string };
      onPick(url);
      onClose();
    } catch { setPhotoState("error"); }
  };

  const markFailed = (url: string) =>
    setFailed((prev) => new Set([...prev, url]));

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setFailed(new Set());
      setShowOthers(false);
      try {
        const params = new URLSearchParams({ title, author, ...(isbn ? { isbn } : {}), ...(tome ? { tome: String(tome) } : {}) });
        const res = await fetch(`/api/books/covers?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          setCovers((data.covers as string[]) || []);
          setOthers((data.others as string[]) || []);
        }
      } catch { /* silent */ }
      setLoading(false);
    };
    load();
  }, [title, author, isbn, tome]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !toCrop && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose, toCrop]);

  // La couverture actuelle reste toujours proposée, en tête de liste.
  const current = currentCover?.trim() || null;
  const picked = showOthers ? [...covers, ...others] : covers;
  const allCovers = current ? [current, ...picked.filter((c) => c !== current)] : picked;
  const visibleCovers = allCovers.filter((url) => !failed.has(url));

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-ink/50 px-0 sm:items-center sm:px-4 [touch-action:none]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-paper shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 px-5 pt-5 pb-3">
          <div className="min-w-0">
            <h2 className="font-serif text-lg font-bold text-ink">Choisir une couverture</h2>
            <p className="truncate text-[11px] text-muted">{title}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line text-sm text-muted hover:bg-card"
          >
            ✕
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] [touch-action:pan-y]">
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setToCrop(f); }} />
          {!photo ? (
            <button type="button" disabled={loading} onClick={() => fileRef.current?.click()} className="mb-4 flex w-full items-center gap-3 rounded-2xl border border-violet/40 bg-violet-soft px-3.5 py-3 text-left disabled:opacity-50">
              <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0 text-violet-deep" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13.5" r="3.6" /></svg>
              <span className="min-w-0">
                <span className="block text-[13.5px] font-semibold text-ink">Photographier mon livre</span>
                <span className="block text-[12px] leading-snug text-ink-2">On cherche la couverture qui ressemble à la tienne.</span>
              </span>
            </button>
          ) : (
            <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-violet/40 bg-violet-soft p-3.5">
              <p role="status" className="text-[13px] font-semibold text-ink">
                {photoState === "searching" ? "On compare avec ta photo…"
                  : photoState === "saving" ? "Enregistrement de ta photo…"
                  : photoState === "error" ? "Ça n'a pas marché. Réessaie dans un instant."
                  : matches?.length ? "Est-ce la bonne ? Touche-la pour la choisir."
                  : "Aucune couverture trouvée ne ressemble à ta photo."}
              </p>
              <div className="flex gap-2.5">
                <div className="w-[22%] shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.url} alt="Ta photo" className="aspect-[2/3] w-full rounded-lg object-cover" />
                  <p className="mt-1 text-center text-[11px] text-ink-2">Ta photo</p>
                </div>
                {photoState !== "searching" && matches?.map((url) => (
                  <button key={url} type="button" onClick={() => { onPick(url); onClose(); }} className="w-[22%] shrink-0 self-start overflow-hidden rounded-lg ring-2 ring-violet" aria-label="Choisir cette couverture">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="" className="aspect-[2/3] w-full object-cover" />
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={keepPhoto} disabled={photoState === "searching" || photoState === "saving"} className="min-h-10 rounded-full bg-violet px-4 text-[12.5px] font-semibold text-white disabled:opacity-40">Utiliser ma photo</button>
                <button type="button" onClick={() => fileRef.current?.click()} disabled={photoState === "saving"} className="min-h-10 rounded-full border border-line bg-card px-4 text-[12.5px] font-semibold text-ink-2">Reprendre une photo</button>
              </div>
            </div>
          )}
          {loading ? (
            <div className="flex h-48 items-center justify-center text-xs font-medium text-muted">
              Chargement des couvertures…
            </div>
          ) : visibleCovers.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center gap-2 text-center text-xs font-medium text-muted">
              <span className="text-2xl">📚</span>
              Aucune couverture trouvée pour ce livre.
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
              {visibleCovers.map((url, i) => {
                const isCurrent = current === url;
                return (
                  <button
                    key={`${url}-${i}`}
                    onClick={() => { onPick(url); onClose(); }}
                    className={`relative overflow-hidden rounded-xl border-2 transition-all ${
                      isCurrent ? "border-violet shadow-md" : "border-transparent hover:border-violet/50"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt=""
                      className="aspect-[2/3] w-full object-cover"
                      loading="lazy"
                      onError={() => markFailed(url)}
                      onLoad={(e) => {
                        const img = e.currentTarget;
                        if (img.naturalWidth < 50 || img.naturalHeight < 60) markFailed(url);
                      }}
                    />
                    {isCurrent && (
                      <span className="absolute left-1 top-1 rounded-md bg-violet px-1.5 py-0.5 text-[9px] font-semibold text-cream shadow">
                        Actuelle
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
          {!loading && !showOthers && others.length > 0 && (
            <button type="button" onClick={() => setShowOthers(true)} className="mt-4 w-full rounded-full border border-line py-2 text-[12.5px] font-semibold text-ink-2 hover:border-violet hover:text-violet-deep">
              Voir plus de résultats (moins précis)
            </button>
          )}
        </div>
      </div>
      {toCrop && (
        <div onClick={(e) => e.stopPropagation()}>
          <ImageCropper file={toCrop} aspect={2 / 3} shape="rect" title="Cadre la couverture" outputWidth={800} onCancel={() => setToCrop(null)} onDone={searchByPhoto} />
        </div>
      )}
    </div>,
    document.body,
  );
}
