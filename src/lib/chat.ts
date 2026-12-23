import { supabase } from "./supabase";
import { notifyUser } from "./push.client";

// Messagerie privée entre membres (table direct_messages, migration v44).
export type DirectMessage = {
  id: number;
  sender_id: string;
  recipient_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
};

export const MAX_MESSAGE = 1000;

// Un message peut porter un livre, une série manga ou une photo. Stocké en tête du texte
// (« ⟦livre:12⟧Je te recommande… », « ⟦photo:chemin⟧légende ») pour ne pas toucher à la base.
const TAG = /^⟦(livre|manga):(\d+)⟧/;
const PHOTO_TAG = /^⟦photo:([0-9a-f-]{36}\/[0-9]+-[0-9a-f]+\.jpg)⟧/;
/** GIF ou sticker : adresse Giphy (https://mediaN.giphy.com/…). */
const GIF_TAG = /^⟦gif:(https:\/\/media\d*\.giphy\.com\/[^\s⟦⟧]+)⟧/;
export const gifMessage = (url: string) => `⟦gif:${url}⟧`;
export const bookMessage = (bookId: number, text: string) => `⟦livre:${bookId}⟧${text}`;
export const mangaMessage = (mangaId: number, text: string) => `⟦manga:${mangaId}⟧${text}`;
export const photoMessage = (path: string, text = "") => `⟦photo:${path}⟧${text}`;
export function parseMessage(body: string): { bookId: number | null; mangaId: number | null; photo: string | null; gif: string | null; text: string } {
  const g = body.match(GIF_TAG);
  if (g) return { bookId: null, mangaId: null, photo: null, gif: g[1], text: body.slice(g[0].length) };
  const p = body.match(PHOTO_TAG);
  if (p) return { bookId: null, mangaId: null, photo: p[1], gif: null, text: body.slice(p[0].length) };
  const m = body.match(TAG);
  if (!m) return { bookId: null, mangaId: null, photo: null, gif: null, text: body };
  const id = Number(m[2]);
  return { bookId: m[1] === "livre" ? id : null, mangaId: m[1] === "manga" ? id : null, photo: null, gif: null, text: body.slice(m[0].length) };
}

/** Texte court d'un message pour les listes et les notifications. */
export function messagePreview(body: string): string {
  const p = parseMessage(body);
  if (p.gif) return "GIF";
  if (p.photo) return p.text ? `Photo · ${p.text}` : "Photo";
  return p.text;
}

export async function sendDirectMessage(fromId: string, fromName: string, toId: string, text: string): Promise<DirectMessage | null> {
  const body = text.trim().slice(0, MAX_MESSAGE);
  if (!body) return null;
  const { data, error } = await supabase
    .from("direct_messages")
    .insert({ sender_id: fromId, recipient_id: toId, body })
    .select()
    .single();
  if (error) return null;
  const preview = messagePreview(body);
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("swena:message-sent"));
  notifyUser(toId, "Swena", `${fromName} : ${preview.length > 90 ? preview.slice(0, 90) + "…" : preview}`, `/messages/${fromId}`, "messages");
  return data as DirectMessage;
}

export async function markConversationRead(meId: string, otherId: string) {
  await supabase
    .from("direct_messages")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", meId)
    .eq("sender_id", otherId)
    .is("read_at", null);
  window.dispatchEvent(new CustomEvent("swena:messages-read"));
}

export async function unreadCount(meId: string): Promise<number> {
  const { count } = await supabase
    .from("direct_messages")
    .select("id", { count: "exact", head: true })
    .eq("recipient_id", meId)
    .is("read_at", null);
  return count ?? 0;
}

/** Heure courte : "14:32" aujourd'hui, "hier", sinon "12 nov." */
export function shortTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "hier";
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

// ---------- Réactions (table message_reactions, migration v49) ----------

/** Les réactions proposées : un pouce et quelques autres. */
export const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const;

export type Reaction = { message_id: number; user_id: string; emoji: string };

// ---------- Photos privées ----------

async function authHeader(): Promise<Record<string, string>> {
  const { data: { session } } = await supabase.auth.getSession();
  return { Authorization: `Bearer ${session?.access_token ?? ""}` };
}

/** Réduit une photo (1600 px max, JPEG). Le ré-encodage retire aussi les données de position (EXIF). */
export async function shrinkImage(file: File, max = 1600): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Cette photo ne peut pas être lue. Choisis une image JPG ou PNG."));
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Impossible de préparer la photo.");
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (!blob) throw new Error("Impossible de préparer la photo.");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Envoie une photo dans l'espace privé de la messagerie ; renvoie son chemin. */
export async function uploadChatPhoto(blob: Blob): Promise<string> {
  const form = new FormData();
  form.append("file", new File([blob], "photo.jpg", { type: "image/jpeg" }));
  const res = await fetch("/api/chat/photo", { method: "POST", headers: await authHeader(), body: form });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.path) throw new Error(json.error ?? "La photo n'est pas partie, réessaie.");
  return json.path as string;
}

// Les adresses de photos sont temporaires (1 h) et réservées aux deux personnes de la conversation.
const urlCache = new Map<string, { url: string; until: number }>();
export async function getPhotoUrl(path: string): Promise<string | null> {
  const hit = urlCache.get(path);
  if (hit && hit.until > Date.now()) return hit.url;
  const res = await fetch(`/api/chat/photo-url?path=${encodeURIComponent(path)}`, { headers: await authHeader() });
  if (!res.ok) return null;
  const json = (await res.json().catch(() => ({}))) as { url?: string };
  if (!json.url) return null;
  urlCache.set(path, { url: json.url, until: Date.now() + 50 * 60 * 1000 });
  return json.url;
}
