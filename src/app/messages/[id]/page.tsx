"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { supabase } from "../../../lib/supabase";
import { useChatViewport } from "../../../lib/useChatViewport";
import { AvatarImg } from "../../../components/ui";
import ChatThread from "../../../components/chat/ChatThread";

// Conversation avec un membre, en pleine page. `?u=manga` : version manga (on n'y envoie que des mangas).
function ConversationInner() {
  const otherId = useParams().id as string;
  const params = useSearchParams();
  const manga = params.get("u") === "manga";
  const draft = params.get("texte") ?? "";
  const [other, setOther] = useState<{ name: string; avatar: string | null } | null>(null);

  const frame = useChatViewport();

  useEffect(() => {
    supabase.from("user_profiles").select("display_name, avatar_url").eq("id", otherId).single().then(({ data }) => {
      const p = data as { display_name?: string; avatar_url?: string | null } | null;
      setOther({ name: p?.display_name ?? "Membre", avatar: p?.avatar_url ?? null });
    });
  }, [otherId]);

  return (
    <div
      className={frame.className}
      style={frame.style}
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
