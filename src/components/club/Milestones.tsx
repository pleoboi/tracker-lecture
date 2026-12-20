"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { BookClubMilestone } from "../../lib/bookclubs";

/** Échéance d'un jalon : date + heure si l'heure est connue (target_at), sinon fin de journée. */
export function milestoneDeadline(ms: BookClubMilestone): Date {
  if (ms.target_at) return new Date(ms.target_at);
  return new Date(`${ms.target_date}T23:59:00`);
}

const hasTime = (ms: BookClubMilestone) => !!ms.target_at;

export function formatMilestoneDate(ms: BookClubMilestone, long = false): string {
  const d = milestoneDeadline(ms);
  const day = d.toLocaleDateString("fr-FR", long ? { weekday: "long", day: "numeric", month: "long" } : { day: "numeric", month: "short" });
  if (!hasTime(ms)) return day;
  return `${day} · ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
}

/** L'heure qui avance, une fois par seconde (uniquement quand un compte à rebours est affiché). */
function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

function relative(ms: number): string {
  const abs = Math.abs(ms);
  const d = Math.floor(abs / 86_400_000);
  const h = Math.floor(abs / 3_600_000);
  const m = Math.max(1, Math.floor(abs / 60_000));
  const v = d >= 1 ? `${d} j` : h >= 1 ? `${h} h` : `${m} min`;
  return ms >= 0 ? `dans ${v}` : `il y a ${v}`;
}

/** Une case du compte à rebours : le chiffre glisse quand il change. */
function Unit({ value, label, theme }: { value: number; label: string; theme: string }) {
  const txt = String(value).padStart(2, "0");
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1 rounded-2xl border border-line bg-paper px-1 py-2.5">
      <span className="relative flex h-8 items-center overflow-hidden font-serif text-[26px] font-bold leading-none tabular-nums" style={{ color: theme }}>
        <span key={txt} className="animate-tick inline-block">{txt}</span>
      </span>
      <span className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-muted">{label}</span>
    </div>
  );
}

export default function Milestones({ milestones, theme, isModerator, totalChapters, onDelete }: {
  milestones: BookClubMilestone[];
  theme: string;
  isModerator: boolean;
  totalChapters: number | null;
  onDelete: (id: string) => void;
}) {
  const sorted = [...milestones].sort((a, b) => milestoneDeadline(a).getTime() - milestoneDeadline(b).getTime());
  const now = useNow(sorted.length > 0);
  const nextIdx = sorted.findIndex((m) => milestoneDeadline(m).getTime() > now);
  const next = nextIdx >= 0 ? sorted[nextIdx] : null;

  if (!sorted.length) return null;

  // Compte à rebours vers le prochain jalon, et avancée depuis le jalon précédent (ou la création).
  let countdown: { d: number; h: number; m: number; s: number } | null = null;
  let progress = 0;
  if (next) {
    const end = milestoneDeadline(next).getTime();
    const left = Math.max(0, end - now);
    countdown = {
      d: Math.floor(left / 86_400_000),
      h: Math.floor(left / 3_600_000) % 24,
      m: Math.floor(left / 60_000) % 60,
      s: Math.floor(left / 1000) % 60,
    };
    const prev = nextIdx > 0 ? milestoneDeadline(sorted[nextIdx - 1]).getTime() : new Date(next.created_at).getTime();
    progress = end > prev ? Math.min(1, Math.max(0, (now - prev) / (end - prev))) : 0;
  }
  const done = sorted.filter((m) => milestoneDeadline(m).getTime() <= now).length;

  return (
    <div className="flex flex-col gap-2.5">
      {next && countdown ? (
        <div
          className="animate-fadeUp relative overflow-hidden rounded-3xl border border-line p-4"
          style={{ background: `linear-gradient(150deg, color-mix(in srgb, ${theme} 16%, var(--color-card)) 0%, var(--color-card) 70%)` }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: theme }}>
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ backgroundColor: theme }} />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full" style={{ backgroundColor: theme }} />
                </span>
                Prochain jalon
              </p>
              <p className="mt-1 font-serif text-[19px] font-bold leading-tight text-ink">
                Chapitre {next.chapter_number}
                {totalChapters ? <span className="text-[13px] font-semibold text-muted"> / {totalChapters}</span> : null}
              </p>
              <p className="mt-0.5 text-[12px] text-muted first-letter:uppercase">{formatMilestoneDate(next, true)}</p>
            </div>
            <span className="shrink-0 rounded-full border border-line bg-paper px-2.5 py-1 text-[10.5px] font-semibold text-muted">
              {done}/{sorted.length} jalons
            </span>
          </div>

          <div className="mt-3.5 flex gap-2">
            <Unit value={countdown.d} label={countdown.d > 1 ? "jours" : "jour"} theme={theme} />
            <Unit value={countdown.h} label="heures" theme={theme} />
            <Unit value={countdown.m} label="min" theme={theme} />
            <Unit value={countdown.s} label="sec" theme={theme} />
          </div>

          <div className="mt-3.5 h-1.5 overflow-hidden rounded-full bg-line/60" aria-hidden>
            <div
              className="h-full rounded-full transition-[width] duration-1000 ease-linear"
              style={{ width: `${Math.round(progress * 1000) / 10}%`, backgroundColor: theme }}
            />
          </div>
        </div>
      ) : (
        <div className="animate-fadeUp rounded-3xl border border-line bg-card p-4 text-center">
          <p className="font-serif text-[16px] font-bold text-ink">Tous les jalons sont passés</p>
          <p className="mt-0.5 text-[12px] text-muted">
            {isModerator ? "Ajoute le prochain pour relancer le rythme." : "Le prochain arrive bientôt."}
          </p>
        </div>
      )}

      {/* Frise des jalons */}
      <ol className="relative flex flex-col rounded-2xl border border-line bg-card px-3 py-1.5">
        {sorted.map((ms, i) => {
          const end = milestoneDeadline(ms).getTime();
          const past = end <= now;
          const isNext = next?.id === ms.id;
          const last = i === sorted.length - 1;
          return (
            <li
              key={ms.id}
              className="animate-fadeUp relative flex items-center gap-3 py-2"
              style={{ "--delay": `${0.05 + i * 0.05}s` } as CSSProperties}
            >
              {/* Trait de la frise */}
              {!last && (
                <span
                  className="absolute left-[11px] top-[calc(50%+12px)] h-[calc(100%-12px)] w-0.5 rounded-full"
                  style={{ backgroundColor: past ? theme : "var(--color-line)" }}
                  aria-hidden
                />
              )}
              <span
                className={`relative z-[1] flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-transform ${isNext ? "scale-110" : ""}`}
                style={{
                  borderColor: past || isNext ? theme : "var(--color-line)",
                  backgroundColor: past ? theme : "var(--color-card)",
                  boxShadow: isNext ? `0 0 0 4px color-mix(in srgb, ${theme} 18%, transparent)` : undefined,
                }}
              >
                {past ? (
                  <svg viewBox="0 0 24 24" fill="none" stroke="var(--color-cream)" strokeWidth="3" className="h-3 w-3">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m5 12.5 4.5 4.5L19 7.5" />
                  </svg>
                ) : isNext ? (
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: theme }} />
                ) : null}
              </span>
              <div className="min-w-0 flex-1">
                <p className={`text-[12.5px] font-semibold ${past ? "text-muted line-through decoration-1" : "text-ink"}`}>
                  Chapitre {ms.chapter_number}
                </p>
                <p className="text-[10.5px] text-muted">
                  {formatMilestoneDate(ms)} · {past ? "terminé" : relative(end - now)}
                </p>
              </div>
              {isModerator && (
                <button
                  onClick={() => onDelete(ms.id)}
                  aria-label={`Supprimer le jalon du chapitre ${ms.chapter_number}`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-muted transition-[color,transform] hover:text-danger active:scale-90"
                >
                  ✕
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
