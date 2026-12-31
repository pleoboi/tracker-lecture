"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AvatarImg, Modal } from "./ui";
import type { Liker } from "../lib/likers";

/** Liste des membres qui ont aimé une citation, une activité ou une critique. */
export default function Likers({ title, load, me, onClose, above = false }: { title: string; load: () => Promise<Liker[]>; me?: string | null; onClose: () => void; above?: boolean }) {
  const [people, setPeople] = useState<Liker[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let off = false;
    load().then((p) => { if (!off) setPeople(p); }).catch(() => { if (!off) setFailed(true); });
    return () => { off = true; };
    // Chargée une fois, à l'ouverture
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Modal open onClose={onClose} title={title} above={above}>
      {failed ? (
        <p className="py-6 text-center text-[13px] text-muted">Impossible de charger la liste. Réessaie dans un instant.</p>
      ) : !people ? (
        <p className="py-6 text-center text-[13px] text-muted">Chargement…</p>
      ) : people.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-muted">Personne pour l&apos;instant.</p>
      ) : (
        <ul className="flex flex-col">
          {people.map((p) => (
            <li key={p.id} className="border-b border-line/70 last:border-b-0">
              <Link href={p.id === me ? "/compte" : `/membre/${p.id}`} onClick={onClose} className="flex items-center gap-3 py-3">
                <AvatarImg url={p.avatar} name={p.name} className="h-9 w-9 shrink-0 text-[12px]" />
                <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink">{p.id === me ? "Toi" : p.name}</span>
                <span aria-hidden className="text-muted">›</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
