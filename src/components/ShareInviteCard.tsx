"use client";

import { useCallback, useState } from "react";
import { InviteModal } from "./InviteShare";

/** Bloc de fin d'accueil : ouvre la fenêtre d'invitation (QR code et lien personnel). */
export default function ShareInviteCard({ userId, universe }: { userId?: string; universe: "books" | "manga" }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const manga = universe === "manga";

  if (!userId) return null;

  return (
    <section className={`flex flex-wrap items-center gap-3 px-4 py-3 ${manga ? "manga-panel" : "rounded-2xl border border-line bg-card"}`}>
      <p className="min-w-0 flex-1 text-[13.5px] font-semibold leading-snug text-ink">Swena, c&apos;est mieux entre amis</p>
      <button
        onClick={() => setOpen(true)}
        className={`btn-press shrink-0 rounded-xl px-4 py-2 text-[13px] font-bold text-cream ${
          manga ? "border-2 border-ink bg-violet" : "bg-violet transition-opacity hover:opacity-90"
        }`}
      >
        Partager
      </button>
      <InviteModal open={open} onClose={close} userId={userId} universe={universe} />
    </section>
  );
}
