"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth-context";
import Link from "next/link";
import {
  MAX_MESSAGE, REACTIONS, getPhotoUrl, gifMessage, markConversationRead, parseMessage, photoMessage, sendDirectMessage,
  shrinkImage, uploadChatPhoto, type DirectMessage, type Reaction,
} from "../../lib/chat";
import { asThreadMessage, markGroupRead, sendGroupMessage, type ChatGroup, type GroupMessage } from "../../lib/chatGroups";
import QuickActions from "./QuickActions";
import GifPicker from "./GifPicker";

type Attached = { id: number; title: string; cover_url: string | null };
const attachCache = new Map<string, Attached | null>();

/** Livre ou série jointe à un message : couverture au-dessus du texte, un clic ouvre la fiche. */
function BookAttachment({ body, mine }: { body: string; mine: boolean }) {
  const { bookId, mangaId } = parseMessage(body);
  const kind = bookId != null ? "livre" : mangaId != null ? "manga" : null;
  const id = bookId ?? mangaId;
  const cacheKey = kind && id != null ? `${kind}:${id}` : null;
  const [item, setItem] = useState<Attached | null | undefined>(cacheKey ? attachCache.get(cacheKey) : null);
  useEffect(() => {
    if (!cacheKey || !kind || id == null || attachCache.has(cacheKey)) return;
    let alive = true;
    supabase.from(kind === "livre" ? "books" : "mangas").select("id, title, cover_url").eq("id", id).maybeSingle().then(({ data }) => {
      const b = (data as Attached | null) ?? null;
      attachCache.set(cacheKey, b);
      if (alive) setItem(b);
    });
    return () => { alive = false; };
  }, [cacheKey, kind, id]);
  if (!cacheKey || item === null) return null;
  return (
    <Link
      href={kind === "manga" ? `/manga/${id}` : `/livre/${id}`}
      onClick={() => window.dispatchEvent(new Event("swena:close-chat"))}
      className={`mb-2 block w-[132px] max-w-full overflow-hidden rounded-xl shadow-md transition-transform duration-[140ms] ease-[cubic-bezier(0.32,0.72,0,1)] hover:scale-[1.03] active:scale-[0.97] ${mine ? "ring-1 ring-cream/30" : "ring-1 ring-line"}`}
      aria-label={item ? `Voir la fiche de ${item.title}` : "Voir la fiche"}
    >
      {item === undefined ? (
        <span className="block aspect-[2/3] w-full animate-pulse bg-black/10" />
      ) : item.cover_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.cover_url} alt={item.title} className="aspect-[2/3] w-full object-cover" />
      ) : (
        <span className="flex aspect-[2/3] w-full items-center justify-center bg-violet-soft p-2 text-center font-serif text-[12px] font-semibold text-violet-deep">{item.title}</span>
      )}
    </Link>
  );
}

/** Photo privée d'un message : adresse temporaire réservée aux deux personnes de la conversation. */
function PhotoAttachment({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let alive = true;
    getPhotoUrl(path).then((u) => { if (alive) setUrl(u); }).catch(() => { if (alive) setUrl(null); });
    return () => { alive = false; };
  }, [path]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (url === undefined) return <span className="block h-[160px] w-[200px] max-w-full animate-pulse rounded-xl bg-black/10" />;
  if (url === null) return <span className="block rounded-xl bg-black/10 px-3 py-6 text-center text-[12px] text-muted">Photo indisponible</span>;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Agrandir la photo" className="block max-w-full overflow-hidden rounded-xl transition-transform duration-[140ms] hover:scale-[1.02] active:scale-[0.98]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="Photo envoyée dans la conversation" className="max-h-[260px] w-auto max-w-full object-cover" draggable={false} />
      </button>
      {open && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[400] flex items-center justify-center bg-ink/85 p-4" onClick={() => setOpen(false)} role="dialog" aria-label="Photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="Photo envoyée dans la conversation" className="max-h-full max-w-full rounded-xl object-contain" />
          <button type="button" aria-label="Fermer" onClick={() => setOpen(false)} className="absolute right-4 top-[max(1rem,var(--sat))] flex h-10 w-10 items-center justify-center rounded-full bg-paper/90 text-ink">✕</button>
        </div>,
        document.body,
      )}
    </>
  );
}

function dayLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Aujourd'hui";
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Hier";
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}

const SmileIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
    <circle cx="12" cy="12" r="9" /><path d="M8.5 14.2a4.2 4.2 0 0 0 7 0" /><path d="M9 9.5h.01M15 9.5h.01" />
  </svg>
);
const ImageIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]" aria-hidden="true">
    <rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="1.6" /><path d="m21 16-5-5-8 8" />
  </svg>
);
const CameraIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]" aria-hidden="true">
    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" /><circle cx="12" cy="13" r="4" />
  </svg>
);

