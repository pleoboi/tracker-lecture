"use client";

import { useState, useEffect, useRef } from "react";
import RichTextEditor from "./RichTextEditor";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth-context";
import type { Book } from "../lib/types";
import { todayISO, pct, shiftDateISO } from "../lib/books";
import { Modal, Button, FieldLabel, inputClass, Cover } from "./ui";
import { compressImage } from "../lib/image";
import { SPREAD_RELIABLE_DAYS, SPREAD_THRESHOLD, daysBetween, spreadPages } from "../lib/spreadPages";
import QuizModal from "./QuizModal";
import VisibilityToggle from "./VisibilityToggle";
import QuoteComposer from "./QuoteComposer";
import ShareBookModal from "./ShareBookModal";
import BookRecap from "./BookRecap";
import type { ShareCardInput } from "../lib/shareCard";
import type { QuizQuestion, QuizResult } from "../lib/quiz";

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

function shortDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
}

function dateBarLabel(iso: string) {
  const today = todayISO();
  if (iso === today) return "Aujourd'hui";
  if (iso === shiftDateISO(today, -1)) return "Hier";
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const sameYear = y === new Date().getFullYear();
  return dt.toLocaleDateString("fr-FR", sameYear ? { day: "numeric", month: "long" } : { day: "numeric", month: "long", year: "numeric" });
}

