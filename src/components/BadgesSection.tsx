"use client";

import React, { useState, useEffect } from "react";
import { supabase } from "../lib/supabase";
import {
  BADGE_DEFS, TIER_META, getTotalPoints, getLevelProgress, getStatValue, maskSecret, PLAYFUL_SINCE,
  BADGE_CUTOFF_DATE,
  type BadgeDef, type BadgeTier, type IconKey, type BadgeType, type UserBadgeStats,
} from "../lib/badges";
import BookmarkBadge from "./BookmarkArt";
import { BadgeActionButton, BadgeGenres } from "./BadgeHelp";
import { artFor } from "../lib/badgeArt";
import { championScope } from "../lib/championScope";

// ── Gradients par (type, palier) [top, bottom] ───────────────────────────────
const TYPE_GRADIENT: Record<BadgeType, [string, string][]> = {
  volume:        [["#93c5fd","#1d4ed8"],["#60a5fa","#1e3a8a"],["#3b82f6","#172554"],["#1e40af","#0f172a"]],
  genre:         [["#6ee7b7","#059669"],["#34d399","#047857"],["#10b981","#065f46"],["#059669","#022c22"]],
  sessions:      [["#fcd34d","#d97706"],["#fbbf24","#b45309"],["#f59e0b","#92400e"],["#d97706","#451a03"]],
  review:        [["#f9a8d4","#db2777"],["#f472b6","#be185d"],["#ec4899","#9d174d"],["#db2777","#500724"]],
  pages:         [["#a5b4fc","#4f46e5"],["#818cf8","#4338ca"],["#6366f1","#3730a3"],["#4f46e5","#1e1b4b"]],
  streak:        [["#fca5a5","#dc2626"],["#f87171","#b91c1c"],["#ef4444","#991b1b"],["#dc2626","#450a0a"]],
  monthly:       [["#c4b5fd","#7c3aed"],["#a78bfa","#6d28d9"],["#8b5cf6","#5b21b6"],["#7c3aed","#2e1065"]],
  monthly_books: [["#86efac","#15803d"],["#4ade80","#166534"],["#22c55e","#14532d"],["#16a34a","#052e16"]],
  event:         [["#fda4af","#e11d48"],["#fb7185","#be123c"],["#f43f5e","#9f1239"],["#e11d48","#4c0519"]],
  time_of_day:   [["#bae6fd","#0369a1"],["#7dd3fc","#075985"],["#38bdf8","#0c4a6e"],["#0ea5e9","#082f49"]],
  performance:   [["#fdba74","#c2410c"],["#fb923c","#9a3412"],["#f97316","#7c2d12"],["#ea580c","#431407"]],
  social:        [["#5eead4","#0f766e"],["#2dd4bf","#0d6b63"],["#14b8a6","#0b5e57"],["#0d9488","#042f2e"]],
  goal:          [["#f9c74f","#c8961a"],["#f4b942","#a87d16"],["#eeb130","#8f6a10"],["#e0a01e","#6b4e0c"]],
  monthly_goal:  [["#fbc7a4","#dd6b20"],["#f7ae7a","#c05621"],["#f39554","#9c4221"],["#e17b2f","#7b341e"]],
  author:        [["#c7d2fe","#4338ca"],["#a5b4fc","#3730a3"],["#818cf8","#312e81"],["#6366f1","#1e1b4b"]],
  champion_month:[["#fde68a","#b45309"],["#fcd34d","#92400e"],["#fbbf24","#78350f"],["#f59e0b","#451a03"]],
  challenge:     [["#fbcfe8","#a21caf"],["#f9a8d4","#86198f"],["#f472b6","#701a75"],["#ec4899","#4a044e"]],
  milestone:     [["#ddd6fe","#5b21b6"],["#c4b5fd","#4c1d95"],["#a78bfa","#3b0764"],["#8b5cf6","#2e1065"]],
  referral:      [["#99f6e4","#0f766e"],["#5eead4","#0d6b63"],["#2dd4bf","#0b5e57"],["#14b8a6","#042f2e"]],
  secret:        [["#c4b5fd","#5a1dca"],["#a78bfa","#4c1d95"],["#8b5cf6","#22085f"],["#7c3aed","#170540"]],
  duo:           [["#fbcfe8","#be185d"],["#f9a8d4","#9d174d"],["#f472b6","#831843"],["#ec4899","#500724"]],
  duel:          [["#fde68a","#b45309"],["#fcd34d","#92400e"],["#fbbf24","#78350f"],["#f59e0b","#451a03"]],
  genre_specific:[["#a7f3d0","#0e9668"],["#6ee7b7","#059669"],["#34d399","#047857"],["#10b981","#065f46"]],
};

// ── Stats helper ──────────────────────────────────────────────────────────────
type LogRow = { book_id: string; date: string; pages_read: number | null };

