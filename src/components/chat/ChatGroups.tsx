"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "../../lib/auth-context";
import { messagePreview, shortTime } from "../../lib/chat";
import { GROUP_MAX, GROUP_MIN, createChatGroup, leaveChatGroup, type ChatGroup, type ChatPerson } from "../../lib/chatGroups";
import { AvatarImg, Modal } from "../ui";
import type { Friend } from "./NewConversation";

/** Deux portraits superposés, pour distinguer un groupe d'une conversation à deux. */
export function GroupAvatar({ members, me, className = "h-10 w-10" }: { members: ChatPerson[]; me?: string; className?: string }) {
  const [a, b] = members.filter((m) => m.id !== me);
  return (
    <span className={`relative block shrink-0 ${className}`} aria-hidden="true">
      {b && <AvatarImg url={b.avatar} name={b.name} className="absolute right-0 top-0 h-[68%] w-[68%] text-[10px]" />}
      <AvatarImg url={a?.avatar ?? null} name={a?.name ?? "?"} className={b ? "absolute bottom-0 left-0 h-[68%] w-[68%] text-[10px] ring-2 ring-paper" : "h-full w-full text-sm"} />
    </span>
  );
}

const GroupIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
    <circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M19 8v6M22 11h-6" />
  </svg>
);

export function CreateGroupButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-card">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-soft text-violet-deep"><GroupIcon /></span>
      <span className="min-w-0">
        <span className="block text-[14px] font-semibold text-violet-deep">Créer un groupe</span>
        <span className="block text-[12px] text-muted">De {GROUP_MIN} à {GROUP_MAX} personnes, toi compris</span>
      </span>
    </button>
  );
}

export function ChatGroupList({ groups, me, onSelect }: { groups: ChatGroup[]; me?: string; onSelect: (g: ChatGroup) => void }) {
  return (
    <ul className="flex flex-col">
      {groups.map((g) => (
        <li key={g.id}>
          <button type="button" onClick={() => onSelect(g)} className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-paper">
            <GroupAvatar members={g.members} me={me} />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className={`truncate text-[14px] text-ink ${g.unread ? "font-bold" : "font-semibold"}`}>{g.name}</span>
                {g.last && <span className="shrink-0 text-[11px] text-muted">{shortTime(g.last.at)}</span>}
              </span>
              <span className="flex items-center justify-between gap-2">
                <span className={`truncate text-[12.5px] ${g.unread ? "font-semibold text-ink" : "text-muted"}`}>{g.last ? `${g.last.author} : ${messagePreview(g.last.body)}` : `${g.members.length} personnes`}</span>
                {g.unread > 0 && <span className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-violet px-1 text-[10px] font-bold text-cream">{g.unread > 9 ? "9+" : g.unread}</span>}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Choix des membres (2 à 4 en plus de soi) et d'un nom facultatif. */
export function NewGroup({ friends, onCreated }: { friends: Friend[] | null; onCreated: (id: string) => void }) {
  const { user } = useAuth();
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const total = picked.length + 1;
  const full = total >= GROUP_MAX;
  const shown = (friends ?? []).filter((f) => !search || f.name.toLowerCase().includes(search.toLowerCase()));
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length + 1 >= GROUP_MAX ? p : [...p, id]));

  const create = async () => {
    if (!user?.id || busy || total < GROUP_MIN) return;
    setBusy(true);
    setError(null);
    const myName = user.user_metadata?.display_name || "Un membre";
    const r = await createChatGroup(user.id, myName, name, picked);
    setBusy(false);
    if ("error" in r) setError(r.error);
    else onCreated(r.id);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-2 px-3.5 pb-2 pt-3">
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Nom du groupe (facultatif)" aria-label="Nom du groupe"
          className="w-full rounded-xl border border-line bg-input px-3 py-2 text-[13.5px] text-ink outline-none focus:border-violet" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un ami" aria-label="Rechercher un ami"
          className="w-full rounded-xl border border-line bg-input px-3 py-2 text-[13.5px] text-ink outline-none focus:border-violet" />
        <p className="text-[12px] text-muted" aria-live="polite">
          {full ? `Groupe complet : ${GROUP_MAX} personnes maximum.` : total < GROUP_MIN ? `Choisis au moins ${GROUP_MIN - 1} amis (${GROUP_MAX - 1} maximum).` : `${total} personnes, toi compris.`}
        </p>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {friends === null ? <li className="py-6 text-center text-[12.5px] text-muted">Chargement…</li>
          : shown.length === 0 ? <li className="px-6 py-6 text-center text-[12.5px] text-muted">{friends.length ? "Personne ne correspond." : "Abonne-toi à des membres pour créer un groupe."}</li>
          : shown.map((f) => {
            const on = picked.includes(f.id);
            return (
              <li key={f.id}>
                <button type="button" role="checkbox" aria-checked={on} disabled={!on && full} onClick={() => toggle(f.id)} className="flex w-full items-center gap-3 px-3.5 py-2 text-left hover:bg-card disabled:opacity-40">
                  <AvatarImg url={f.avatar} name={f.name} className="h-9 w-9 shrink-0 text-sm" />
                  <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink">{f.name}</span>
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${on ? "border-violet bg-violet text-cream" : "border-line"}`}>{on ? "✓" : ""}</span>
                </button>
              </li>
            );
          })}
      </ul>
      <div className="shrink-0 border-t border-line p-3">
        {error && <p className="mb-2 text-[12px] font-medium text-danger">{error}</p>}
        <button type="button" onClick={() => void create()} disabled={busy || total < GROUP_MIN} className="w-full rounded-xl bg-violet py-2.5 text-[14px] font-semibold text-cream disabled:opacity-40">
          {busy ? "Création…" : "Créer le groupe"}
        </button>
      </div>
    </div>
  );
}

/** Membres du groupe, et bouton pour le quitter. */
export function GroupMembers({ group, me, onClose, onLeft }: { group: ChatGroup; me?: string; onClose: () => void; onLeft: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [failed, setFailed] = useState(false);
  const leave = async () => {
    if (!me) return;
    if (await leaveChatGroup(me, group.id)) onLeft();
    else setFailed(true);
  };
  return (
    <Modal open above onClose={onClose} title={group.name}>
      <ul className="flex flex-col">
        {group.members.map((m) => (
          <li key={m.id} className="border-b border-line/70">
            <Link href={m.id === me ? "/compte" : `/membre/${m.id}`} onClick={() => { onClose(); window.dispatchEvent(new Event("swena:close-chat")); }} className="flex items-center gap-3 py-2.5">
              <AvatarImg url={m.avatar} name={m.name} className="h-9 w-9 shrink-0 text-sm" />
              <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink">{m.id === me ? "Toi" : m.name}</span>
              <span aria-hidden className="text-muted">›</span>
            </Link>
          </li>
        ))}
      </ul>
      {failed && <p className="mt-3 text-[12px] font-medium text-danger">Impossible de quitter le groupe, réessaie.</p>}
      {confirm ? (
        <div className="mt-4 flex items-center gap-2">
          <button type="button" onClick={() => setConfirm(false)} className="flex-1 rounded-xl border border-line py-2.5 text-[13px] font-semibold text-ink-2">Annuler</button>
          <button type="button" onClick={() => void leave()} className="flex-1 rounded-xl bg-danger py-2.5 text-[13px] font-semibold text-white">Quitter</button>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirm(true)} className="mt-4 w-full rounded-xl border border-line py-2.5 text-[13px] font-semibold text-danger">Quitter le groupe</button>
      )}
    </Modal>
  );
}