// ── Barre de date avec navigation jour par jour ──────────────────────────────
function DateNavBar({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const isToday = value >= todayISO();

  return (
    <div className="flex items-center gap-1 rounded-xl border border-line bg-input px-1.5 py-1.5">
      <button
        type="button"
        onClick={() => onChange(shiftDateISO(value, -1))}
        aria-label="Jour précédent"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-lg text-muted transition-colors hover:bg-violet-soft hover:text-violet-deep"
      >
        ‹
      </button>
      <div className="relative min-w-0 flex-1">
        <div className="pointer-events-none flex items-center justify-center py-1.5 text-sm font-semibold text-ink">
          {dateBarLabel(value)}
        </div>
        <input
          ref={inputRef}
          type="date"
          value={value}
          max={todayISO()}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          aria-label="Choisir une date"
        />
      </div>
      <button
        type="button"
        onClick={() => onChange(shiftDateISO(value, 1))}
        disabled={isToday}
        aria-label="Jour suivant"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-lg text-muted transition-colors hover:bg-violet-soft hover:text-violet-deep disabled:opacity-30 disabled:hover:bg-transparent"
      >
        ›
      </button>
    </div>
  );
}

// Étoiles avec remplissage continu (overlay clip)
function StarFill({ value }: { value: number }) {
  const pct = Math.min(100, Math.max(0, (value / 5) * 100));
  return (
    <div className="relative inline-flex text-[28px] leading-none tracking-[2px]">
      <span className="text-line dark:text-line">★★★★★</span>
      <span
        className="absolute inset-0 overflow-hidden text-gold"
        style={{ width: `${pct}%` }}
      >
        ★★★★★
      </span>
    </div>
  );
}

// ── Notation glissante demi-étoile ───────────────────────────────────────────
function SessionStarRating({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [hovered, setHovered] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const startVal = useRef(0);

  const calcVal = (clientX: number) => {
    if (!containerRef.current) return 0;
    const rect = containerRef.current.getBoundingClientRect();
    const relX = Math.max(0, Math.min(rect.width - 1, clientX - rect.left));
    return Math.max(0.5, Math.min(5, Math.round(((relX / rect.width) * 5) * 2) / 2));
  };

  const onPointerDown = (e: React.PointerEvent) => {
    dragging.current = true;
    startVal.current = value;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const v = calcVal(e.clientX);
    setHovered(v);
    onChange(v);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const v = calcVal(e.clientX);
    setHovered(v);
    if (dragging.current) onChange(v);
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!dragging.current) return;
    dragging.current = false;
    const v = calcVal(e.clientX);
    onChange(startVal.current === v ? 0 : v);
    setHovered(0);
  };

  const onPointerLeave = () => {
    if (!dragging.current) setHovered(0);
  };

  const display = hovered || value;

  return (
    <div className="flex flex-col items-center gap-2 py-2">
      <p className="min-h-[18px] text-[13px] font-semibold text-muted transition-all">
        {display > 0 ? display.toFixed(1).replace(".", ",") + " / 5" : "Comment était ce passage ?"}
      </p>
      <div
        ref={containerRef}
        className="flex cursor-pointer gap-2 py-1"
        style={{ touchAction: "none", userSelect: "none" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerLeave}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const full = display >= star;
          const half = !full && display >= star - 0.5;
          return (
            <span key={star} className="relative text-[40px] leading-none">
              <span style={{ color: "var(--color-line, #3a3a5c)" }}>★</span>
              {(full || half) && (
                <span
                  className="absolute inset-0 overflow-hidden"
                  style={{ color: "#c9a227", width: full ? "100%" : "50%" }}
                >
                  ★
                </span>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}

interface CompletionStats {
  startDate: string | null;
  endDate: string;
}

export default function LogReadingModal({
  open,
  onClose,
  books,
  defaultBookId,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  books: Book[];
  defaultBookId?: number;
  onSaved: (message: string) => void;
}) {
  const { user } = useAuth();

  // ── Step "log" ──
  const [step, setStep] = useState<"log" | "complete">("log");
  const [quizFlow, setQuizFlow] = useState<{ quiz: QuizQuestion; completed: boolean; bookId: number } | null>(null);
  const [bookId, setBookId] = useState<string>("");
  const [date, setDate] = useState(todayISO());
  const [endPage, setEndPage] = useState("");
  const [sessionNotes, setSessionNotes] = useState("");
  const [sessionPublic, setSessionPublic] = useState(true);
  const [sessionPhotoUrl, setSessionPhotoUrl] = useState("");
  const [sessionRating, setSessionRating] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [quotesAdded, setQuotesAdded] = useState(0);
  // Gros saut de pages d'un coup : on demande sur combien de jours elles ont été lues
  const [spreadAsk, setSpreadAsk] = useState(false);
  const [spreadFrom, setSpreadFrom] = useState("");
  // « J'ai lu quelques pages » (séance par séance) ou « J'ai fini le livre » (tout d'un coup, sans suivi jour par jour)
  const [mode, setMode] = useState<"pages" | "finish">("pages");
  // Lendemain de la dernière séance notée : les pages restantes ne sont réparties qu'à partir de là
  const [afterLastLog, setAfterLastLog] = useState<string | null>(null);

  // ── Step "complete" ──
  const [completionStats, setCompletionStats] = useState<CompletionStats | null>(null);
  const [reviewText, setReviewText] = useState("");
  const [reviewRating, setReviewRating] = useState(0);
  const [shareCard, setShareCard] = useState<ShareCardInput | null>(null);

  useEffect(() => {
    if (open) {
      setStep("log");
      setBookId(String(defaultBookId ?? books[0]?.id ?? ""));
      setDate(todayISO());
      setEndPage("");
      setSessionNotes("");
      setSessionPhotoUrl("");
      setSessionRating(0);
      setError(null);
      setPhotoUploading(false);
      setQuoteOpen(false);
      setQuotesAdded(0);
      setSpreadAsk(false);
      setMode("pages");
      setCompletionStats(null);
      setReviewText("");
      setReviewRating(0);
    }
  }, [open, defaultBookId, books]);

  // Sans livre explicitement imposé (defaultBookId), on présélectionne
  // naturellement le dernier livre sur lequel une session a été loggée.
  useEffect(() => {
    if (!open || defaultBookId || !user || books.length <= 1) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("reading_logs")
        .select("book_id, created_at")
        .eq("user_id", user.id)
        .in("book_id", books.map((b) => b.id))
        .order("created_at", { ascending: false })
        .limit(1);
      const lastBookId = data?.[0]?.book_id;
      if (!cancelled && lastBookId != null) setBookId(String(lastBookId));
    })();
    return () => { cancelled = true; };
  }, [open, defaultBookId, books, user]);

  const book = books.find((b) => String(b.id) === bookId);

  // Saisie en pages (par défaut) ou en pourcentage selon la préférence du
  // livre — la page atteinte reste toujours ce qui est stocké/comparé.
  const isPercentMode = book?.progress_mode === "percent";
  const rawValue = endPage !== "" ? Number(endPage) : NaN;
  const validNumber =
    endPage !== "" && !isNaN(rawValue) && (!isPercentMode || (rawValue >= 0 && rawValue <= 100));
  const target = book && validNumber
    ? (isPercentMode ? Math.round((rawValue / 100) * book.pages) : rawValue)
    : 0;
  const diff = book && validNumber ? target - book.progress : 0;
  // Fin de livre : les pages restantes partent du lendemain du dernier jour noté (jamais avant le début choisi)
  const finishStart = spreadFrom || date;
  const finishFrom = afterLastLog && afterLastLog > finishStart ? afterLastLog : finishStart;
  // Dernière séance la veille ou le jour même : finir le livre revient à noter la dernière page.
  // C'est une vraie séance, qui compte comme les autres (activité, champion du jour)
  const finishIsSession = !!book && book.progress > 0 && !!afterLastLog && afterLastLog >= date && afterLastLog <= shiftDateISO(date, 1);

  // Passage en « J'ai fini le livre » : dernière page, et date de début = celle déjà enregistrée pour le livre
  const chooseFinish = async () => {
    if (!book || !user) return;
    setMode("finish");
    setAfterLastLog(null);
    try { localStorage.setItem("swena:log-mode", "finish"); } catch {}
    setEndPage(String(isPercentMode ? 100 : book.pages));
    if (book.date_started) setSpreadFrom(book.date_started <= date ? book.date_started : date);
    const { data: last } = await supabase
      .from("reading_logs")
      .select("date")
      .eq("book_id", book.id)
      .eq("user_id", user.id)
      .order("date", { ascending: false })
      .limit(1);
    const lastDate = last?.[0]?.date as string | undefined;
    setAfterLastLog(lastDate ? shiftDateISO(lastDate, 1) : null);
    // Pas de date de début sur le livre : celle de la première séance notée
    const { data: first } = book.date_started || !lastDate ? { data: null } : await supabase
      .from("reading_logs")
      .select("date")
      .eq("book_id", book.id)
      .eq("user_id", user.id)
      .order("date", { ascending: true })
      .limit(1);
    const def = book.date_started ?? (first?.[0]?.date as string | undefined) ?? date;
    setSpreadFrom(def <= date ? def : date);
  };
  const chooseLog = () => {
    setMode("pages"); setEndPage("");
    try { localStorage.setItem("swena:log-mode", "pages"); } catch {}
  };

  // Celui qui ne note que ses fins de livre retrouve directement « J'ai fini le livre »
  const restoredFor = useRef<string | null>(null);
  useEffect(() => {
    if (!open || !book || restoredFor.current === bookId) return;
    restoredFor.current = bookId;
    let pref: string | null = null;
    try { pref = localStorage.getItem("swena:log-mode"); } catch {}
    if (pref === "finish") void chooseFinish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, bookId, book]);
  useEffect(() => { if (!open) restoredFor.current = null; }, [open]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const original = e.target.files?.[0];
    if (!original || !user) return;
    setPhotoUploading(true);
    await fetch("/api/storage/setup", { method: "POST" }).catch(() => null);
    // Compression / redimensionnement côté client avant envoi (WebP si supporté).
    const file = await compressImage(original);
    const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const path = `${user.id}/${Date.now()}.${ext}`;
    const { data, error: upErr } = await supabase.storage
      .from("session-photos")
      .upload(path, file, { upsert: false, contentType: file.type, cacheControl: "31536000" });
    if (!upErr && data) {
      const { data: { publicUrl } } = supabase.storage
        .from("session-photos")
        .getPublicUrl(data.path);
      setSessionPhotoUrl(publicUrl);
    } else {
      setError(
        upErr?.message?.includes("bucket")
          ? "Le bucket 'session-photos' n'existe pas encore."
          : `Upload échoué : ${upErr?.message ?? "erreur inconnue"}`
      );
    }
    setPhotoUploading(false);
  };

  const handleSave = async (saveMode?: "single" | "spread") => {
    if (!book || !validNumber || !user) return;
    const finishing = mode === "finish";
    // Livre fini d'un coup : pages réparties (estimées) entre la date de début et la date de fin
    // Les jours déjà notés ne reçoivent pas de pages en plus
    const from = finishing ? finishFrom : spreadFrom;
    if (finishing && !saveMode) saveMode = !finishIsSession && from && from < date ? "spread" : "single";
    if (target < 0 || target > book.pages) {
      setError(`Page d'arrêt invalide (0 à ${book.pages}).`);
      return;
    }
    // Beaucoup de pages d'un coup : on propose de les étaler sur les jours de lecture (sinon le champion du jour est faussé)
    if (!saveMode && diff >= SPREAD_THRESHOLD && !finishing) {
      const { data: last } = await supabase
        .from("reading_logs")
        .select("date")
        .eq("book_id", book.id)
        .eq("user_id", user.id)
        .order("date", { ascending: false })
        .limit(1);
      const lastDate = last?.[0]?.date as string | undefined;
      const def = lastDate
        ? shiftDateISO(lastDate, 1)
        : book.date_started ?? shiftDateISO(date, -6);
      // Dernier ajout hier ou aujourd'hui : on propose quand même, avec quelques jours en arrière
      setSpreadFrom(def < date ? def : shiftDateISO(date, -6));
      setSpreadAsk(true);
      return;
    }
    setSaving(true);
    setError(null);

    const completed = target === book.pages;
    // On enregistre un log dès qu'il y a une progression OU une note / photo de session,
    // sinon une note prise sans avancer dans les pages (diff === 0) serait perdue.
    const hasSessionExtras = !!sessionNotes.trim() || !!sessionPhotoUrl.trim();
    if (saveMode === "spread" && diff > 0 && from && from < date) {
      const days = daysBetween(from, date);
      const parts = spreadPages(diff, days.length);
      let cum = book.progress;
      const rows = days.map((d, i) => {
        cum += parts[i];
        const isLast = i === days.length - 1;
        return {
          book_id: book.id,
          date: d,
          pages_read: parts[i],
          end_page: isLast ? target : cum,
          user_id: user.id,
          // Fin de livre notée d'un coup : toujours estimée (jamais champion du jour)
          estimated: finishing || days.length > SPREAD_RELIABLE_DAYS,
          // notes et photo de la session restent sur le dernier jour
          session_notes: isLast ? sessionNotes.trim() || null : null,
          session_photo_url: isLast ? sessionPhotoUrl.trim() || null : null,
          ...(sessionPublic ? {} : { session_private: true }),
        };
      }).filter((r) => r.pages_read > 0 || r.session_notes || r.session_photo_url);
      await supabase.from("reading_logs").insert(rows);
    } else if (diff > 0 || hasSessionExtras) {
      await supabase.from("reading_logs").insert({
        book_id: book.id,
        date,
        pages_read: diff > 0 ? diff : 0,
        end_page: target,
        user_id: user.id,
        session_notes: sessionNotes.trim() || null,
        session_photo_url: sessionPhotoUrl.trim() || null,
        // Fin de livre notée d'un coup : ne compte pas pour le champion du jour, sauf si on suivait sa lecture
        ...(finishing && !finishIsSession ? { estimated: true } : {}),
        // Colonne ajoutée par la migration v47 : envoyée seulement quand la session est privée
        ...(sessionPublic ? {} : { session_private: true }),
      });
    }
    if (sessionRating > 0) {
      await supabase.from("book_ratings_history").insert({
        user_id: user.id,
        book_id: book.id,
        rating: sessionRating,
        page_at: target,
      });
    }
    await supabase
      .from("books")
      .update({
        progress: target,
        status: completed ? "completed" : "reading",
        ...(completed ? { date_read: date } : {}),
        // Date de début choisie sur l'écran de fin : elle devient celle du livre
        ...(finishing && spreadFrom && spreadFrom !== book.date_started ? { date_started: spreadFrom } : {}),
      })
      .eq("id", book.id);

    // Palier de lecture franchi (50 / 100 %) : une question avant de continuer.
    if (diff > 0) {
      try {
        const res = await fetch(`/api/quiz?bookId=${book.id}&from=${book.progress}&to=${target}`);
        const data = (await res.json()) as { quiz: QuizQuestion | null };
        if (data.quiz) {
          setSaving(false);
          setQuizFlow({ quiz: data.quiz, completed, bookId: book.id });
          return;
        }
      } catch {}
    }
    await finishSave(completed);
  };

  // Fin de l'enregistrement : écran de fin de livre ou fermeture avec message.
  const finishSave = async (completed: boolean) => {
    if (!book || !user) return;
    const hasSessionExtras = !!sessionNotes.trim() || !!sessionPhotoUrl.trim();
    if (completed) {
      // Récupère la date du premier log pour calculer les KPIs
      // (relecture : on part du début de cette lecture, pas de la précédente)
      const { data: past } = await supabase.from("book_read_sessions").select("id").eq("book_id", book.id).eq("user_id", user.id).limit(1);
      const { data: firstLog } = await supabase
        .from("reading_logs")
        .select("date")
        .eq("book_id", book.id)
        .eq("user_id", user.id)
        .gte("date", (past?.length && book.date_started) || "1900-01-01")
        .order("date", { ascending: true })
        .limit(1);

      // Fin de livre : la date « Commencé le » compte si elle est plus ancienne que la première session
      const startDate = [firstLog?.[0]?.date as string | undefined, mode === "finish" ? spreadFrom : undefined]
        .filter((d): d is string => !!d).sort()[0] ?? null;
      const endDate = date;
      setCompletionStats({ startDate, endDate });
      setReviewRating(0);
      setReviewText("");
      setSaving(false);
      setStep("complete");
      return;
    }

    setSaving(false);
    // Vérifie les badges après chaque session (pas seulement à la fin d'un livre).
    triggerBadgeCheck(user.id);
    onSaved(
      diff < 0
        ? `Correction : retour page ${target}.`
        : diff > 0
          ? `Session enregistrée : +${diff} pages.`
          : hasSessionExtras
            ? "Note de session enregistrée."
            : "Aucune modification."
    );
    onClose();
  };

  const triggerBadgeCheck = (userId: string) => {
    fetch("/api/badges/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    })
      .then((r) => r.json())
      .then((data: { awarded?: { id: string }[] }) => {
        if (data.awarded?.length) {
          window.dispatchEvent(new CustomEvent("swena:badges-awarded", { detail: data.awarded }));
        }
      })
      .catch(() => {});
  };

  const submitReview = async () => {
    if (!book || !user) return;
    setSaving(true);
    const upd: Record<string, unknown> = {};
    if (reviewRating > 0) upd.rating = reviewRating;
    if (reviewText.trim()) upd.notes = reviewText.trim();
    if (Object.keys(upd).length > 0) {
      await supabase.from("books").update(upd).eq("id", book.id);
    }
    setSaving(false);
    triggerBadgeCheck(user.id);
    onSaved(`« ${book.title} » terminé — bravo !`);
    onClose();
  };

  // Partage en story : sticker avec la note en cours de saisie (arrondie à la demi-étoile)
  const openShare = async () => {
    if (!book || !user) return;
    const { data: prof } = await supabase.from("user_profiles").select("display_name, avatar_url").eq("id", user.id).single();
    setShareCard({
      title: book.title, author: book.author ?? "", coverUrl: book.cover_url ?? null,
      rating: Math.round(reviewRating * 2) / 2, avatarUrl: prof?.avatar_url ?? null, name: prof?.display_name ?? "",
    });
  };

  const skipReview = () => {
    if (user) triggerBadgeCheck(user.id);
    onSaved(`« ${book?.title} » terminé, bravo !`);
    onClose();
  };

  // ── Render : sur combien de jours ces pages ont-elles été lues ? ─────────
  if (spreadAsk && book) {
    const nDays = spreadFrom && spreadFrom < date ? daysBetween(spreadFrom, date).length : 1;
    return (
      <Modal
        open={open}
        onClose={() => setSpreadAsk(false)}
        title="Noter ma lecture"
        footer={
          <div className="flex flex-col gap-2">
            <Button onClick={() => { setSpreadAsk(false); void handleSave("spread"); }} disabled={saving || nDays < 2} className="w-full">
              Répartir sur {nDays} jours
            </Button>
            <Button variant="ghost" onClick={() => { setSpreadAsk(false); void handleSave("single"); }} disabled={saving} className="w-full">
              Tout lu aujourd&apos;hui
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <div>
            <p className="font-serif text-lg font-medium text-ink">+{diff} pages d&apos;un coup</p>
            <p className="mt-1 text-sm leading-relaxed text-ink-2">
              Tu les as lues en une seule journée, ou sur plusieurs jours ? Si c&apos;est sur plusieurs, on les répartit
              pour que tes statistiques restent justes.
            </p>
          </div>
          <div>
            <FieldLabel>Lu depuis le</FieldLabel>
            <input
              type="date"
              value={spreadFrom}
              max={shiftDateISO(date, -1)}
              onChange={(e) => setSpreadFrom(e.target.value)}
              className={`${inputClass} block w-full min-w-0 max-w-full appearance-none`}
            />
            <p className="mt-1.5 text-[11px] text-muted">
              {nDays > SPREAD_RELIABLE_DAYS
                ? "Les jours répartis comptent dans tes statistiques et ton calendrier, mais pas dans le champion du jour."
                : "Réparties sur deux jours, tes pages comptent aussi pour le champion du jour."}
            </p>
          </div>
        </div>
      </Modal>
    );
  }

  // ── Render : question de palier ─────────────────────────────────────────
  if (quizFlow && book) {
    return (
      <QuizModal
        open={open}
        bookTitle={book.title}
        quiz={quizFlow.quiz}
        onAnswer={async (choice) => {
          const res = await fetch("/api/quiz", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ quizId: quizFlow.quiz.id, bookId: quizFlow.bookId, choice }),
          }).catch(() => null);
          return res?.ok ? ((await res.json()) as QuizResult) : null;
        }}
        onClose={() => {
          const completed = quizFlow.completed;
          setQuizFlow(null);
          void finishSave(completed);
        }}
      />
    );
  }

  // ── Render : étape "complete" ───────────────────────────────────────────
  if (step === "complete" && book && completionStats) {
    const rounded = Math.round(reviewRating * 2) / 2;
    return (
      <>
        <Modal
          open={open}
          onClose={skipReview}
          title=""
          footer={
            <div className="flex gap-2">
              <Button variant="ghost" onClick={skipReview} className="flex-1 py-3">
                Passer
              </Button>
              <Button onClick={submitReview} disabled={saving} className="flex-1 py-3">
                {saving ? "Enregistrement…" : "Enregistrer"}
              </Button>
            </div>
          }
        >
          <div className="flex flex-col gap-4">
            {/* Célébration : couverture et titre (les chiffres sont plus bas, dans « Ta lecture ») */}
            <div className="-mx-5 -mt-2 flex flex-col items-center gap-3 rounded-t-2xl bg-gradient-to-br from-violet/90 to-violet-deep px-5 pb-6 pt-7 text-center">
              {book.cover_url ? (
                <Cover id={book.id} title={book.title} coverUrl={book.cover_url} className="h-[132px] w-[88px] shadow-2xl ring-1 ring-white/20" rounded="rounded-[5px]" />
              ) : (
                <div className="h-[132px] w-[88px] rounded-lg bg-white/15" />
              )}
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-white/65">Lecture terminée</p>
                <p className="mt-1 font-serif text-[21px] font-black leading-tight text-cream">{book.title}</p>
                <p className="mt-0.5 text-[12.5px] text-white/65">{[book.author, book.pages ? `${book.pages} pages` : null].filter(Boolean).join(" · ")}</p>
              </div>
            </div>

            {/* Note : en premier, c'est ce qu'on veut faire en finissant un livre */}
            <div className="flex flex-col items-center gap-2.5 rounded-2xl bg-violet-soft px-4 py-4">
              <div className="flex items-center gap-3">
                <StarFill value={reviewRating} />
                <span className="font-serif text-[22px] font-black text-ink">
                  {reviewRating > 0 ? reviewRating.toFixed(1).replace(".", ",") : "—"}
                  <span className="ml-1 font-sans text-xs font-normal text-muted">/ 5</span>
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={50}
                step={1}
                value={Math.round(reviewRating * 10)}
                onChange={(e) => setReviewRating(Number(e.target.value) / 10)}
                aria-label="Ta note sur 5"
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-line accent-violet"
              />
              <p className="text-[11px] text-muted">{reviewRating === 0 ? "Glisse pour noter (optionnel)" : "Glisse pour ajuster ta note"}</p>
            </div>

            {/* Partage en story */}
            <button
              type="button"
              onClick={() => void openShare()}
              className="flex h-12 items-center justify-center gap-2.5 rounded-2xl border border-violet/40 bg-card text-[14px] font-bold text-violet-deep transition-transform active:scale-[0.98]"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]" aria-hidden>
                <rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="3.8" /><circle cx="17" cy="7" r="0.6" fill="currentColor" />
              </svg>
              Partager en story{rounded > 0 ? ` · ${rounded.toString().replace(".", ",")}/5` : ""}
            </button>

            {/* Dates */}
            <div className="grid grid-cols-2 gap-2">
              {completionStats.startDate && (
                <div className="rounded-2xl bg-violet-soft px-4 py-3">
                  <p className="text-[9.5px] font-semibold uppercase tracking-wide text-muted">Commencé le</p>
                  <p className="mt-0.5 font-serif text-[13px] font-bold text-ink">{fmtDate(completionStats.startDate)}</p>
                </div>
              )}
              <div className={`rounded-2xl bg-violet-soft px-4 py-3 ${completionStats.startDate ? "" : "col-span-2"}`}>
                <p className="text-[9.5px] font-semibold uppercase tracking-wide text-muted">Terminé le</p>
                <p className="mt-0.5 font-serif text-[13px] font-bold text-ink">{fmtDate(completionStats.endDate)}</p>
              </div>
            </div>

            {/* Résumé de la lecture : chiffres, courbe des notes, journal */}
            {user && <BookRecap bookId={book.id} userId={user.id} pages={book.pages} startedOn={book.date_started ?? null} />}

            {/* Critique */}
            <div className="flex items-center gap-2">
              <div className="h-px flex-1 bg-line" />
              <span className="text-[10px] font-semibold uppercase tracking-widest text-muted">Ta critique</span>
              <div className="h-px flex-1 bg-line" />
            </div>
            <RichTextEditor compact value={reviewText} onChange={setReviewText} placeholder="Qu'as-tu pensé de ce livre ? (optionnel)" />
          </div>
        </Modal>
        {shareCard && <ShareBookModal card={shareCard} onClose={() => setShareCard(null)} />}
      </>
    );
  }

  const what = sessionNotes.trim() ? (sessionPhotoUrl.trim() ? "ta mini-review et ta photo" : "ta mini-review") : "ta photo";
  const visibility = (
    <div>
      <FieldLabel>Qui voit {what} ?</FieldLabel>
      <VisibilityToggle
        isPublic={sessionPublic}
        onChange={setSessionPublic}
        publicHint="Visible dans l'activité du club et sur la fiche."
        privateHint="Visible par toi seul. Les pages lues comptent quand même dans tes statistiques."
      />
    </div>
  );

  // ── Render : étape "log" ────────────────────────────────────────────────
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Noter ma lecture"
      footer={
        books.length === 0 ? undefined : (
          <div className="flex flex-col gap-2">
            {error && <p className="text-xs font-medium text-danger">{error}</p>}
            <Button onClick={() => handleSave()} disabled={saving || !validNumber} className="w-full">
              {saving
                ? "Enregistrement…"
                : book && validNumber && target === book.pages
                  ? "Terminer le livre"
                  : diff > 0 ? `Enregistrer +${diff} pages` : "Enregistrer la session"}
            </Button>
            <p className="text-[11px] leading-4 text-muted">
              La progression et la durée de lecture se mettent à jour automatiquement.
            </p>
          </div>
        )
      }
    >
      {books.length === 0 ? (
        <p className="text-sm text-muted">Ajoute d&apos;abord un livre en cours de lecture.</p>
      ) : (
        <div className="flex flex-col gap-5">
          {/* Choix du livre : couvertures (comme pour les mangas) */}
          {books.length > 1 ? (
            <div className="-mx-6 flex gap-2.5 overflow-x-auto px-6 pb-1">
              {books.map((b) => {
                const active = String(b.id) === bookId;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => { setBookId(String(b.id)); setEndPage(""); setMode("pages"); }}
                    className={`flex w-[76px] shrink-0 flex-col items-center gap-1.5 rounded-lg p-1 transition-opacity ${active ? "opacity-100" : "opacity-50 hover:opacity-80"}`}
                  >
                    <div className={active ? "rounded-[6px] ring-2 ring-violet ring-offset-2 ring-offset-paper" : ""}>
                      <Cover id={b.id} title={b.title} coverUrl={b.cover_url} className="h-[100px] w-[68px]" rounded="rounded-[3px]" />
                    </div>
                    <span className="line-clamp-2 text-center text-[10.5px] font-semibold leading-tight text-ink">{b.title}</span>
                  </button>
                );
              })}
            </div>
          ) : book ? (
            <div className="flex items-center gap-3">
              <Cover id={book.id} title={book.title} coverUrl={book.cover_url} className="h-[72px] w-[50px]" rounded="rounded-[3px]" />
              <div className="min-w-0">
                <p className="truncate font-serif text-[16px] font-bold text-ink">{book.title}</p>
                <p className="truncate text-[12.5px] text-muted">{book.author}</p>
              </div>
            </div>
          ) : null}

          {/* Deux façons de noter : séance par séance, ou seulement quand on a fini */}
          {book && (
            <div role="radiogroup" aria-label="Ce que tu veux noter" className="grid grid-cols-2 gap-2">
              {([
                ["pages", "J'ai lu des pages"],
                ["finish", "J'ai fini le livre"],
              ] as const).map(([v, label]) => {
                const on = mode === v;
                return (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => (v === "finish" ? void chooseFinish() : chooseLog())}
                    className={`flex items-center justify-center rounded-2xl border px-3 py-3 text-center transition-[transform,background-color,border-color] duration-[140ms] active:scale-[0.98] ${
                      on ? "border-violet bg-violet text-cream" : "border-line bg-card text-ink hover:border-violet/50"
                    }`}
                  >
                    <span className="text-[14px] font-bold leading-tight">{label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {mode === "finish" && book ? (
            <>
              <div className="rounded-2xl border border-line bg-card px-4 py-3.5 text-center">
                <p className="font-serif text-[17px] font-bold text-ink">Bravo, {book.pages} pages lues !</p>
                {book.progress > 0 && book.progress < book.pages ? (
                  <p className="mt-0.5 text-[12px] text-muted">
                    Tu en étais à la page {book.progress}. {finishIsSession ? "Tes" : "Les"} {book.pages - book.progress} {finishIsSession ? "dernières pages comptent" : "pages restantes seront réparties"}{" "}
                    {finishIsSession ? <>pour le {shortDate(date)}</> : finishFrom < date ? <>du {shortDate(finishFrom)} au {shortDate(date)}</> : <>sur le {shortDate(date)}</>}.
                  </p>
                ) : (
                  <p className="mt-0.5 text-[12px] text-muted">Indique juste quand tu l&apos;as commencé et terminé.</p>
                )}
              </div>
              <div>
                <FieldLabel>Commencé le</FieldLabel>
                <DateNavBar value={spreadFrom || date} onChange={(d) => setSpreadFrom(d <= date ? d : date)} />
              </div>
              <div>
                <FieldLabel>Terminé le</FieldLabel>
                <DateNavBar value={date} onChange={(d) => { setDate(d); if (spreadFrom > d) setSpreadFrom(d); }} />
              </div>
              <p className="-mt-2 text-[11.5px] leading-snug text-muted">
                {finishIsSession
                  ? "C'est noté comme une séance normale : tes pages comptent dans tes statistiques et pour le champion du jour."
                  : "Les pages sont réparties sur ces jours pour tes statistiques. Elles ne comptent pas pour le champion du jour."}
              </p>
            </>
          ) : (
          <>
            <div>
              <FieldLabel>{isPercentMode ? "Jusqu'à quel pourcentage" : "Jusqu'à quelle page"}</FieldLabel>
              <label className="flex w-full cursor-text items-center justify-center gap-2 rounded-xl border border-line bg-input px-3.5 py-3 focus-within:border-violet">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={isPercentMode ? 100 : (book?.pages || 9999)}
                  value={endPage}
                  onChange={(e) => setEndPage(e.target.value)}
                  placeholder={book ? String(isPercentMode ? pct(book) : book.progress) : "0"}
                  style={{ width: `${Math.max(String(endPage || (book ? (isPercentMode ? pct(book) : book.progress) : 0)).length, 1) + 1}ch` }}
                  className="min-w-0 bg-transparent p-0 text-right text-[17px]! font-bold leading-normal text-ink outline-none placeholder:text-muted [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  autoFocus
                />
                <span className="whitespace-nowrap text-[17px] font-bold text-muted">
                  {isPercentMode ? "%" : `/ ${book?.pages ?? "—"}`}
                </span>
              </label>
              {book && (
                <p className="mt-1.5 text-center text-[12px] text-muted">
                  {book.progress > 0 ? `Tu en étais page ${book.progress}` : "Première session sur ce livre"}
                  {isPercentMode && validNumber ? ` · ≈ page ${target}` : ""}
                  {validNumber && diff > 0 && <span className="font-bold text-violet-deep"> · +{diff} pages</span>}
                  {validNumber && diff < 0 && <span className="font-bold text-danger"> · correction de {diff} pages</span>}
                </p>
              )}
              {book && validNumber && target === book.pages && (
                <p className="mt-1 text-center text-[12px] font-semibold text-violet-deep">Lecture terminée !</p>
              )}
            </div>

            <div>
              <FieldLabel>Date</FieldLabel>
              <DateNavBar value={date} onChange={setDate} />
            </div>

            <div>
              <FieldLabel>Note du passage lu (facultatif)</FieldLabel>
              <div className="rounded-xl border border-line bg-card px-2 pt-1">
                <SessionStarRating value={sessionRating} onChange={setSessionRating} />
                <p className="pb-2 text-center text-[11px] text-muted">
                  Note seulement les pages que tu viens de lire, pas le livre entier.
                </p>
              </div>
            </div>

            {/* Public ou privé : seulement une fois la mini-review commencée, juste au-dessus du texte */}
            {!!sessionNotes.trim() && visibility}

            <div>
              <FieldLabel>Mini-review du passage (facultatif)</FieldLabel>
              <RichTextEditor compact value={sessionNotes} onChange={setSessionNotes} placeholder="Ce passage était…" />
            </div>

            {/* Une photo sans mini-review doit aussi pouvoir rester privée */}
            {!sessionNotes.trim() && !!sessionPhotoUrl.trim() && visibility}

            <div>
              <FieldLabel>Photo de session (facultatif)</FieldLabel>
              {sessionPhotoUrl ? (
                <div className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={sessionPhotoUrl} alt="Photo de session" className="h-32 w-full rounded-xl object-cover" />
                  <button
                    type="button"
                    onClick={() => setSessionPhotoUrl("")}
                    className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/50 text-[11px] text-white"
                    aria-label="Retirer la photo"
                  >
                    ✕
                  </button>
                </div>
              ) : (
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-input px-4 py-3 text-xs font-medium text-muted transition-colors hover:border-violet hover:text-violet-deep">
                  {photoUploading ? "Upload en cours…" : "Choisir une photo ou en prendre une"}
                  <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} disabled={photoUploading} />
                </label>
              )}
            </div>

            {book && (
              <div>
                <FieldLabel>Citation (facultatif)</FieldLabel>
                <button
                  type="button"
                  onClick={() => setQuoteOpen(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-input px-4 py-3 text-xs font-medium text-muted transition-[transform,color,border-color] duration-[140ms] hover:border-violet hover:text-violet-deep active:scale-[0.98]"
                >
                  {quotesAdded > 0 ? `${quotesAdded} citation${quotesAdded > 1 ? "s" : ""} ajoutée${quotesAdded > 1 ? "s" : ""} · en ajouter une autre` : "Ajouter une citation de ce passage, à écrire ou à photographier"}
                </button>
                <QuoteComposer
                  open={quoteOpen}
                  onClose={() => setQuoteOpen(false)}
                  books={[{ id: book.id, title: book.title, author: book.author, cover_url: book.cover_url }]}
                  onSaved={() => setQuotesAdded((n) => n + 1)}
                />
              </div>
            )}
          </>
          )}
        </div>
      )}
    </Modal>
  );
}