export async function fetchBadgeStats(memberId: string): Promise<UserBadgeStats> {
  const { data: logsData } = await supabase
    .from("reading_logs").select("book_id, date, pages_read")
    .eq("user_id", memberId).gte("date", BADGE_CUTOFF_DATE);

  const logs = (logsData ?? []) as LogRow[];
  const activeBookIds = [...new Set(logs.map((r) => r.book_id))];
  const totalPages    = logs.reduce((s, r) => s + (r.pages_read ?? 0), 0);
  const sessionsCount = logs.length;

  const dateSet = [...new Set(logs.map((r) => r.date))].sort();
  let maxStreak = dateSet.length > 0 ? 1 : 0, streak = 1;
  for (let i = 1; i < dateSet.length; i++) {
    const d = Math.round((new Date(dateSet[i]).getTime() - new Date(dateSet[i - 1]).getTime()) / 86400000);
    if (d === 1) { streak++; if (streak > maxStreak) maxStreak = streak; }
    else if (d > 1) streak = 1;
  }

  const monthlySessionCount = logs.filter(
    (r) => r.date >= "2026-07-01" && r.date <= "2026-07-31"
  ).length;

  const today = new Date();
  const firstOfMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-01`;

  let booksCompleted = 0, uniqueGenres = 0, reviewsCount = 0, monthlyBooksCount = 0;
  if (activeBookIds.length > 0) {
    const [booksRes, reviewsRes, monthlyBooksRes] = await Promise.all([
      supabase.from("books").select("genre, status").eq("user_id", memberId).in("id", activeBookIds),
      supabase.from("books").select("id", { count: "exact", head: true })
        .eq("user_id", memberId).not("notes", "is", null).neq("notes", "").in("id", activeBookIds),
      supabase.from("books").select("id", { count: "exact", head: true })
        .eq("user_id", memberId).eq("status", "completed")
        .gte("date_read", firstOfMonth).in("id", activeBookIds),
    ]);
    const books = (booksRes.data ?? []) as { genre: string | null; status: string }[];
    booksCompleted    = books.filter((b) => b.status === "completed").length;
    reviewsCount      = reviewsRes.count ?? 0;
    monthlyBooksCount = monthlyBooksRes.count ?? 0;
    const genreSet = new Set<string>();
    for (const b of books) {
      if (!b.genre || b.status !== "completed") continue;
      b.genre.split(/[,;]+/).forEach((g) => { const t = g.trim(); if (t) genreSet.add(t); });
    }
    uniqueGenres = genreSet.size;
  }

  return { booksCompleted, uniqueGenres, sessionsCount, reviewsCount, totalPages, maxStreak, monthlySessionCount, monthlyBooksCount };
}

// ── SVG Icons ─────────────────────────────────────────────────────────────────
function BadgeIcon({ iconKey, size = 22 }: { iconKey: IconKey; size?: number }) {
  const s = size;
  const icons: Record<IconKey, React.ReactElement> = {
    books: (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <rect x="4" y="7" width="3" height="12" rx="0.6" fill="white" />
        <rect x="8.5" y="5" width="3" height="14" rx="0.6" fill="white" />
        <rect x="13" y="8" width="3" height="11" rx="0.6" fill="white" />
        <line x1="3" y1="20" x2="17" y2="20" stroke="white" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    ),
    compass: (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="8.5" stroke="white" strokeWidth="1.5" />
        <polygon points="12,4.5 13.8,10.5 12,12 10.2,10.5" fill="white" />
        <polygon points="12,19.5 10.2,13.5 12,12 13.8,13.5" fill="white" opacity="0.45" />
        <circle cx="12" cy="12" r="1.5" fill="white" />
      </svg>
    ),
    lightning: (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <path d="M13.5 2.5L4.5 13.5H11.5L10.5 21.5L19.5 10.5H12.5L13.5 2.5Z"
          stroke="white" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
    ),
    quill: (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <path d="M19.5 4.5C15.5 3.5 9.5 7.5 7 14L5.5 20L11.5 18.5C18 15.5 22 9.5 19.5 4.5Z"
          stroke="white" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M7 14L11.5 18.5" stroke="white" strokeWidth="1.2" strokeLinecap="round" />
        <path d="M9.5 18L5.5 21.5" stroke="white" strokeWidth="1" strokeLinecap="round" />
      </svg>
    ),
    pages: (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <rect x="3.5" y="4" width="8" height="11" rx="1" stroke="white" strokeWidth="1.4" />
        <line x1="5.5" y1="7.5" x2="9.5" y2="7.5" stroke="white" strokeWidth="1" strokeLinecap="round" />
        <line x1="5.5" y1="10" x2="9.5" y2="10" stroke="white" strokeWidth="1" strokeLinecap="round" />
        <rect x="12.5" y="7" width="8" height="11" rx="1" stroke="white" strokeWidth="1.4" />
        <line x1="14.5" y1="10.5" x2="18.5" y2="10.5" stroke="white" strokeWidth="1" strokeLinecap="round" />
        <line x1="14.5" y1="13" x2="18.5" y2="13" stroke="white" strokeWidth="1" strokeLinecap="round" />
      </svg>
    ),
    flame: (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <path d="M12 3C9 6.5 8.5 9.5 10.5 12.5C8.5 12 7.5 10 8.5 8C5.5 11 5 16.5 8.5 19.5C9.5 20.5 10.8 21 12 21C15.5 21 19 17.5 19 14C19 11 17 9 15 8C16 10.5 14.5 12.5 13 12C14.5 9 14 5.5 12 3Z"
          stroke="white" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
    ),
    calendar: (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <rect x="3" y="5" width="18" height="16" rx="2" stroke="white" strokeWidth="1.4" />
        <line x1="3" y1="10" x2="21" y2="10" stroke="white" strokeWidth="1.4" />
        <line x1="8" y1="3" x2="8" y2="7" stroke="white" strokeWidth="1.4" strokeLinecap="round" />
        <line x1="16" y1="3" x2="16" y2="7" stroke="white" strokeWidth="1.4" strokeLinecap="round" />
        <text x="12" y="19" textAnchor="middle" fill="white" fontSize="5.5" fontWeight="700" fontFamily="system-ui">31</text>
      </svg>
    ),
    moon: (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <path d="M21 12.79A9 9 0 0 1 11.21 3a7 7 0 1 0 9.79 9.79z"
          stroke="white" strokeWidth="1.5" strokeLinejoin="round" fill="none" />
        <circle cx="17" cy="6" r="1" fill="white" opacity="0.6" />
        <circle cx="20" cy="9" r="0.7" fill="white" opacity="0.4" />
        <circle cx="15" cy="3.5" r="0.5" fill="white" opacity="0.5" />
      </svg>
    ),
    sunrise: (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <path d="M6 12a6 6 0 0 1 12 0" stroke="white" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        <line x1="12" y1="3" x2="12" y2="5" stroke="white" strokeWidth="1.4" strokeLinecap="round" />
        <line x1="5.6" y1="5.6" x2="7" y2="7" stroke="white" strokeWidth="1.4" strokeLinecap="round" />
        <line x1="18.4" y1="5.6" x2="17" y2="7" stroke="white" strokeWidth="1.4" strokeLinecap="round" />
        <line x1="3" y1="12" x2="5" y2="12" stroke="white" strokeWidth="1.4" strokeLinecap="round" />
        <line x1="19" y1="12" x2="21" y2="12" stroke="white" strokeWidth="1.4" strokeLinecap="round" />
        <line x1="3" y1="16" x2="21" y2="16" stroke="white" strokeWidth="1.4" strokeLinecap="round" />
        <line x1="5" y1="20" x2="19" y2="20" stroke="white" strokeWidth="1" strokeLinecap="round" opacity="0.4" />
      </svg>
    ),
    heart: (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <path d="M12 21C12 21 3 14 3 8.5A4.5 4.5 0 0 1 7.5 4 4.5 4.5 0 0 1 12 6.5 4.5 4.5 0 0 1 16.5 4 4.5 4.5 0 0 1 21 8.5C21 14 12 21 12 21z"
          stroke="white" strokeWidth="1.5" strokeLinejoin="round" fill="white" fillOpacity="0.25" />
      </svg>
    ),
    camera: (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <rect x="2" y="8" width="20" height="13" rx="2" stroke="white" strokeWidth="1.4" />
        <circle cx="12" cy="14" r="3.5" stroke="white" strokeWidth="1.4" />
        <path d="M8 8V6.5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1V8" stroke="white" strokeWidth="1.4" strokeLinejoin="round" />
        <circle cx="18" cy="12" r="0.8" fill="white" />
      </svg>
    ),
    chart: (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <rect x="3"  y="14" width="4" height="7" rx="0.5" fill="white" fillOpacity="0.4" />
        <rect x="10" y="10" width="4" height="11" rx="0.5" fill="white" fillOpacity="0.7" />
        <rect x="17" y="6"  width="4" height="15" rx="0.5" fill="white" />
        <line x1="2" y1="21.5" x2="22" y2="21.5" stroke="white" strokeWidth="1" strokeLinecap="round" />
        <polyline points="5,14 12,10 19,6" stroke="white" strokeWidth="0.8" strokeDasharray="1.5 1" opacity="0.5" />
      </svg>
    ),
    crown: (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <path d="M3 18h18" stroke="white" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M4 18L2 8l5.5 4L12 3l4.5 9L22 8l-2 10H4z"
          stroke="white" strokeWidth="1.5" strokeLinejoin="round" fill="white" fillOpacity="0.2" />
        <circle cx="12" cy="3"  r="1.2" fill="white" />
        <circle cx="2"  cy="8"  r="1.2" fill="white" />
        <circle cx="22" cy="8"  r="1.2" fill="white" />
      </svg>
    ),
    seal: (
      // Poinçon linéaire 8 branches — badge "Sans Faute"
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        {/* Rayons du poinçon (8 branches) */}
        <line x1="12" y1="2"    x2="12" y2="5"    stroke="white" strokeWidth="1.3" strokeLinecap="round" />
        <line x1="12" y1="19"   x2="12" y2="22"   stroke="white" strokeWidth="1.3" strokeLinecap="round" />
        <line x1="2"  y1="12"   x2="5"  y2="12"   stroke="white" strokeWidth="1.3" strokeLinecap="round" />
        <line x1="19" y1="12"   x2="22" y2="12"   stroke="white" strokeWidth="1.3" strokeLinecap="round" />
        <line x1="4.93" y1="4.93"   x2="7.05" y2="7.05"   stroke="white" strokeWidth="1.1" strokeLinecap="round" />
        <line x1="16.95" y1="16.95" x2="19.07" y2="19.07" stroke="white" strokeWidth="1.1" strokeLinecap="round" />
        <line x1="19.07" y1="4.93"  x2="16.95" y2="7.05"  stroke="white" strokeWidth="1.1" strokeLinecap="round" />
        <line x1="7.05"  y1="16.95" x2="4.93"  y2="19.07" stroke="white" strokeWidth="1.1" strokeLinecap="round" />
        {/* Cercle central */}
        <circle cx="12" cy="12" r="5.5" fill="white" fillOpacity="0.2" stroke="white" strokeWidth="1.2" />
        {/* Coche de validation */}
        <polyline points="9,12 11.2,14.2 15.5,9.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    target: (
      // Cible — badges "Objectifs"
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="9"   stroke="white" strokeWidth="1.4" />
        <circle cx="12" cy="12" r="5.3" stroke="white" strokeWidth="1.4" />
        <circle cx="12" cy="12" r="1.8" fill="white" />
      </svg>
    ),
    invite: (
      // Deux silhouettes — badges "Parrain"
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <circle cx="8.5" cy="8" r="3" stroke="white" strokeWidth="1.4" />
        <path d="M2.5 20c0-3.3 2.7-6 6-6s6 2.7 6 6" stroke="white" strokeWidth="1.4" strokeLinecap="round" />
        <circle cx="17" cy="7.5" r="2.3" stroke="white" strokeWidth="1.3" opacity="0.7" />
        <path d="M14.8 20c0-2.6 1.9-4.7 4.3-5.1" stroke="white" strokeWidth="1.3" strokeLinecap="round" opacity="0.7" />
        <line x1="19.5" y1="3" x2="19.5" y2="6.5" stroke="white" strokeWidth="1.3" strokeLinecap="round" />
        <line x1="17.75" y1="4.75" x2="21.25" y2="4.75" stroke="white" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    ),
  };
  return icons[iconKey] ?? null;
}

export { BookmarkBadge };

// ── VictoryModal ──────────────────────────────────────────────────────────────
export function VictoryModal({ def, onClose }: { def: BadgeDef; onClose: () => void }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => { const t = setTimeout(() => setVisible(true), 20); return () => clearTimeout(t); }, []);
  const meta = TIER_META[def.tier as BadgeTier];

  return (
    <div className={`fixed inset-0 z-[110] flex items-center justify-center px-6 transition-all duration-300 ${
      visible ? "bg-ink/65 backdrop-blur-md" : "bg-transparent backdrop-blur-none"
    }`}>
      <div className={`w-full max-w-xs overflow-hidden rounded-3xl bg-paper shadow-2xl
        transition-all duration-500 ${visible ? "opacity-100 translate-y-0 scale-100" : "opacity-0 translate-y-10 scale-95"}`}>
        {/* Header coloré */}
        <div className={`flex flex-col items-center gap-3 px-6 py-8 ${meta.bgClass}`}>
          <BookmarkBadge def={def} unlocked size={190} />
          <div className="text-center">
            <p className="text-[10px] font-bold uppercase tracking-widest text-muted">{def.secret ? "Badge secret trouvé" : "Nouveau marque-page"}</p>
            <p className="mt-1 font-serif text-2xl font-black text-ink">{def.name}</p>
            <p className="mt-0.5 text-sm text-ink-2">{def.description}</p>
            <p className="mt-1.5 text-[11px] italic text-muted">{artFor(def).title}, {artFor(def).by}</p>
          </div>
          <div className={`rounded-2xl border-2 px-6 py-2 ${meta.borderClass}`}>
            <p className={`font-serif text-xl font-black ${meta.textClass}`}>+{def.points} pts</p>
          </div>
        </div>
        {/* Action */}
        <div className="px-6 py-5">
          <button onClick={onClose}
            className="w-full rounded-2xl bg-violet py-3.5 text-sm font-bold text-cream
              transition-colors hover:bg-violet-deep active:scale-[0.98]">
            Ajouter à ma collection
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Badge Detail Sheet ────────────────────────────────────────────────────────
function BadgeDetailSheet({ def, unlocked, unlockedAt, helpFor, onClose }: {
  def: BadgeDef; unlocked: boolean; unlockedAt?: string; onClose: () => void;
  /** La personne qui regarde, si elle n'a pas encore ce badge : on lui montre comment le gagner. */
  helpFor?: string;
}) {
  const [holders, setHolders] = useState<{ display_name: string; avatar_url: string | null }[]>([]);

  useEffect(() => {
    supabase.from("user_badges").select("user_id").eq("badge_id", def.id).then(async ({ data }) => {
      if (!data?.length) return;
      const ids = (data as { user_id: string }[]).map((r) => r.user_id);
      const { data: profs } = await supabase.from("user_profiles")
        .select("display_name, avatar_url").in("id", ids);
      setHolders((profs ?? []) as { display_name: string; avatar_url: string | null }[]);
    });
  }, [def.id]);

  const meta = TIER_META[def.tier as BadgeTier];
  const dateStr = unlockedAt
    ? new Date(unlockedAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })
    : null;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-ink/50 px-4 pt-4 pb-24 [touch-action:none]"
      onClick={onClose}>
      <div className="max-h-full w-full max-w-sm overflow-y-auto overscroll-contain rounded-3xl bg-paper [touch-action:pan-y]"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-center pt-3"><div className="h-1 w-10 rounded-full bg-line" /></div>
        <div className="flex flex-col items-center gap-3 px-6 pt-5 pb-4">
          <BookmarkBadge def={def} unlocked={unlocked} unlockedAt={unlockedAt} size={180} />
          <div className="text-center">
            <p className={`text-[10px] font-bold uppercase tracking-widest ${meta.textClass}`}>{meta.label}</p>
            <p className="font-serif text-xl font-black text-ink">{def.name}</p>
            <p className="mt-0.5 text-sm text-muted">{def.description}</p>
            {!def.masked && <p className="mt-1.5 text-[11px] italic text-muted">{artFor(def).title}, {artFor(def).by}</p>}
          </div>
          <span className={`rounded-xl border px-4 py-1.5 text-sm font-bold ${meta.borderClass} ${meta.textClass}`}>
            +{def.points} points
          </span>
        </div>
        <div className="px-5 pb-3">
          {unlocked ? (
            <div className="flex items-center gap-2 rounded-xl border border-success/25 px-3 py-2.5" style={{ backgroundColor: "color-mix(in srgb, var(--color-success) 10%, var(--color-card))" }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="h-4 w-4 shrink-0 text-success">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <p className="text-[12.5px] font-semibold text-success">
                Obtenu{dateStr && ` le ${dateStr}`}
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl bg-input px-3 py-2.5">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4 text-muted">
                <rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              <p className="text-[12.5px] font-medium text-muted">Non obtenu{def.fresh && ` · compté depuis le ${new Date(`${PLAYFUL_SINCE}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}`}</p>
            </div>
          )}
          {helpFor && <BadgeGenres def={def} userId={helpFor} onDone={onClose} />}
        </div>
        {holders.length > 0 && (
          <div className="px-5 pb-4">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted">
              {holders.length} membre{holders.length > 1 ? "s" : ""} ont ce marque-page
            </p>
            <div className="flex flex-wrap gap-2">
              {holders.map((h, i) => (
                <div key={i} className="flex items-center gap-1.5">
                  {h.avatar_url
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={h.avatar_url} alt={h.display_name} className="h-6 w-6 rounded-full object-cover" />
                    : <span className="flex h-6 w-6 items-center justify-center rounded-full bg-violet text-[9px] font-bold text-cream">
                        {h.display_name[0]?.toUpperCase()}
                      </span>
                  }
                  <span className="text-[11.5px] font-medium text-ink">{h.display_name}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="flex flex-col gap-2 px-5 pb-6">
          {helpFor && <BadgeActionButton def={def} userId={helpFor} onDone={onClose} />}
          <button onClick={onClose}
            className="w-full rounded-2xl border border-line py-3 text-sm font-semibold text-muted
              transition-colors hover:border-violet/40 hover:text-ink">
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Leaderboard ───────────────────────────────────────────────────────────────
function LeaderboardView({ currentUserId, limit }: { currentUserId?: string; limit?: number }) {
  const [entries, setEntries] = useState<
    { id: string; display_name: string; avatar_url: string | null; totalPoints: number; badgeCount: number }[]
  >([]);
  const [scope, setScope] = useState<"all" | "friends">("all");
  const [shown, setShown] = useState(limit ?? 5);
  const [inScope, setInScope] = useState<((id: string) => boolean) | null>(null);

  // Amis = abonnements réciproques (toi compris), comme sur le podium
  useEffect(() => {
    if (scope !== "friends" || !currentUserId) { setInScope(null); return; }
    let alive = true;
    championScope(currentUserId, true).then((f) => { if (alive) setInScope(() => f); });
    return () => { alive = false; };
  }, [scope, currentUserId]);

  useEffect(() => {
    const load = async () => {
      const [{ data: allBadges }, { data: profiles }] = await Promise.all([
        supabase.from("user_badges").select("user_id, badge_id"),
        supabase.from("user_profiles").select("id, display_name, avatar_url, sprint_bonus_points, challenge_bonus_points, quiz_bonus_points"),
      ]);
      const pts = new Map<string, number>();
      const cnt = new Map<string, number>();
      for (const ub of (allBadges ?? []) as { user_id: string; badge_id: string }[]) {
        const def = BADGE_DEFS.find((d) => d.id === ub.badge_id);
        if (!def) continue;
        pts.set(ub.user_id, (pts.get(ub.user_id) ?? 0) + def.points);
        cnt.set(ub.user_id, (cnt.get(ub.user_id) ?? 0) + 1);
      }
      setEntries(
        ((profiles ?? []) as { id: string; display_name: string; avatar_url: string | null; sprint_bonus_points?: number; challenge_bonus_points?: number; quiz_bonus_points?: number }[])
          .map((p) => ({ id: p.id, display_name: p.display_name, avatar_url: p.avatar_url,
            totalPoints: (pts.get(p.id) ?? 0) + (p.sprint_bonus_points ?? 0) + (p.challenge_bonus_points ?? 0) + (p.quiz_bonus_points ?? 0),
            badgeCount: cnt.get(p.id) ?? 0 }))
          .sort((a, b) => b.totalPoints - a.totalPoints)
      );
    };
    load();
  }, []);

  const list = scope === "friends" && inScope ? entries.filter((e) => inScope(e.id)) : entries;
  const toggle = currentUserId ? (
    <div className="mb-3 grid grid-cols-2 gap-1 rounded-full border border-line bg-card p-1">
      {(["all", "friends"] as const).map((k) => (
        <button key={k} type="button" onClick={() => { setScope(k); setShown(limit ?? 5); }} className={`rounded-full py-1.5 text-[12.5px] font-semibold transition-colors ${scope === k ? "bg-violet text-cream" : "text-muted hover:text-ink"}`}>
          {k === "all" ? "Tout le monde" : "Mes amis"}
        </button>
      ))}
    </div>
  ) : null;

  if (!entries.length) return <p className="py-4 text-center text-sm text-muted">Aucun classement disponible.</p>;
  if (scope === "friends" && !inScope) return <div>{toggle}<p className="py-4 text-center text-sm text-muted">Chargement…</p></div>;

  const visible = list.slice(0, shown);

  // Find current user rank even if outside visible limit
  const myRank = currentUserId ? list.findIndex((e) => e.id === currentUserId) : -1;
  const myEntry = myRank >= 0 ? list[myRank] : null;
  const myAbsent = myRank >= shown && myEntry;

  const Avatar = ({ e, size }: { e: typeof entries[0]; size: number }) => (
    e.avatar_url
      // eslint-disable-next-line @next/next/no-img-element
      ? <img src={e.avatar_url} alt={e.display_name} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
      : <span className="flex shrink-0 items-center justify-center rounded-full bg-violet font-serif font-bold text-cream" style={{ width: size, height: size, fontSize: size * 0.4 }}>{e.display_name[0]?.toUpperCase()}</span>
  );

  const Line = ({ e, rank }: { e: typeof entries[0]; rank: number }) => {
    const isMe = e.id === currentUserId;
    return (
      <li className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${isMe ? "bg-violet-soft" : ""}`}>
        <span className={`w-6 shrink-0 text-center font-serif text-[15px] font-black ${rank <= 3 ? "text-violet-deep" : "text-muted"}`}>{rank}</span>
        <Avatar e={e} size={34} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold text-ink">{e.display_name}{isMe && <span className="ml-1.5 text-[11px] font-medium text-violet-deep">toi</span>}</span>
          <span className="block text-[11px] text-muted">{e.badgeCount} badge{e.badgeCount !== 1 ? "s" : ""}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block font-serif text-[16px] font-black leading-tight text-ink">{e.totalPoints.toLocaleString("fr-FR")}</span>
          <span className="block text-[10px] uppercase tracking-[0.14em] text-muted">pts</span>
        </span>
      </li>
    );
  };

  const hasMore = visible.length < list.length;
  return (
    <div>
    {toggle}
    <div className="rounded-3xl border border-line bg-card p-2">
      {list.length <= 1 && scope === "friends" && <p className="px-3 py-3 text-center text-[12.5px] text-muted">Tu n&apos;as pas encore d&apos;ami (abonnement réciproque).</p>}
      <ul className="flex flex-col">
        {visible.map((e, i) => <Line key={e.id} e={e} rank={i + 1} />)}
        {myAbsent && myEntry && (
          <>
            <li aria-hidden className="px-3 py-1 text-center text-[11px] tracking-[0.3em] text-muted">···</li>
            <Line e={myEntry} rank={myRank + 1} />
          </>
        )}
      </ul>
      {hasMore && (
        <button type="button" onClick={() => setShown((n) => n + 5)} className="mt-1 w-full rounded-xl py-2.5 text-[13px] font-semibold text-violet-deep transition-colors hover:bg-violet-soft">
          Voir plus
        </button>
      )}
    </div>
    </div>
  );
}

// ── Type labels pour l'onglet Disponible ──────────────────────────────────────
const TYPE_LABEL: Record<BadgeType, string> = {
  volume:"Bâtisseur", genre:"Explorateur", sessions:"Marathonien", review:"Critique",
  pages:"Vorace", streak:"Régulier", monthly:"Défis mensuels", monthly_books:"Défi du mois",
  event:"Événements", time_of_day:"Horaires", performance:"Performance", social:"Social & Profil",
  goal:"Objectifs", monthly_goal:"Objectif du mois",
  author:"Auteurs", champion_month:"Champion du mois", challenge:"Défis de club",
  milestone:"Ancienneté & bibliothèque", referral:"Parrainage", genre_specific:"Genres lus",
  secret:"Badges secrets", duo:"À plusieurs", duel:"Champion du jour",
};

// ── Badges Hub (full-screen, style Garmin) ────────────────────────────────────
const TYPE_ORDER: BadgeType[] = [
  "secret", "duo", "duel",
  "volume", "genre", "genre_specific", "author", "sessions", "review", "pages", "streak",
  "performance", "time_of_day", "event", "social", "goal",
  "challenge", "milestone", "referral",
  "monthly_books", "monthly", "monthly_goal", "champion_month",
];

/** Squelette affiché le temps du premier chargement (pas de page blanche). */
function BadgesSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-7" aria-busy="true" aria-label="Chargement des badges">
      <div className="h-[230px] rounded-3xl bg-card" />
      <div className="flex gap-4 overflow-hidden">{[0, 1, 2, 3].map((i) => <div key={i} className="h-[190px] w-[96px] shrink-0 rounded-xl bg-card" />)}</div>
      <div className="flex flex-col gap-2.5">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-[58px] rounded-2xl bg-card" />)}</div>
    </div>
  );
}

export function BadgesHub({ memberId, currentUserId, onClose, embedded }: {
  memberId: string; currentUserId?: string;
  // Utilisé en overlay plein écran (modale, avec son propre bouton retour) —
  // onClose devient optionnel quand embedded=true : la page appelante fournit
  // alors son propre en-tête/retour, et ce composant ne rend que le contenu,
  // dans le flux normal de la page (pas de position fixed qui masquerait la
  // barre de nav du bas ni de bouton retour mal placé sous l'encoche en PWA).
  onClose?: () => void;
  embedded?: boolean;
}) {
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const [loading,       setLoading]       = useState(true);
  const [profile,       setProfile]       = useState<{ display_name: string; avatar_url: string | null } | null>(null);
  const [unlocked,      setUnlocked]      = useState<{ badge_id: string; unlocked_at: string }[]>([]);
  // Les badges de la personne qui regarde : les secrets qu'elle n'a pas trouvés restent cachés, même chez un ami
  const [mine,          setMine]          = useState<Set<string>>(new Set());
  const [stats,         setStats]         = useState<UserBadgeStats | null>(null);
  const [selected,      setSelected]      = useState<BadgeDef | null>(null);
  const [awardQueue,    setAwardQueue]    = useState<BadgeDef[]>([]);
  const [sprintCount,     setSprintCount]     = useState(0);
  const [sprintBonus,     setSprintBonus]     = useState(0);
  const [challengeBonus,  setChallengeBonus]  = useState(0);
  const [quizBonus,       setQuizBonus]       = useState(0);
  const [openTypes,      setOpenTypes]      = useState<Set<BadgeType>>(new Set());

  useEffect(() => {
    if (embedded) return; // page normale : pas de verrouillage du scroll du body
    const savedScroll = window.scrollY;
    window.scrollTo({ top: 0, behavior: "instant" });
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      window.scrollTo({ top: savedScroll, behavior: "instant" });
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Remet le scroll interne au début une fois le contenu chargé (overlay uniquement)
  useEffect(() => {
    if (embedded) return;
    if (!loading && scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [loading, embedded]);

  useEffect(() => {
    let alive = true;
    if (currentUserId && currentUserId !== memberId) {
      supabase.from("user_badges").select("badge_id").eq("user_id", currentUserId)
        .then(({ data }) => { if (alive) setMine(new Set(((data ?? []) as { badge_id: string }[]).map((r) => r.badge_id))); });
    }
    const fetchAll = async () => {
      const [profileRes, ubRes, computedStats] = await Promise.all([
        supabase.from("user_profiles").select("display_name, avatar_url, sprint_eclair_count, sprint_bonus_points, challenge_bonus_points, quiz_bonus_points").eq("id", memberId).single(),
        supabase.from("user_badges").select("badge_id, unlocked_at").eq("user_id", memberId)
          .order("unlocked_at", { ascending: false }),
        fetchBadgeStats(memberId),
      ]);
      if (!alive) return;
      const prof = profileRes.data as { display_name: string; avatar_url: string | null; sprint_eclair_count?: number; sprint_bonus_points?: number; challenge_bonus_points?: number; quiz_bonus_points?: number } | null;
      setProfile(prof);
      setSprintCount(prof?.sprint_eclair_count ?? 0);
      setSprintBonus(prof?.sprint_bonus_points ?? 0);
      setChallengeBonus(prof?.challenge_bonus_points ?? 0);
      setQuizBonus(prof?.quiz_bonus_points ?? 0);
      setUnlocked((ubRes.data ?? []) as { badge_id: string; unlocked_at: string }[]);
      setStats(computedStats);
    };
    const load = async () => {
      setLoading(true);
      // 1. On affiche tout de suite ce qui est déjà en base...
      await fetchAll();
      if (!alive) return;
      setLoading(false);
      // 2. ... puis on vérifie en arrière-plan s'il y a de nouveaux badges (c'est le plus long)
      const res = await fetch("/api/badges/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: memberId }),
      }).catch(() => null);
      if (!alive || !res?.ok) return;
      const data = await res.json().catch(() => null);
      const awarded = ((data?.awarded ?? []) as { id: string }[])
        .map((a) => BADGE_DEFS.find((d) => d.id === a.id))
        .filter((d): d is BadgeDef => d !== undefined);
      if (awarded.length) {
        await fetchAll();
        if (alive && currentUserId === memberId) setAwardQueue(awarded);
      }
    };
    void load();
    return () => { alive = false; };
  }, [memberId, currentUserId]);

  const unlockedSet = new Set(unlocked.map((u) => u.badge_id));
  const own = currentUserId === memberId;
  const viewer = own ? unlockedSet : mine;
  const totalPoints = getTotalPoints(unlockedSet) + sprintBonus + challengeBonus + quizBonus;
  const lvl         = getLevelProgress(totalPoints);

  // ── Familles de badges : une carte par famille (palier le plus haut obtenu, ou le premier à gagner) ──
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const familyMap = new Map<string, BadgeDef[]>();
  for (const def of BADGE_DEFS) {
    const isMonthly = def.type === "monthly" || def.type === "monthly_books" || def.type === "monthly_goal" || def.type === "champion_month";
    if (isMonthly) {
      const inPeriod = def.startDate && def.endDate && todayStr >= def.startDate && todayStr <= def.endDate;
      if (!inPeriod && !unlockedSet.has(def.id)) continue; // cacher les mois hors période non obtenus
    }
    const key = isMonthly ? def.id : `${def.name}__${def.type}`;
    const arr = familyMap.get(key) ?? [];
    arr.push(def);
    familyMap.set(key, arr);
  }

  type Family = {
    key: string; type: BadgeType; tiers: BadgeDef[];
    shown: BadgeDef; isUnlocked: boolean; unlockedAt?: string;
    next: BadgeDef | null; progress: number; statVal: number; complete: boolean; got: number;
  };
  const families: Family[] = [];
  for (const [key, list] of familyMap) {
    const tiers = [...list].sort((x, y) => x.tier - y.tier);
    let best = -1;
    for (let i = tiers.length - 1; i >= 0; i--) if (unlockedSet.has(tiers[i].id)) { best = i; break; }
    const next = best + 1 < tiers.length ? tiers[best + 1] : null;
    const shown = maskSecret(best >= 0 ? tiers[best] : tiers[0], viewer);
    let statVal = -1;
    let progress = 0;
    if (next && stats) {
      statVal = getStatValue(next, stats);
      if (statVal >= 0) progress = Math.min(1, statVal / next.targetValue);
    }
    families.push({
      key, type: tiers[0].type, tiers, shown, isUnlocked: best >= 0,
      unlockedAt: best >= 0 ? unlocked.find((u) => u.badge_id === shown.id)?.unlocked_at : undefined,
      next, progress, statVal, complete: !next, got: tiers.filter((d) => unlockedSet.has(d.id)).length,
    });
  }

  const byType = new Map<BadgeType, Family[]>();
  for (const f of families) {
    const arr = byType.get(f.type) ?? [];
    arr.push(f);
    byType.set(f.type, arr);
  }

  // Derniers badges obtenus (tous paliers confondus), et ceux qu'on est le plus près de décrocher
  const recent = unlocked.slice(0, 8)
    .map((u) => ({ def: BADGE_DEFS.find((d) => d.id === u.badge_id), at: u.unlocked_at }))
    .filter((r): r is { def: BadgeDef; at: string } => !!r.def)
    .map((r) => ({ ...r, def: maskSecret(r.def, viewer) }));
  const almost = families
    .filter((f) => f.next && f.statVal >= 0 && f.progress > 0 && f.progress < 1)
    .sort((x, y) => y.progress - x.progress)
    .slice(0, 8);

  const totalFamilies = families.length;
  const unlockedFamilies = families.filter((f) => f.isUnlocked).length;
  const collectionPct = totalFamilies > 0 ? Math.round((unlockedFamilies / totalFamilies) * 100) : 0;

  const wrapperClass = embedded ? "flex flex-col" : "fixed inset-0 z-[80] flex flex-col bg-paper";
  const contentClass = embedded ? "flex flex-col" : "flex-1 overflow-y-auto pb-8";

  return (
    <div className={wrapperClass}>
      {/* Header — masqué en mode page : la page fournit son propre en-tête/retour */}
      {!embedded && (
        <div
          className="flex items-center justify-between border-b border-line px-5 pb-4"
          style={{ paddingTop: "max(var(--sat), 1rem)" }}
        >
          <button onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-input text-muted transition-colors hover:text-ink">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4">
              <path d="M19 12H5M5 12l7 7M5 12l7-7" />
            </svg>
          </button>
          <p className="font-serif text-base font-semibold text-ink">
            {currentUserId === memberId ? "Mes marque-pages" : "Marque-pages"}
          </p>
          <div className="w-8" />
        </div>
      )}

      {loading ? (
        <BadgesSkeleton />
      ) : (
        <div ref={embedded ? undefined : scrollRef} className={`${contentClass} gap-7 ${embedded ? "" : "px-5 pt-4"}`}>

          {/* ── En-tête : niveau, prestige, collection ── */}
          <section className="rounded-3xl border border-line bg-card p-5">
            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                {profile?.avatar_url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={profile.avatar_url} alt={profile.display_name ?? ""} className="h-16 w-16 rounded-full object-cover ring-2 ring-violet/30" />
                  : <span className="flex h-16 w-16 items-center justify-center rounded-full bg-violet font-serif text-2xl font-bold text-cream ring-2 ring-violet/30">{profile?.display_name?.[0]?.toUpperCase()}</span>}
                <span className="absolute -bottom-1 -right-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-violet px-1 font-mono text-[11px] font-black text-cream ring-2 ring-card">{lvl.level}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-serif text-[18px] font-bold leading-tight text-ink">{profile?.display_name}</p>
                <p className="text-[12px] font-semibold text-violet-deep">{lvl.title}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-serif text-[28px] font-black leading-none text-ink">{totalPoints.toLocaleString("fr-FR")}</p>
                <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">prestige</p>
              </div>
            </div>
            <div className="mt-4">
              <div className="h-2 overflow-hidden rounded-full bg-input">
                <div className="h-full rounded-full bg-gradient-to-r from-violet to-violet-deep transition-[width] duration-700" style={{ width: `${lvl.pct}%` }} />
              </div>
              <p className="mt-1.5 text-[11.5px] text-muted">
                {lvl.toNext > 0 ? <>{lvl.toNext} pts avant <span className="font-semibold text-ink">{lvl.nextTitle}</span></> : <span className="font-semibold text-violet-deep">Niveau maximum</span>}
              </p>
            </div>
            <div className="mt-4 flex items-center gap-3 border-t border-line pt-4">
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-semibold text-ink">Collection · <span className="text-violet-deep">{unlockedFamilies} / {totalFamilies}</span></p>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-input">
                  <div className="h-full rounded-full bg-violet transition-[width] duration-700" style={{ width: `${collectionPct}%` }} />
                </div>
              </div>
              <p className="shrink-0 font-serif text-[20px] font-black text-ink">{collectionPct}%</p>
            </div>
          </section>

          {/* ── Classement ── */}
          <section className="">
            <h2 className="mb-3 font-serif text-[17px] font-bold text-ink">Classement</h2>
            <LeaderboardView currentUserId={currentUserId} limit={5} />
          </section>

          {/* ── Derniers badges obtenus ── */}
          {recent.length > 0 && (
            <section>
              <h2 className="mb-3 font-serif text-[17px] font-bold text-ink">Derniers badges</h2>
              <div className="-mx-5 flex snap-x gap-4 overflow-x-auto px-5 pb-1 no-scrollbar">
                {recent.map(({ def, at }) => (
                  <button key={def.id} type="button" onClick={() => setSelected(def)} className="flex w-[96px] shrink-0 snap-start flex-col items-center gap-2 text-center transition-transform active:scale-95">
                    <BookmarkBadge def={def} unlocked size={150} />
                    <span className="line-clamp-2 text-[11.5px] font-semibold leading-tight text-ink">{def.name}</span>
                    <span className="text-[10.5px] text-muted">{new Date(at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* ── Presque là ── */}
          {almost.length > 0 && (
            <section>
              <h2 className="mb-3 font-serif text-[17px] font-bold text-ink">Presque là</h2>
              <div className="-mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-1 no-scrollbar">
                {almost.map((f) => (
                  <button key={f.key} type="button" onClick={() => setSelected(f.next!)} className="flex w-[210px] shrink-0 snap-start items-center gap-3 rounded-2xl border border-line bg-card p-3 text-left transition-transform active:scale-[0.98]">
                    <BookmarkBadge def={f.next!} unlocked={false} progress={f.progress} size={96} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-ink">{f.next!.name}</span>
                      <span className="block text-[11px] text-muted">{TIER_META[f.next!.tier as BadgeTier].label}</span>
                      <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-input">
                        <span className="block h-full rounded-full bg-violet" style={{ width: `${Math.round(f.progress * 100)}%` }} />
                      </span>
                      <span className="mt-1 block text-[11px] font-semibold text-violet-deep">{f.statVal.toLocaleString("fr-FR")} / {f.next!.targetValue.toLocaleString("fr-FR")}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* ── Collection, par catégorie ── */}
          <section>
            <div className="mb-3 flex items-end justify-between gap-3">
              <h2 className="font-serif text-[17px] font-bold text-ink">Collection</h2>
              <p className="text-[11px] text-muted">Progression depuis le 20 juin 2026</p>
            </div>
            <div className="flex flex-col gap-2.5">
              {TYPE_ORDER.map((type) => {
                const list = byType.get(type);
                if (!list?.length) return null;
                const got = list.filter((f) => f.isUnlocked).length;
                const open = openTypes.has(type);
                return (
                  <div key={type} className="overflow-hidden rounded-2xl border border-line bg-card">
                    <button type="button" aria-expanded={open} onClick={() => setOpenTypes((cur) => { const n = new Set(cur); if (n.has(type)) n.delete(type); else n.add(type); return n; })}
                      className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-semibold text-ink">{TYPE_LABEL[type]}</span>
                        <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-input">
                          <span className="block h-full rounded-full bg-violet" style={{ width: `${Math.round((got / list.length) * 100)}%` }} />
                        </span>
                      </span>
                      <span className="shrink-0 text-[12px] font-semibold text-muted">{got} / {list.length}</span>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`h-4 w-4 shrink-0 text-muted transition-transform duration-[200ms] ${open ? "rotate-180" : ""}`} aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                    </button>
                    {open && (
                      <div className="grid grid-cols-3 gap-x-2 gap-y-5 border-t border-line px-3 pb-5 pt-4">
                        {list.map((f) => {
                          const cumul = f.shown.id === "sprint-eclair" ? sprintCount : 0;
                          return (
                            <button key={f.key} type="button" onClick={() => setSelected(f.shown)} className="flex flex-col items-center gap-1.5 text-center transition-transform active:scale-95">
                              <div className="relative">
                                <BookmarkBadge def={f.shown} unlocked={f.isUnlocked} progress={f.isUnlocked ? undefined : f.progress} size={110} />
                                {f.isUnlocked && cumul > 1 && (
                                  <span className="absolute -right-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-violet px-1 font-mono text-[10px] font-black text-cream ring-2 ring-card">{cumul}</span>
                                )}
                              </div>
                              <span className="line-clamp-2 text-[11.5px] font-semibold leading-tight text-ink">{f.shown.name}</span>
                              {f.tiers.length > 1 && (
                                <span className="flex gap-1" aria-label={`${f.got} palier${f.got > 1 ? "s" : ""} sur ${f.tiers.length}`}>
                                  {f.tiers.map((d, i) => <span key={i} className={`h-1.5 w-1.5 rounded-full ${unlockedSet.has(d.id) ? "bg-violet" : "bg-line"}`} />)}
                                </span>
                              )}
                              <span className="text-[10.5px] leading-tight text-muted">
                                {f.complete ? "Complet" : f.statVal >= 0 ? `${f.statVal.toLocaleString("fr-FR")} / ${f.next!.targetValue.toLocaleString("fr-FR")}` : f.isUnlocked ? TIER_META[f.shown.tier as BadgeTier].label : f.shown.masked ? "À découvrir" : "À débloquer"}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

        </div>
      )}

      {/* Badge detail sheet */}
      {selected && (
        <BadgeDetailSheet
          def={selected}
          unlocked={unlockedSet.has(selected.id)}
          unlockedAt={unlocked.find((u) => u.badge_id === selected.id)?.unlocked_at}
          helpFor={currentUserId && !viewer.has(selected.id) ? currentUserId : undefined}
          onClose={() => setSelected(null)}
        />
      )}

      {/* Victory modal (file d'attente) */}
      {awardQueue.length > 0 && (
        <VictoryModal
          def={awardQueue[0]}
          onClose={() => setAwardQueue((q) => q.slice(1))}
        />
      )}
    </div>
  );
}

// ── Showcase vitrine (style Strava) ────────────────────────────────────────────
export default function BadgesSection({ memberId, currentUserId }: {
  memberId: string; currentUserId?: string;
}) {
  const [hubOpen,    setHubOpen]    = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [unlocked,   setUnlocked]   = useState<{ badge_id: string; unlocked_at: string }[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [mine,       setMine]       = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!currentUserId) return;
    supabase.from("user_badges").select("badge_id").eq("user_id", currentUserId)
      .then(({ data }) => setMine(new Set(((data ?? []) as { badge_id: string }[]).map((r) => r.badge_id))));
  }, [currentUserId, refreshKey]);

  useEffect(() => {
    supabase.from("user_badges").select("badge_id, unlocked_at")
      .eq("user_id", memberId).order("unlocked_at", { ascending: false })
      .then(({ data }) => {
        setUnlocked((data ?? []) as { badge_id: string; unlocked_at: string }[]);
        setLoading(false);
      });
  }, [memberId, refreshKey]);

  const wonCount = unlocked.length;
  const recent   = unlocked.slice(0, 5)
    .map((ub) => ({ ub, def: BADGE_DEFS.find((d) => d.id === ub.badge_id) }))
    .filter((x): x is { ub: typeof unlocked[0]; def: BadgeDef } => x.def !== undefined)
    .map((x) => ({ ...x, def: maskSecret(x.def, mine) }));

  return (
    <>
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-lg font-medium text-ink">Collection de marque-pages</h2>
          <span className="text-sm font-bold text-ink">{wonCount}</span>
        </div>

        {loading ? (
          <p className="py-4 text-center text-xs text-muted">Chargement…</p>
        ) : wonCount === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line py-8 text-center">
            <p className="text-sm text-muted">Aucun marque-page encore</p>
            <button onClick={() => setHubOpen(true)}
              className="text-[12px] font-semibold text-violet underline-offset-2 hover:underline">
              Voir les défis →
            </button>
          </div>
        ) : (
          <>
            <div className="flex gap-4 overflow-x-auto pb-2 -mx-1 px-1" style={{ scrollbarWidth: "none" }}>
              {recent.map(({ ub, def }) => (
                <button key={def.id} onClick={() => setHubOpen(true)}
                  className="group flex shrink-0 flex-col items-center gap-1 focus:outline-none">
                  <div className="transition-transform group-hover:scale-105">
                    <BookmarkBadge def={def} unlocked unlockedAt={ub.unlocked_at} size={58} />
                  </div>
                  <p className="max-w-[60px] text-center text-[10px] font-semibold leading-tight text-ink">{def.name}</p>
                  <p className={`text-[8.5px] font-bold ${TIER_META[def.tier as BadgeTier].textClass}`}>
                    {TIER_META[def.tier as BadgeTier].label}
                  </p>
                </button>
              ))}
              <button onClick={() => setHubOpen(true)}
                className="group flex shrink-0 flex-col items-center gap-1.5 focus:outline-none">
                <div className="flex items-center justify-center rounded-2xl border border-line bg-card
                  transition-colors group-hover:border-violet/40 group-hover:bg-violet-soft"
                  style={{ width: 58, height: Math.round(58 * 1.42) }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
                    className="h-5 w-5 text-muted group-hover:text-violet-deep">
                    <path d="M9 18l6-6-6-6" />
                  </svg>
                </div>
                <p className="text-[10px] font-medium text-muted">Tous</p>
              </button>
            </div>
            <button onClick={() => setHubOpen(true)}
              className="self-end text-[12.5px] font-semibold text-violet underline-offset-2 hover:underline">
              Tous les marque-pages →
            </button>
          </>
        )}
      </section>

      {hubOpen && (
        <BadgesHub
          memberId={memberId}
          currentUserId={currentUserId}
          onClose={() => { setHubOpen(false); setRefreshKey((k) => k + 1); }}
        />
      )}
    </>
  );
}

