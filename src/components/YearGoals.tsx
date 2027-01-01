"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "../lib/auth-context";
import { isAdminUser } from "../lib/admins";
import { todayISO } from "../lib/books";
import { loadGoalsState, saveGoals, type Goals } from "../lib/settings";
import { fetchWrappedYear } from "../lib/wrappedYear.client";
import { WRAPPED_YEAR, wrappedYearSeason, wrappedYearSeenKey } from "../lib/wrappedYear";
import { Modal } from "./ui";

const YEAR = WRAPPED_YEAR + 1;
const ART = "/wrapped/4.webp";
/** Proposé dès le 1er janvier à 14 h (heure du téléphone), jusqu'au 7 pour ceux qui n'ouvrent pas l'app ce jour-là. */
const FROM_HOUR = 14, LAST_DAY = 7, MAX_TIMES = 2;

const isTime = (now = new Date()) => wrappedYearSeason(now) && now.getDate() <= LAST_DAY && now >= new Date(YEAR, 0, 1, FROM_HOUR);
/** Deux fenêtres à la fois se recouvriraient : on attend que l'autre soit fermée. */
const busy = () => [...document.querySelectorAll<HTMLElement>("body .fixed.inset-0")].some((e) => e.offsetWidth > 0 && getComputedStyle(e).pointerEvents !== "none");

const fmt = (n: number) => n.toLocaleString("fr-FR");
const roundPages = (n: number) => Math.max(500, Math.round(n / 500) * 500);
type Past = { books: number; pages: number };

/** Trois niveaux tirés de l'année passée (ou des repères simples pour qui n'a presque rien noté). */
function levels(past: Past) {
  const books = past.books >= 3 ? past.books : 12;
  const pages = past.pages >= 1000 ? past.pages : books * 300;
  return [
    { label: "Tranquille", books: Math.max(1, Math.round(books * 0.75)), pages: roundPages(pages * 0.75) },
    { label: past.books >= 3 ? `Comme en ${WRAPPED_YEAR}` : "Régulier", books, pages: roundPages(pages) },
    { label: "Ambitieux", books: Math.max(books + 1, Math.round(books * 1.25)), pages: roundPages(pages * 1.25) },
  ];
}

function Stepper({ label, value, step, max, hint, onChange }: { label: string; value: number | null; step: number; max: number; hint: string; onChange: (v: number | null) => void }) {
  const move = (d: number) => { const v = (value ?? 0) + d * step; onChange(v <= 0 ? null : Math.min(max, v)); };
  const round = "flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 text-[20px] leading-none text-white active:scale-95 disabled:opacity-35";
  return (
    <div className="rounded-2xl bg-[#22085F]/55 px-3.5 py-3">
      <div className="flex items-center gap-3">
        <button type="button" className={round} disabled={!value} onClick={() => move(-1)} aria-label={`Moins de ${label}`}>−</button>
        <label className="min-w-0 flex-1 text-center">
          <input
            inputMode="numeric"
            value={value === null ? "" : fmt(value)}
            placeholder="–"
            onChange={(e) => { const n = Number(e.target.value.replace(/\D/g, "")); onChange(n ? Math.min(max, n) : null); }}
            className="w-full bg-transparent text-center font-serif text-[40px]! font-extrabold leading-none tracking-[-0.05em] text-white outline-none placeholder:text-white/50"
          />
          <span className="mt-0.5 block text-[13px] font-semibold text-white">{label}</span>
        </label>
        <button type="button" className={round} disabled={(value ?? 0) >= max} onClick={() => move(1)} aria-label={`Plus de ${label}`}>+</button>
      </div>
      <p className="mt-1.5 text-center text-[12px] text-[#CABCE9]">{hint}</p>
    </div>
  );
}

/** Même titre que l'ouverture du Wrapped : un mot dans le lettrage du logo, l'année en très grand. */
function Head() {
  return (
    <div aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/wrapped/objectifs.webp" alt="" className="block h-auto w-[150px] brightness-0 invert" />
      <div className="-ml-1 mt-1 font-serif text-[88px] font-extrabold leading-[0.88] tracking-[-0.06em]">{YEAR}</div>
    </div>
  );
}