/** Fil d'une conversation (bulles + saisie), utilisé en pleine page et dans le dock : avec un membre (`otherId`) ou dans un groupe (`group`). */
export default function ChatThread({ otherId = "", group, otherName, compact = false, manga = false, initialText = "" }: { otherId?: string; group?: ChatGroup; otherName?: string; compact?: boolean; manga?: boolean; initialText?: string }) {
  const { user } = useAuth();
  const me = user?.id;
  const myName = user?.user_metadata?.display_name || user?.email?.split("@")[0] || "Un membre";
  const [msgs, setMsgs] = useState<DirectMessage[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [text, setText] = useState(initialText);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  // Réactions
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [reactionsOn, setReactionsOn] = useState(true);
  const [pickerFor, setPickerFor] = useState<number | null>(null);
  const [pickerBelow, setPickerBelow] = useState(false);
  const idsRef = useRef<number[]>([]);
  const reactionsOffRef = useRef(false);
  const reactionTable = group ? "chat_group_message_reactions" : "message_reactions";

  // Photo en attente d'envoi
  const [photo, setPhoto] = useState<{ file: File; preview: string } | null>(null);
  const [attachMenu, setAttachMenu] = useState(false);
  const [gifOpen, setGifOpen] = useState(false);
  const galleryInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const touch = useMemo(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches, []);

  const groupId = group?.id;
  const load = useCallback(async () => {
    if (!me) return;
    if (groupId) {
      // Les 500 derniers, remis dans l'ordre
      const { data } = await supabase.from("chat_group_messages").select("*").eq("group_id", groupId).order("created_at", { ascending: false }).limit(500);
      setMsgs(((data ?? []) as GroupMessage[]).reverse().map(asThreadMessage));
      setLoaded(true);
      void markGroupRead(me, groupId);
      return;
    }
    const { data } = await supabase
      .from("direct_messages")
      .select("*")
      .or(`and(sender_id.eq.${me},recipient_id.eq.${otherId}),and(sender_id.eq.${otherId},recipient_id.eq.${me})`)
      .order("created_at", { ascending: true })
      .limit(500);
    setMsgs((data as DirectMessage[]) ?? []);
    setLoaded(true);
    void markConversationRead(me, otherId);
  }, [me, otherId, groupId]);

  useEffect(() => { void load(); }, [load]);

  // Message de groupe reçu en direct ; au retour sur l'appli, on recharge ce qu'on a manqué
  useEffect(() => {
    if (!groupId || !me) return;
    const onMsg = (e: Event) => {
      const m = (e as CustomEvent<GroupMessage>).detail;
      if (m.group_id !== groupId || m.sender_id === me) return;
      setMsgs((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, asThreadMessage(m)]));
      void markGroupRead(me, groupId);
    };
    const onVisible = () => { if (!document.hidden) void load(); };
    window.addEventListener("swena:group-message", onMsg);
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.removeEventListener("swena:group-message", onMsg); document.removeEventListener("visibilitychange", onVisible); };
  }, [groupId, me, load]);

  // Message reçu en direct (relayé par le dock global)
  useEffect(() => {
    const onMsg = (e: Event) => {
      const m = (e as CustomEvent<DirectMessage>).detail;
      if (groupId || m.sender_id !== otherId || !me) return;
      setMsgs((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
      void markConversationRead(me, otherId);
    };
    window.addEventListener("swena:message-received", onMsg);
    return () => window.removeEventListener("swena:message-received", onMsg);
  }, [me, otherId, groupId]);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs.length, loaded]);

  // Le clavier s'ouvre ou se ferme : on recolle le fil sur le dernier message
  useEffect(() => {
    const v = window.visualViewport;
    if (!v) return;
    const down = () => requestAnimationFrame(() => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight; });
    v.addEventListener("resize", down);
    return () => v.removeEventListener("resize", down);
  }, []);

  // Réactions : chargées avec le fil, puis rafraîchies toutes les 30 s tant que l'onglet est visible
  // (et dès qu'on revient sur l'onglet) : pas de requêtes inutiles quand l'appli est en arrière-plan
  useEffect(() => { idsRef.current = msgs.map((m) => m.id); }, [msgs]);
  const loadReactions = useCallback(async () => {
    const ids = idsRef.current;
    if (!ids.length || reactionsOffRef.current) return;
    const { data, error: err } = await supabase.from(reactionTable).select("message_id, user_id, emoji").in("message_id", ids);
    if (err) { reactionsOffRef.current = true; setReactionsOn(false); return; } // table pas encore créée : on masque la fonction
    setReactions((data ?? []) as Reaction[]);
  }, [reactionTable]);
  useEffect(() => {
    if (!msgs.length) return;
    void loadReactions();
    const t = setInterval(() => { if (!document.hidden) void loadReactions(); }, 30000);
    const onVisible = () => { if (!document.hidden) void loadReactions(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVisible); };
  }, [msgs.length, loadReactions]);

  // Fermer le sélecteur d'emoji en touchant ailleurs
  useEffect(() => {
    if (pickerFor == null) return;
    const close = (e: Event) => { if (!(e.target as HTMLElement).closest("[data-reaction-ui]")) setPickerFor(null); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [pickerFor]);

  const react = async (m: DirectMessage, emoji: string) => {
    if (!me) return;
    setPickerFor(null);
    const mineNow = reactions.find((r) => r.message_id === m.id && r.user_id === me);
    if (mineNow && mineNow.emoji === emoji) {
      setReactions((prev) => prev.filter((r) => !(r.message_id === m.id && r.user_id === me)));
      const { error: err } = await supabase.from(reactionTable).delete().eq("message_id", m.id).eq("user_id", me);
      if (err) void loadReactions();
    } else {
      setReactions((prev) => [...prev.filter((r) => !(r.message_id === m.id && r.user_id === me)), { message_id: m.id, user_id: me, emoji }]);
      const { error: err } = await supabase.from(reactionTable).upsert({ message_id: m.id, user_id: me, emoji }, { onConflict: "message_id,user_id" });
      if (err) void loadReactions();
    }
  };

  const input = useRef<HTMLTextAreaElement>(null);

  const deliver = async (body: string) => {
    if (!me || !body.trim()) return false;
    setError(null);
    const m = group ? await sendGroupMessage(me, myName, group, body) : await sendDirectMessage(me, myName, otherId, body);
    if (!m) { setError("Le message n'est pas parti, réessaie."); return false; }
    setMsgs((prev) => [...prev, m]);
    return true;
  };

  const clearPhoto = () => {
    setPhoto((p) => { if (p) URL.revokeObjectURL(p.preview); return null; });
  };

  const pickPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    setAttachMenu(false);
    if (!file) return;
    if (!file.type.startsWith("image/")) { setError("Choisis une image (JPG ou PNG)."); return; }
    setError(null);
    setPhoto((p) => { if (p) URL.revokeObjectURL(p.preview); return { file, preview: URL.createObjectURL(file) }; });
  };

  const send = async () => {
    if (sending || (!photo && !text.trim())) return;
    setSending(true);
    setError(null);
    try {
      let body = text.trim();
      if (photo) {
        const blob = await shrinkImage(photo.file);
        const path = await uploadChatPhoto(blob);
        body = photoMessage(path, body);
      }
      const ok = await deliver(body);
      if (ok) { setText(""); clearPhoto(); }
    } catch (e) {
      setError(e instanceof Error ? e.message : "La photo n'est pas partie, réessaie.");
    }
    setSending(false);
  };

  const prefill = (t: string) => {
    setText(t);
    requestAnimationFrame(() => { const el = input.current; if (el) { el.focus(); el.setSelectionRange(t.length, t.length); } });
  };

  const lastMine = [...msgs].reverse().find((m) => m.sender_id === me);
  const bubble = compact ? "text-[13.5px] px-3 py-1.5" : "text-[14px] px-3.5 py-2";

  const byMessage = useMemo(() => {
    const map = new Map<number, Map<string, { count: number; mine: boolean }>>();
    for (const r of reactions) {
      const perMsg = map.get(r.message_id) ?? new Map<string, { count: number; mine: boolean }>();
      const cur = perMsg.get(r.emoji) ?? { count: 0, mine: false };
      perMsg.set(r.emoji, { count: cur.count + 1, mine: cur.mine || r.user_id === me });
      map.set(r.message_id, perMsg);
    }
    return map;
  }, [reactions, me]);

  // Groupe : qui a réagi, « Toi » en premier
  const reactedBy = (messageId: number, emoji: string) => {
    if (!group) return "";
    const ids = reactions.filter((r) => r.message_id === messageId && r.emoji === emoji).map((r) => r.user_id);
    return ids.sort((a, b) => Number(b === me) - Number(a === me))
      .map((id) => (id === me ? "Toi" : group.members.find((p) => p.id === id)?.name ?? "Ancien membre")).join(", ");
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={scroller} className={`min-h-0 flex-1 overflow-y-auto ${compact ? "px-3 py-3" : "py-4"}`}>
        {loaded && msgs.length === 0 && (
          <p className="mt-10 text-center text-[13px] text-muted">Dis bonjour{group ? " au groupe" : otherName ? ` à ${otherName}` : ""} !</p>
        )}
        <div className="flex flex-col gap-1.5">
          {msgs.map((m, i) => {
            const mine = m.sender_id === me;
            const parsed = parseMessage(m.body);
            const newDay = i === 0 || new Date(msgs[i - 1].created_at).toDateString() !== new Date(m.created_at).toDateString();
            const chips = byMessage.get(m.id);
            // Groupe : le nom de l'auteur au-dessus de son premier message d'affilée
            const author = group && !mine && (newDay || msgs[i - 1].sender_id !== m.sender_id) ? group.members.find((p) => p.id === m.sender_id)?.name ?? "Ancien membre" : null;
            const time = new Date(m.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
            return (
              <div key={m.id}>
                {newDay && <p className="my-3 text-center text-[11px] font-semibold capitalize text-muted">{dayLabel(m.created_at)}</p>}
                {author && <p className="mb-0.5 mt-1.5 pl-1 text-[11.5px] font-semibold text-violet-deep">{author}</p>}
                <div className={`group relative flex items-end gap-1.5 ${mine ? "flex-row-reverse" : "flex-row"}`}>
                  <div
                    onDoubleClick={() => { if (reactionsOn) void react(m, "👍"); }}
                    className={`max-w-[80%] whitespace-pre-wrap break-words rounded-2xl leading-snug ${(parsed.photo || parsed.gif) && !parsed.text ? "p-1.5" : bubble} ${
                      mine ? "rounded-br-md bg-violet text-cream" : "rounded-bl-md border border-line bg-card text-ink"}`}
                  >
                    <BookAttachment body={m.body} mine={mine} />
                    {parsed.gif && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={parsed.gif} alt="GIF" loading="lazy" draggable={false} className={`max-h-[200px] w-auto max-w-full rounded-xl ${parsed.text ? "mb-1.5" : ""}`} />
                    )}
                    {parsed.photo && <div className={parsed.text ? "mb-1.5" : ""}><PhotoAttachment path={parsed.photo} /></div>}
                    {parsed.text}
                    <span className={`ml-2 inline-block align-bottom text-[10px] ${mine ? "text-cream/70" : "text-muted"}`}>{time}</span>
                  </div>

                  {reactionsOn && (
                    <div className="relative shrink-0" data-reaction-ui>
                      <button
                        type="button"
                        onClick={(e) => {
                          // Près du haut de la conversation, la barre s'ouvre vers le bas pour ne pas être coupée
                          const top = scroller.current?.getBoundingClientRect().top ?? 0;
                          setPickerBelow(e.currentTarget.getBoundingClientRect().top - top < 64);
                          setPickerFor((cur) => (cur === m.id ? null : m.id));
                        }}
                        aria-label="Réagir à ce message"
                        title="Réagir"
                        className={`flex h-7 w-7 items-center justify-center rounded-full text-muted transition-[opacity,background-color,transform] duration-[140ms] hover:bg-card hover:text-ink active:scale-90 ${
                          pickerFor === m.id ? "opacity-100" : "opacity-40 md:opacity-0 md:group-hover:opacity-100"}`}
                      >
                        <SmileIcon />
                      </button>
                      {pickerFor === m.id && (
                        <div className={`animate-fadeIn absolute z-30 flex gap-0.5 rounded-full border border-line bg-paper px-1.5 py-1 shadow-xl ${pickerBelow ? "top-full mt-1" : "bottom-full mb-1"} ${mine ? "left-0" : "right-0"}`}>
                          {REACTIONS.map((e) => (
                            <button key={e} type="button" onClick={() => void react(m, e)} aria-label={`Réagir avec ${e}`}
                              className="flex h-9 w-9 items-center justify-center rounded-full text-[22px] leading-none transition-transform duration-[140ms] hover:scale-125 active:scale-95">{e}</button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {chips && chips.size > 0 && (
                  <div className={`mt-0.5 flex flex-wrap gap-1 ${mine ? "justify-end pr-8" : "justify-start pl-1"}`}>
                    {[...chips.entries()].map(([emoji, c]) => (
                      <button key={emoji} type="button" onClick={() => void react(m, emoji)} aria-label={`${emoji} ${reactedBy(m.id, emoji) || c.count}`}
                        className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] transition-transform duration-[140ms] active:scale-90 ${
                          c.mine ? "border-violet bg-violet-soft text-violet-deep" : "border-line bg-card text-ink-2"}`}>
                        <span className="text-[14px] leading-none">{emoji}</span>
                        {group
                          ? <span className="max-w-[200px] truncate text-[11px] font-semibold">{reactedBy(m.id, emoji)}</span>
                          : c.count > 1 && <span className="font-semibold">{c.count}</span>}
                      </button>
                    ))}
                  </div>
                )}
                {mine && m.id === lastMine?.id && m.read_at && <p className="mt-0.5 text-right text-[10.5px] text-muted">Vu</p>}
              </div>
            );
          })}
        </div>
      </div>

      {error && <p className="px-3 pb-1 text-[12px] font-medium text-danger">{error}</p>}
      <div className="border-t border-line">
        {!group && <QuickActions me={me} otherId={otherId} onSend={deliver} onPrefill={prefill} manga={manga} />}
      </div>

      {photo && (
        <div className={`flex items-center gap-3 ${compact ? "px-3" : ""} pb-1 pt-1`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.preview} alt="Aperçu de la photo à envoyer" className="h-14 w-14 shrink-0 rounded-xl object-cover ring-1 ring-line" />
          <p className="min-w-0 flex-1 text-[12px] leading-snug text-muted">Photo prête à envoyer. Elle reste privée : {group ? "seul le groupe la voit." : "seuls vous deux la voyez."}</p>
          <button type="button" onClick={clearPhoto} aria-label="Retirer la photo" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-card hover:text-ink">✕</button>
        </div>
      )}

      {gifOpen && (
        <GifPicker
          onClose={() => setGifOpen(false)}
          onPick={(g) => { setGifOpen(false); void deliver(gifMessage(g.url)); }}
        />
      )}

      <div className={`relative flex items-end gap-2 ${compact ? "px-3 pb-2.5 pt-1" : "pt-1"}`}>
        <input ref={galleryInput} type="file" accept="image/*" className="sr-only" onChange={pickPhoto} aria-hidden tabIndex={-1} />
        <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="sr-only" onChange={pickPhoto} aria-hidden tabIndex={-1} />

        <div className="relative shrink-0" data-attach-ui>
          <button
            type="button"
            onClick={() => setAttachMenu((v) => !v)}
            aria-label="Joindre une photo"
            aria-expanded={attachMenu}
            title="Joindre une photo"
            className="flex h-[40px] w-[40px] items-center justify-center rounded-2xl border border-line bg-input text-muted transition-[color,border-color,transform] duration-[140ms] hover:border-violet hover:text-violet-deep active:scale-95"
          >
            <ImageIcon />
          </button>
          {attachMenu && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setAttachMenu(false)} aria-hidden />
              <div className="animate-fadeIn absolute bottom-full left-0 z-20 mb-2 flex w-[190px] flex-col overflow-hidden rounded-2xl border border-line bg-paper shadow-xl">
                <button type="button" onClick={() => galleryInput.current?.click()} className="flex items-center gap-2.5 px-3.5 py-2.5 text-left text-[13.5px] font-medium text-ink hover:bg-card">
                  <ImageIcon />Galerie
                </button>
                {touch && (
                  <button type="button" onClick={() => cameraInput.current?.click()} className="flex items-center gap-2.5 border-t border-line px-3.5 py-2.5 text-left text-[13.5px] font-medium text-ink hover:bg-card">
                    <CameraIcon />Appareil photo
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setGifOpen((v) => !v)}
          aria-label="GIF et stickers"
          aria-expanded={gifOpen}
          title="GIF et stickers"
          className={`flex h-[40px] shrink-0 items-center justify-center rounded-2xl border px-2.5 text-[12px] font-extrabold tracking-wide transition-[color,border-color,transform] duration-[140ms] active:scale-95 ${gifOpen ? "border-violet bg-violet-soft text-violet-deep" : "border-line bg-input text-muted hover:border-violet hover:text-violet-deep"}`}
        >
          GIF
        </button>

        <textarea
          ref={input}
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, MAX_MESSAGE))}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
          rows={1}
          placeholder={photo ? "Ajoute un mot (facultatif)…" : "Ton message…"}
          className="max-h-28 min-h-[40px] flex-1 resize-none rounded-2xl border border-line bg-input px-3.5 py-2 text-[14px] text-ink outline-none focus:border-violet"
        />
        <button
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => void send()}
          disabled={(!text.trim() && !photo) || sending}
          className="h-[40px] shrink-0 rounded-2xl bg-violet px-4 text-[13.5px] font-bold text-cream transition-transform active:scale-95 disabled:opacity-40"
        >
          {sending ? "Envoi…" : "Envoyer"}
        </button>
      </div>
    </div>
  );
}
