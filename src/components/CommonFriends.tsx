"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../lib/supabase";
import { mangaProfileHref } from "../lib/manga";
import { AvatarImg, Modal } from "./ui";

type P = { id: string; display_name: string; avatar_url: string | null };

/**
 * Amis en commun entre moi et le membre dont on regarde le profil : les
 * membres que nous suivons tous les deux. Toujours affiché sur le profil d'un
 * autre membre (même à zéro). Un clic ouvre la liste complète.
 */
export default function CommonFriends({
  meId,
  memberId,
  manga = false,
}: {
  meId: string;
  memberId: string;
  manga?: boolean;
}) {
  const [list, setList] = useState<P[] | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let off = false;
    (async () => {
      const [{ data: mine }, { data: theirs }] = await Promise.all([
        supabase.from("user_follows").select("following_id").eq("follower_id", meId),
        supabase.from("user_follows").select("following_id").eq("follower_id", memberId),
      ]);
      const mineIds = new Set(((mine ?? []) as { following_id: string }[]).map((r) => r.following_id));
      const ids = ((theirs ?? []) as { following_id: string }[])
        .map((r) => r.following_id)
        .filter((id) => mineIds.has(id) && id !== meId && id !== memberId);
      if (!ids.length) { if (!off) setList([]); return; }
      const { data: profs } = await supabase.from("user_profiles").select("id, display_name, avatar_url").in("id", ids);
      if (!off) setList(((profs ?? []) as P[]).sort((a, b) => a.display_name.localeCompare(b.display_name, "fr")));
    })().catch(() => { if (!off) setList([]); });
    return () => { off = true; };
  }, [meId, memberId]);

  if (list === null) return null;

  // Ligne discrète : de petites photos et un texte, sans cadre ni fond
  const tone = manga ? "text-ink" : "text-muted";

  if (list.length === 0) {
    return <p className={`text-[12px] ${tone}`}>Aucun ami en commun</p>;
  }

  const label = `${list.length} ami${list.length > 1 ? "s" : ""} en commun`;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-2 text-[12px] font-medium ${tone} transition-colors duration-[140ms] hover:text-violet-deep`}
      >
        <span className="flex shrink-0 -space-x-1.5">
          {list.slice(0, 3).map((p) => (
            <AvatarImg key={p.id} url={p.avatar_url} name={p.display_name} className="h-5 w-5 text-[9px] ring-2 ring-[var(--color-violet-soft)]" />
          ))}
        </span>
        <span className="underline decoration-line underline-offset-[3px]">{label}</span>
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="Amis en commun">
        <ul className="flex flex-col gap-2">
          {list.map((p) => (
            <li key={p.id}>
              <Link
                href={manga ? mangaProfileHref(p.id) : `/membre/${p.id}`}
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 rounded-2xl border border-line bg-card px-3.5 py-2.5 transition-colors hover:border-violet/50"
              >
                <AvatarImg url={p.avatar_url} name={p.display_name} className="h-9 w-9 text-sm" />
                <span className="min-w-0 flex-1 truncate font-serif text-[15px] font-semibold text-ink">{p.display_name}</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4 shrink-0 text-muted" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </Link>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}
