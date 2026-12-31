"use client";

import { completedBookLogs } from "../lib/spreadPages";
import ReadWhen, { defaultWhen, type When } from "./ReadWhen";
import { todayISO } from "../lib/books";
import { useState, useEffect } from "react";
import { canonicalBook } from "@/lib/canonicalBook";
import { titleLike } from "@/lib/bookMatch";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth-context";
import { Modal, Button, FieldLabel, inputClass } from "./ui";
import CoverPickerModal from "./CoverPickerModal";
import { tagBookSeries } from "../lib/seriesTag";
import BookSupportFields, { type ReadFormat } from "./BookSupportFields";

export interface BookRef {
  title: string;
  author: string;
  pages: number;
  cover_url?: string | null;
  genre?: string | null;
  published_year?: number | null;
  series?: string | null;
  series_number?: number | null;
  summary?: string | null;
}

type Status = "to-read" | "reading" | "completed";

const STATUS_OPTIONS: { value: Status; label: string }[] = [
  { value: "to-read", label: "Envie de lire" },
  { value: "reading", label: "En cours" },
  { value: "completed", label: "Terminé ✓" },
];

export default function AddToLibraryModal({
  open,
  onClose,
  book,
  onAdded,
}: {
  open: boolean;
  onClose: () => void;
  book: BookRef | null;
  onAdded: (msg: string) => void;
}) {
  const { user } = useAuth();
  const [status, setStatus] = useState<Status>("to-read");
  const [readFormat, setReadFormat] = useState<ReadFormat | null>(null);
  const [ownedPaper, setOwnedPaper] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [pages, setPages] = useState("");
  const [currentPage, setCurrentPage] = useState("");
  const [readWhen, setReadWhen] = useState<When | null>(null);
  // Unité de saisie de la progression — purement présentationnelle : la page
  // atteinte est toujours convertie et stockée en pages (progress).
  const [progressMode, setProgressMode] = useState<"pages" | "percent">("pages");
  const [rating, setRating] = useState(0);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [showCoverPicker, setShowCoverPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && book) {
      setStatus("to-read");
      setStartDate("");
      setEndDate("");
      setPages(book.pages ? String(book.pages) : "");
      setCurrentPage(""); setReadWhen(null);
      setProgressMode("pages");
      setRating(0); setReadFormat(null); setOwnedPaper(false);
      setCoverUrl(book.cover_url ?? null);
      setShowCoverPicker(false);
      setError(null);
    }
  }, [open, book]);

  if (!book) return null;

  // Pages totales effectives : le champ saisi, sinon celles déjà connues du livre.
  const effectivePages = Number(pages) || book.pages || 0;
  const pagesSoFar = !currentPage || effectivePages <= 0 ? 0 : progressMode === "percent" ? Math.round((Math.min(Number(currentPage), 100) / 100) * effectivePages) : Math.min(Number(currentPage), effectivePages);

  const handleSave = async () => {
    if (!user) return;

    const n = Number(pages) || book.pages || 0;

    if (status === "reading" && progressMode === "percent" && n <= 0) {
      setError("Renseigne le nombre de pages total pour utiliser le pourcentage.");
      return;
    }

    setSaving(true);
    setError(null);

    const canon = await canonicalBook(book.title, book.author);

    const { data: existing } = await supabase
      .from("books")
      .select("id")
      .eq("user_id", user.id)
      .ilike("title", titleLike(canon.title))
      .limit(1);

    if (existing && existing.length > 0) {
      setError("Ce livre est déjà dans ta bibliothèque.");
      setSaving(false);
      return;
    }

    // La page atteinte est toujours stockée en pages, même saisie en %.
    const currentAsPages = currentPage
      ? progressMode === "percent"
        ? Math.round((Math.min(Number(currentPage), 100) / 100) * n)
        : Math.min(Number(currentPage), n)
      : 0;

    const bookData: Record<string, unknown> = {
      title: canon.title,
      author: canon.author ?? book.author,
      pages: n,
      progress: status === "completed" ? n : currentAsPages,
      progress_mode: progressMode,
      status,
      cover_url: coverUrl ?? null,
      genre: book.genre ?? null,
      published_year: book.published_year ?? null,
      series: book.series ?? null,
      series_number: book.series_number ?? null,
      summary: book.summary ?? null,
      rating: rating || 0,
      user_id: user.id,
    };

    if (readFormat) bookData.read_format = readFormat;
    if (ownedPaper) bookData.owned_physical = true;
    if (status === "reading" && startDate) bookData.date_started = startDate;
    if (status === "completed") {
      if (startDate) bookData.date_started = startDate;
      if (endDate) bookData.date_read = endDate;
    }

    const { data: inserted, error: err } = await supabase
      .from("books")
      .insert(bookData)
      .select("id")
      .single();

    if (err || !inserted) {
      setError(err?.message ?? "Erreur lors de l'ajout.");
      setSaving(false);
      return;
    }
    if (!book.series) void tagBookSeries(inserted.id, book.title, book.author);

    // Pages déjà lues le jour de l'ajout : une vraie session, sinon elles manquent aux stats et au classement
    if (status === "reading" && currentAsPages > 0 && (readWhen ?? defaultWhen(currentAsPages, startDate)) === "today") {
      await supabase.from("reading_logs").insert({ book_id: inserted.id, date: todayISO(), pages_read: currentAsPages, end_page: currentAsPages, user_id: user.id });
    }

    if (status === "completed" && endDate && n > 0) {
      await supabase.from("reading_logs").insert(
        completedBookLogs({ bookId: inserted.id, userId: user.id, startDate, endDate, pages: n })
      );
    }

    setSaving(false);
    const msgs: Record<Status, string> = {
      "to-read": `« ${book.title} » ajouté à ta liste de souhaits.`,
      "reading": `« ${book.title} » ajouté à tes lectures en cours.`,
      "completed": `« ${book.title} » marqué comme terminé dans ta bibliothèque.`,
    };
    onAdded(msgs[status]);
    onClose();
  };

  const btnLabel = saving
    ? "Ajout…"
    : status === "to-read"
      ? "Ajouter à ma liste"
      : status === "completed"
        ? "Marquer comme terminé"
        : "Commencer la lecture";

  return (
    <>
      <Modal open={open} onClose={onClose} title="Ajouter à ma bibliothèque">
        <div className="flex flex-col gap-4">
          {/* Aperçu du livre + bouton changer couverture */}
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3">
            {coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={coverUrl}
                alt={book.title}
                className="h-16 w-11 shrink-0 rounded-lg object-cover shadow-sm"
              />
            ) : (
              <div className="flex h-16 w-11 shrink-0 items-center justify-center rounded-lg bg-violet/10 text-2xl">
                📚
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="font-serif text-[15px] font-medium text-ink">{book.title}</p>
              <p className="text-xs text-muted">{book.author}</p>
            </div>
            <button
              type="button"
              onClick={() => setShowCoverPicker(true)}
              className="shrink-0 rounded-xl border border-line bg-paper px-2.5 py-1.5 text-[10.5px] font-medium text-muted hover:border-violet/40 hover:text-violet-deep"
            >
              Couverture
            </button>
          </div>

          <BookSupportFields format={readFormat} onFormat={setReadFormat} owned={ownedPaper} onOwned={setOwnedPaper} />

          {/* Statut */}
          <div>
            <FieldLabel>Statut</FieldLabel>
            <div className="flex gap-2">
              {STATUS_OPTIONS.map((s) => (
                <button
                  key={s.value}
                  onClick={() => setStatus(s.value)}
                  className={`flex-1 rounded-xl border py-2.5 text-xs font-semibold transition-colors ${
                    status === s.value
                      ? "border-violet bg-violet-soft text-violet-deep"
                      : "border-line bg-card text-muted hover:border-violet/40"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Note (pour Terminé) */}
          {status === "completed" && (
            <div>
              <FieldLabel>Note (optionnel)</FieldLabel>
              <div className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setRating(rating === s ? 0 : s)}
                    className="p-1 text-2xl leading-none"
                  >
                    <span style={{ color: s <= rating ? "#c9a227" : "#dad2c2" }}>★</span>
                  </button>
                ))}
                {rating > 0 && (
                  <span className="ml-1 text-xs text-muted">{rating}/5</span>
                )}
              </div>
            </div>
          )}

          {/* Pages (optionnel pour non-wishlist) */}
          {status !== "to-read" && (
            <div>
              <FieldLabel>Pages de ton édition (optionnel)</FieldLabel>
              <input
                type="number"
                min={1}
                value={pages}
                onChange={(e) => setPages(e.target.value)}
                placeholder={book.pages ? String(book.pages) : "Ex : 320"}
                className={inputClass}
              />
            </div>
          )}

          {/* Page actuelle — uniquement "En cours" */}
          {status === "reading" && (
            <div>
              <div className="flex items-center justify-between">
                <FieldLabel>{progressMode === "percent" ? "Avancement actuel (optionnel)" : "Page actuelle (optionnel)"}</FieldLabel>
                <div className="flex overflow-hidden rounded-full border border-line text-[11px] font-semibold">
                  {(["pages", "percent"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => { setProgressMode(m); setCurrentPage(""); setReadWhen(null); }}
                      className={`min-h-[34px] px-3.5 py-2 transition-colors active:opacity-80 ${
                        progressMode === m ? "bg-violet text-cream" : "bg-card text-muted"
                      }`}
                    >
                      {m === "pages" ? "Pages" : "%"}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={progressMode === "percent" ? 100 : undefined}
                  value={currentPage}
                  onChange={(e) => setCurrentPage(e.target.value)}
                  placeholder={progressMode === "percent" ? "ex. 40" : "ex. 47"}
                  className={inputClass}
                />
                {progressMode === "percent" && <span className="text-sm font-medium text-muted">%</span>}
              </div>
              {progressMode === "percent" && effectivePages <= 0 ? (
                <p className="mt-1.5 text-[11px] font-medium text-danger">
                  Renseigne le nombre de pages total ci-dessus pour utiliser le pourcentage.
                </p>
              ) : progressMode === "percent" && currentPage && effectivePages > 0 ? (
                <p className="mt-1.5 text-[11px] text-muted">
                  ≈ {Math.round((Math.min(Number(currentPage), 100) / 100) * effectivePages)} / {effectivePages} pages
                </p>
              ) : null}
            </div>
          )}

          {/* Date de début */}
          {(status === "reading" || status === "completed") && (
            <div>
              <FieldLabel>Date de début (optionnel)</FieldLabel>
              <input
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={(e) => setStartDate(e.target.value)}
                className={inputClass}
              />
            </div>
          )}

          {status === "reading" && <ReadWhen pages={pagesSoFar} value={readWhen ?? defaultWhen(pagesSoFar, startDate)} onChange={setReadWhen} />}

          {/* Date de fin */}
          {status === "completed" && (
            <div>
              <FieldLabel>Date de fin (optionnel)</FieldLabel>
              <input
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
                className={inputClass}
              />
            </div>
          )}

          {error && <p className="text-xs font-medium text-danger">{error}</p>}

          <Button onClick={handleSave} disabled={saving} className="w-full">
            {btnLabel}
          </Button>
        </div>
      </Modal>

      {open && showCoverPicker && (
        <CoverPickerModal
          title={book.title}
          author={book.author}
          currentCover={coverUrl}
          onPick={(url) => setCoverUrl(url)}
          onClose={() => setShowCoverPicker(false)}
        />
      )}
    </>
  );
}
