"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "../../../../lib/auth-context";
import { fetchChatGroups, type ChatGroup } from "../../../../lib/chatGroups";
import { useChatViewport } from "../../../../lib/useChatViewport";
import ChatThread from "../../../../components/chat/ChatThread";
import { GroupAvatar, GroupMembers } from "../../../../components/chat/ChatGroups";

// Groupe de discussion (3 à 5 personnes), en pleine page.
export default function GroupConversationPage() {
  const id = useParams().id as string;
  const { user } = useAuth();
  const me = user?.id;
  const router = useRouter();
  const [group, setGroup] = useState<ChatGroup | null | undefined>(undefined);
  const [info, setInfo] = useState(false);
  const frame = useChatViewport();

  useEffect(() => {
    if (!me) return;
    let off = false;
    fetchChatGroups(me, id).then((r) => { if (!off) setGroup(r.groups[0] ?? null); }).catch(() => { if (!off) setGroup(null); });
    return () => { off = true; };
  }, [me, id]);

  return (
    <div className={frame.className} style={frame.style}>
      <div className="flex items-center gap-3 border-b border-line pb-3">
        <Link href="/messages?onglet=groupes" className="text-xl leading-none text-muted hover:text-ink" aria-label="Retour aux messages">‹</Link>
        {group && (
          <button type="button" onClick={() => setInfo(true)} className="flex min-w-0 items-center gap-2.5 text-left">
            <GroupAvatar members={group.members} me={me} className="h-9 w-9" />
            <span className="min-w-0">
              <span className="block truncate font-serif text-[17px] font-bold leading-tight text-ink">{group.name}</span>
              <span className="block text-[11.5px] text-muted">{group.members.length} personnes</span>
            </span>
          </button>
        )}
      </div>
      {group ? <ChatThread key={group.id} group={group} />
        : <p className="py-16 text-center text-[13px] text-muted">{group === undefined ? "Chargement…" : "Ce groupe n'est pas accessible."}</p>}
      {group && info && <GroupMembers group={group} me={me} onClose={() => setInfo(false)} onLeft={() => router.replace("/messages?onglet=groupes")} />}
    </div>
  );
}
