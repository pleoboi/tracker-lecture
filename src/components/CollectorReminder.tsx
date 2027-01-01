"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { todayISO } from "../lib/books";
import { todayCollectors, type Collector } from "../lib/collector";
import { wrappedYearOpen, wrappedYearSeason, wrappedYearSeenKey } from "../lib/wrappedYear";
import BookmarkBadge from "./BookmarkArt";
import { Button, Modal } from "./ui";

/** Une fenêtre plein écran est déjà ouverte (nouveautés, visite guidée, quiz…) : deux à la fois se recouvriraient. */
const busy = () => [...document.querySelectorAll<HTMLElement>("body .fixed.inset-0")].some((e) => e.offsetWidth > 0 && getComputedStyle(e).pointerEvents !== "none");

/** Jour d'un badge collector : rappel à l'ouverture de l'accueil, une fois, à ceux qui n'ont pas encore lu. */
export default function CollectorReminder({ userId }: { userId: string }) {
  const [badge, setBadge] = useState<Collector | null>(null);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      const today = todayISO();
      const key = `swena_collector_${userId}_${today}`;
      if (document.visibilityState === "hidden" || localStorage.getItem(key) || !localStorage.getItem(`onboarding_done_${userId}`)) return;
      if (!todayCollectors(new Set(), today).length) return;
      // Le Wrapped de l'année s'ouvre tout seul : le rappel attend qu'il ait été vu
      if (wrappedYearSeason() && wrappedYearOpen() && !localStorage.getItem(wrappedYearSeenKey(userId))) return;
      const [{ data: mine, error }, { data: read, error: readError }] = await Promise.all([
        supabase.from("user_badges").select("badge_id").eq("user_id", userId),
        supabase.from("reading_logs").select("id").eq("user_id", userId).eq("date", today).gt("pages_read", 0).limit(1),
      ]);
      if (!alive || error || readError || read?.length) return;
      const now = todayCollectors(new Set(((mine ?? []) as { badge_id: string }[]).map((b) => b.badge_id)), today)[0];
      if (!now) return;
      const show = () => {
        if (!alive) return;
        if (busy()) { timer = setTimeout(show, 1500); return; }
        localStorage.setItem(key, "1");
        setBadge(now);
      };
      clearTimeout(timer);
      timer = setTimeout(show, 1500);
    };
    const run = () => { check().catch(() => { /* on réessaiera au prochain retour dans l'app */ }); };
    run();
    document.addEventListener("visibilitychange", run);
    return () => { alive = false; clearTimeout(timer); document.removeEventListener("visibilitychange", run); };
  }, [userId]);

  if (!badge) return null;
  const close = () => setBadge(null);
  return (
    <Modal
      open
      onClose={close}
      title="Badge collector du jour"
      footer={
        <div className="flex gap-2">
          <Button variant="ghost" onClick={close} className="flex-1 py-2.5">Plus tard</Button>
          <Button onClick={() => { close(); window.dispatchEvent(new Event("swena:open-log")); }} className="flex-1 py-2.5">Noter ma lecture</Button>
        </div>
      }
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <BookmarkBadge def={badge.def} unlocked size={150} />
        <p className="font-serif text-[22px] font-black leading-tight text-ink">{badge.def.name}</p>
        <p className="text-[14px] leading-snug text-ink-2">{badge.how} pour le débloquer.</p>
        <p className="text-[12.5px] text-muted">{badge.def.id === "event-fri13" ? "Il ne se gagne qu'un vendredi 13, et c'est aujourd'hui." : "Il ne se gagne qu'un jour par an, et c'est aujourd'hui."}</p>
      </div>
    </Modal>
  );
}
