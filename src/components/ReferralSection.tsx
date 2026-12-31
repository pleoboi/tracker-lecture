"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { InviteModal } from "./InviteShare";

// universe : présélectionne l'univers sur la page d'inscription (lien d'invitation manga)
export default function ReferralSection({ userId, universe }: { userId?: string; universe?: "manga" | "books" }) {
  const [count, setCount] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!userId) return;
    supabase
      .from("user_profiles")
      .select("id", { count: "exact", head: true })
      .eq("referred_by", userId)
      .then(({ count: c, error }) => setCount(error ? 0 : (c ?? 0)));
  }, [userId]);

  if (!userId) return null;

  return (
    <div className="flex flex-col gap-2.5 rounded-2xl border border-line bg-card p-4">
      <div>
        <p className="font-serif text-[15px] font-medium text-ink">Invite tes amis</p>
        <p className="mt-0.5 text-xs text-muted">
          {count === null
            ? "Chargement…"
            : count > 0
              ? `${count} ami${count > 1 ? "s" : ""} ${count > 1 ? "ont" : "a"} rejoint Swena grâce à toi.`
              : "Montre ton QR code ou envoie ton lien pour inviter des amis sur Swena."}
        </p>
      </div>
      <button
        onClick={() => setOpen(true)}
        className="w-full rounded-xl bg-violet py-2.5 text-[12.5px] font-semibold text-cream transition-opacity hover:opacity-90"
      >
        Partager mon QR code
      </button>
      <InviteModal open={open} onClose={close} userId={userId} universe={universe} />
    </div>
  );
}
