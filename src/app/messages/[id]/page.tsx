"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { supabase } from "../../../lib/supabase";
import { AvatarImg } from "../../../components/ui";
import ChatThread from "../../../components/chat/ChatThread";

// Conversation avec un membre, en pleine page. `?u=manga` : version manga (on n'y envoie que des mangas).
function ConversationInner() {
  const otherId = useParams().id as string;
  const params = useSearchParams();
  const manga = params.get("u") === "manga";
  const draft = params.get("texte") ?? "";
  const [other, setOther] = useState<{ name: string; avatar: string | null } | null>(null);

  // Mobile : la conversation occupe exactement la zone visible (clavier exclu), comme WhatsApp.
  // Sur iPhone le clavier ne réduit pas la page : il la fait glisser vers le haut, et l'en-tête, le fil
  // et la saisie se retrouvaient décalés (le message qu'on vient d'envoyer passait sous le clavier).
  const [vv, setVv] = useState<{ top: number; height: number; kb: boolean } | null>(null);
  useEffect(() => {
    const v = window.visualViewport;
    const mq = window.matchMedia("(max-width: 767px)");
    if (!v) return;
    const update = () => {
      if (!mq.matches) { setVv(null); return; }
      if (v.offsetTop !== 0 || window.scrollY !== 0) window.scrollTo(0, 0);
      setVv({ top: v.offsetTop, height: v.height, kb: window.innerHeight - v.height > 120 });
    };
    update();
    v.addEventListener("resize", update);
    v.addEventListener("scroll", update);
    mq.addEventListener("change", update);
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      v.removeEventListener("resize", update);
      v.removeEventListener("scroll", update);
      mq.removeEventListener("change", update);
      document.documentElement.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    supabase.from("user_profiles").select("display_name, avatar_url").eq("id", otherId).single().then(({ data }) => {
      const p = data as { display_name?: string; avatar_url?: string | null } | null;
      setOther({ name: p?.display_name ?? "Membre", avatar: p?.avatar_url ?? null });
    });
  }, [otherId]);

  return (
    <div
      className={vv ? "fixed inset-x-0 z-[70] flex flex-col bg-paper px-5 pt-3" : "flex h-[calc(100dvh-190px)] flex-col pt-3 md:h-[calc(100dvh-140px)]"}
      style={vv ? { top: vv.top, height: vv.height, paddingTop: "max(var(--sat), 0.75rem)", paddingBottom: vv.kb ? 6 : "max(env(safe-area-inset-bottom), 10px)" } : undefined}
    >
      <div className="flex items-center gap-3 border-b border-line pb-3">
        <Link href="/messages" className="text-xl leading-none text-muted hover:text-ink" aria-label="Retour aux messages">‹</Link>
        <Link href={manga ? `/manga/membre/${otherId}` : `/membre/${otherId}`} className="flex min-w-0 items-center gap-2.5">
          <AvatarImg url={other?.avatar} name={other?.name ?? "?"} className="h-9 w-9 text-sm" />
          <span className="truncate font-serif text-[17px] font-bold text-ink">{other?.name ?? ""}</span>
        </Link>
      </div>
      <ChatThread otherId={otherId} otherName={other?.name} manga={manga} initialText={draft} />
    </div>
  );
}

export default function ConversationPage() {
  return (
    <Suspense fallback={null}>
      <ConversationInner />
    </Suspense>
  );
}