/** Objectifs de la nouvelle année : une fenêtre, l'après-midi du 1er janvier, une fois le Wrapped vu. */
export default function YearGoals({ userId }: { userId: string }) {
  const { user } = useAuth();
  const admin = isAdminUser(user);
  const [past, setPast] = useState<Past | null>(null);
  const [preview, setPreview] = useState(false);
  const [goals, setGoals] = useState<Goals>({ reading_books_year: null, reading_pages_year: null });
  const [state, setState] = useState<"edit" | "saving" | "error" | "done">("edit");

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    let running = false;
    // Les admins peuvent la relire avant l'heure : /accueil?apercu=objectifs (rien n'est enregistré)
    const test = admin && new URLSearchParams(window.location.search).get("apercu") === "objectifs";
    const key = `swena_goals_${YEAR}_${userId}`;
    const seen = () => (localStorage.getItem(key) ?? "").split(",").filter(Boolean);
    const due = () => {
      if (document.visibilityState === "hidden") return false;
      if (test) return true;
      const days = seen();
      return isTime() && !days.includes("ok") && days.length < MAX_TIMES && !days.includes(todayISO())
        && !!localStorage.getItem(`onboarding_done_${userId}`) && !!localStorage.getItem(wrappedYearSeenKey(userId));
    };
    const check = async () => {
      if (running || !due()) return;
      running = true;
      try {
        const [saved, year] = await Promise.all([loadGoalsState(userId), fetchWrappedYear().catch(() => null)]);
        if (!alive) return;
        // Déjà choisis cette année depuis les statistiques
        if (!test && saved.updatedAt && new Date(saved.updatedAt) >= new Date(YEAR, 0, 1)) { localStorage.setItem(key, "ok"); return; }
        const last = { books: year?.books?.finished ?? 0, pages: year?.books?.pages ?? 0 };
        const show = () => {
          if (!alive) return;
          if (busy()) { timer = setTimeout(show, 1500); return; }
          if (!test) localStorage.setItem(key, [...seen(), todayISO()].join(","));
          const usual = levels(last)[1];
          setGoals({ reading_books_year: usual.books, reading_pages_year: usual.pages });
          setPreview(test);
          setState("edit");
          setPast(last);
        };
        clearTimeout(timer);
        timer = setTimeout(show, 1200);
      } finally { running = false; }
    };
    const run = () => { check().catch(() => { /* on réessaiera au prochain retour dans l'app */ }); };
    run();
    document.addEventListener("visibilitychange", run);
    return () => { alive = false; clearTimeout(timer); document.removeEventListener("visibilitychange", run); };
  }, [userId, admin]);

  if (!past) return null;
  const { reading_books_year: books, reading_pages_year: pages } = goals;
  const close = () => setPast(null);

  const save = async () => {
    setState("saving");
    if (!preview) {
      if (!(await saveGoals(goals, userId))) { setState("error"); return; }
      localStorage.setItem(`swena_goals_${YEAR}_${userId}`, "ok");
    }
    setState("done");
  };

  if (state === "done") {
    return (
      <Modal open onClose={close} title="C'est noté" art={ART} footer={
        <div className="flex gap-2">
          <button type="button" onClick={close} className="h-11 flex-1 rounded-full border border-white/35 text-[14px] font-semibold text-white">Fermer</button>
          <Link href="/dashboard" onClick={close} className="flex items-center justify-center h-11 flex-1 rounded-full bg-[#E9ECEF] text-[14px] font-bold text-[#1C1720]">Ma progression</Link>
        </div>
      }>
        <Head />
        <p className="mt-5 font-serif text-[20px] font-semibold leading-snug">
          C&apos;est noté : tu vises <span className="font-extrabold">{[books && `${fmt(books)} livre${books > 1 ? "s" : ""}`, pages && `${fmt(pages)} pages`].filter(Boolean).join(" et ")}</span>. Bonne année de lecture !
        </p>
        {preview && <p className="mt-3 text-[12px] text-[#CABCE9]">Aperçu : rien n&apos;a été enregistré.</p>}
      </Modal>
    );
  }

  const rhythm = !books ? "Pas d'objectif de livres"
    : books >= 12 ? `Environ ${fmt(Math.round(books / 12))} par mois` : `Environ un tous les ${fmt(Math.round(12 / books))} mois`;

  return (
    <Modal open onClose={close} title={`Tes objectifs ${YEAR}`} art={ART} footer={
      <div className="flex flex-col gap-2">
        {state === "error" && <p role="alert" className="text-center text-[12.5px] font-semibold text-white">Tes objectifs n&apos;ont pas été enregistrés. Réessaie dans un instant.</p>}
        <div className="flex gap-2">
          <button type="button" onClick={close} className="h-11 flex-1 rounded-full border border-white/35 text-[14px] font-semibold text-white">Plus tard</button>
          <button type="button" onClick={save} disabled={state === "saving" || (!books && !pages)} className="h-11 flex-1 rounded-full bg-[#E9ECEF] text-[14px] font-bold text-[#1C1720] disabled:opacity-45">Valider</button>
        </div>
      </div>
    }>
      <div className="flex flex-col gap-4">
        <div>
          <Head />
          <p className="mt-3 font-serif text-[16px] font-semibold leading-snug">
            {past.pages > 0 || past.books > 0
              ? `En ${WRAPPED_YEAR}, tu as lu ` + [past.books > 0 && `${fmt(past.books)} livre${past.books > 1 ? "s" : ""}`, past.pages > 0 && `${fmt(past.pages)} pages`].filter(Boolean).join(" et ")
              : `Que veux-tu lire en ${YEAR} ?`}
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Niveaux proposés">
          {levels(past).map((l) => {
            const on = l.books === books && l.pages === pages;
            return (
              <button key={l.label} type="button" aria-pressed={on} onClick={() => setGoals({ reading_books_year: l.books, reading_pages_year: l.pages })}
                className={`min-h-11 rounded-full border px-1.5 text-[12px] font-semibold leading-tight ${on ? "border-[#E9ECEF] bg-[#E9ECEF] text-[#1C1720]" : "border-white/30 bg-[#22085F]/40 text-white"}`}>{l.label}</button>
            );
          })}
        </div>
        <Stepper label="livres" value={books} step={1} max={999} hint={rhythm} onChange={(v) => setGoals((g) => ({ ...g, reading_books_year: v }))} />
        <Stepper label="pages" value={pages} step={500} max={500000} hint={pages ? `Environ ${fmt(Math.max(1, Math.round(pages / 365)))} par jour` : "Pas d'objectif de pages"} onChange={(v) => setGoals((g) => ({ ...g, reading_pages_year: v }))} />
        <p className="text-center text-[12px] text-[#CABCE9]">Tu pourras les changer quand tu veux dans tes statistiques.</p>
      </div>
    </Modal>
  );
}
