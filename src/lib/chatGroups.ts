import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";
import { useAuth } from "./auth-context";
import { notifyUser } from "./push.client";
import { MAX_MESSAGE, messagePreview, type DirectMessage } from "./chat";

// Petits groupes entre amis (migration v64), à ne pas confondre avec les salons des book clubs.
export const GROUP_MIN = 3;
export const GROUP_MAX = 5;

export type ChatPerson = { id: string; name: string; avatar: string | null };
export type ChatGroup = { id: string; name: string; members: ChatPerson[]; last: { body: string; at: string; author: string } | null; unread: number; sortAt: string };
export type GroupMessage = { id: number; group_id: string; sender_id: string; body: string; created_at: string };

/** Le fil de discussion est le même que pour une conversation à deux. */
export const asThreadMessage = (m: GroupMessage): DirectMessage => ({ id: m.id, sender_id: m.sender_id, recipient_id: "", body: m.body, created_at: m.created_at, read_at: null });

/** Nom donné au groupe, sinon les prénoms des autres membres. */
const titleOf = (name: string | null, members: ChatPerson[], me: string) =>
  name || members.filter((m) => m.id !== me).map((m) => m.name.split(" ")[0]).join(", ") || "Groupe";

type Loaded = { available: boolean; groups: ChatGroup[] };

export async function fetchChatGroups(me: string, only?: string): Promise<Loaded> {
  let q = supabase.from("chat_group_members").select("group_id, last_read_at").eq("user_id", me);
  if (only) q = q.eq("group_id", only);
  const { data: mine, error } = await q;
  // Table pas encore créée : la fonction reste masquée. Autre erreur (réseau) : on la laisse remonter.
  if (error) { if (/chat_group|PGRST205|42P01/.test(`${error.code} ${error.message}`)) return { available: false, groups: [] }; throw error; }
  const rows = (mine ?? []) as { group_id: string; last_read_at: string }[];
  if (!rows.length) return { available: true, groups: [] };
  const ids = rows.map((r) => r.group_id);
  const [g, m, ms] = await Promise.all([
    supabase.from("chat_groups").select("id, name, created_at").in("id", ids),
    supabase.from("chat_group_members").select("group_id, user_id, joined_at").in("group_id", ids).order("joined_at"),
    supabase.from("chat_group_messages").select("*").in("group_id", ids).order("created_at", { ascending: false }).limit(300),
  ]);
  if (g.error || m.error || ms.error) throw g.error ?? m.error ?? ms.error;
  const mem = (m.data ?? []) as { group_id: string; user_id: string }[];
  const msgs = (ms.data ?? []) as GroupMessage[];
  const uids = [...new Set([...mem.map((x) => x.user_id), ...msgs.map((x) => x.sender_id)])];
  const { data: profs } = await supabase.from("user_profiles").select("id, display_name, avatar_url").in("id", uids);
  const pm = new Map(((profs ?? []) as { id: string; display_name: string | null; avatar_url: string | null }[]).map((p) => [p.id, { id: p.id, name: p.display_name || "Membre", avatar: p.avatar_url }]));
  const person = (id: string): ChatPerson => pm.get(id) ?? { id, name: "Membre", avatar: null };
  const read = new Map(rows.map((r) => [r.group_id, r.last_read_at]));
  const groups = ((g.data ?? []) as { id: string; name: string | null; created_at: string }[]).map((x) => {
    const members = mem.filter((y) => y.group_id === x.id).map((y) => person(y.user_id));
    const own = msgs.filter((y) => y.group_id === x.id);
    const last = own[0];
    return {
      id: x.id, members, name: titleOf(x.name, members, me),
      last: last ? { body: last.body, at: last.created_at, author: last.sender_id === me ? "Toi" : person(last.sender_id).name } : null,
      unread: own.filter((y) => y.sender_id !== me && Date.parse(y.created_at) > Date.parse(read.get(x.id) ?? "")).length,
      sortAt: last?.created_at ?? x.created_at,
    };
  });
  return { available: true, groups: groups.sort((a, b) => Date.parse(b.sortAt) - Date.parse(a.sortAt)) };
}

/** Mes groupes, rafraîchis à chaque message reçu, envoyé ou lu, et quand on revient sur l'appli. */
export function useChatGroups() {
  const { user } = useAuth();
  const me = user?.id;
  const [state, setState] = useState<Loaded & { loading: boolean }>({ available: false, groups: [], loading: true });
  const load = useCallback(() => {
    if (!me) return;
    fetchChatGroups(me).then((r) => setState({ ...r, loading: false })).catch(() => setState((s) => ({ ...s, loading: false })));
  }, [me]);
  useEffect(() => {
    load();
    const onVisible = () => { if (!document.hidden) load(); };
    window.addEventListener("swena:chat-groups", load);
    window.addEventListener("swena:group-message", load);
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.removeEventListener("swena:chat-groups", load); window.removeEventListener("swena:group-message", load); document.removeEventListener("visibilitychange", onVisible); };
  }, [load]);
  return { ...state, unread: state.groups.reduce((s, g) => s + g.unread, 0) };
}

const changed = () => window.dispatchEvent(new Event("swena:chat-groups"));

export async function createChatGroup(meId: string, myName: string, name: string, others: string[]): Promise<{ id: string } | { error: string }> {
  const { data, error } = await supabase.rpc("create_chat_group", { group_name: name.trim() || null, member_ids: others });
  if (error || !data) return { error: /3 à 5|abonn/.test(error?.message ?? "") ? error!.message + "." : "Le groupe n'a pas été créé, réessaie." };
  others.forEach((id) => notifyUser(id, "Swena", `${myName} t'a ajouté au groupe${name.trim() ? ` «${name.trim()}»` : " de discussion"}`, `/messages/groupe/${data}`, "messages"));
  changed();
  return { id: data as string };
}

export async function sendGroupMessage(meId: string, myName: string, group: Pick<ChatGroup, "id" | "name" | "members">, text: string): Promise<DirectMessage | null> {
  const body = text.trim().slice(0, MAX_MESSAGE);
  if (!body) return null;
  const { data, error } = await supabase.from("chat_group_messages").insert({ group_id: group.id, sender_id: meId, body }).select().single();
  if (error) return null;
  const p = messagePreview(body);
  group.members.filter((m) => m.id !== meId).forEach((m) =>
    notifyUser(m.id, group.name.length > 40 ? "Swena" : group.name, `${myName} : ${p.length > 90 ? p.slice(0, 90) + "…" : p}`, `/messages/groupe/${group.id}`, "messages"));
  changed();
  return asThreadMessage(data as GroupMessage);
}

export async function markGroupRead(meId: string, groupId: string) {
  await supabase.from("chat_group_members").update({ last_read_at: new Date().toISOString() }).eq("group_id", groupId).eq("user_id", meId);
  changed();
}

export async function leaveChatGroup(meId: string, groupId: string): Promise<boolean> {
  const { error } = await supabase.from("chat_group_members").delete().eq("group_id", groupId).eq("user_id", meId);
  if (!error) changed();
  return !error;
}
