import { supabase } from "./supabase";
import { bookKey } from "./quiz";
import { notifyUser } from "./push.client";

/** Page d'une critique. Le lecteur est précisé : les anciens « j'aime » pointent parfois vers la copie d'un autre membre. */
export const reviewHref = (bookId: number, reviewerId: string) => `/livre/${bookId}/critique?de=${reviewerId}`;

/** Clé des commentaires d'une critique (un titre sans lettres latines n'a pas de clé : on prend alors son numéro). */
export const reviewKey = (title: string, bookId: number) => bookKey(title) || `livre ${bookId}`;

export type ReviewComment = { id: string; book_key: string; reviewer_user_id: string; user_id: string; content: string; created_at: string };
export type ReviewRef = { userId: string; bookId: number; title: string };
type LikeRow = { book_id: number; reviewer_user_id: string; liker_user_id: string };

/** « J'aime » de ces critiques, sur toutes les copies du même livre (on peut aimer depuis sa propre fiche). */
async function likeRows(refs: ReviewRef[], liker?: string): Promise<LikeRow[]> {
  if (!refs.length) return [];
  let q = supabase.from("review_likes").select("book_id, reviewer_user_id, liker_user_id").in("reviewer_user_id", refs.map((r) => r.userId));
  if (liker) q = q.eq("liker_user_id", liker);
  const { data, error } = await q.order("created_at", { ascending: false });
  if (error) throw error;
  const rows = (data ?? []) as LikeRow[];
  const own = new Map(refs.map((r) => [r.userId, r]));
  const others = [...new Set(rows.filter((l) => own.get(l.reviewer_user_id)?.bookId !== l.book_id).map((l) => l.book_id))];
  const titles = new Map<number, string>();
  if (others.length) {
    const { data: bs } = await supabase.from("books").select("id, title").in("id", others);
    ((bs ?? []) as { id: number; title: string }[]).forEach((b) => titles.set(b.id, b.title));
  }
  return rows.filter((l) => {
    const r = own.get(l.reviewer_user_id)!;
    if (r.bookId === l.book_id) return true;
    const key = bookKey(titles.get(l.book_id) ?? "");
    return !!key && key === bookKey(r.title);
  });
}

/** Qui a aimé chaque critique (identifiants, du plus récent au plus ancien), rangé par auteur de la critique. */
export async function fetchReviewLikes(refs: ReviewRef[]): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  for (const l of await likeRows(refs)) {
    const list = (out[l.reviewer_user_id] ??= []);
    if (!list.includes(l.liker_user_id)) list.push(l.liker_user_id);
  }
  return out;
}

export async function fetchReviewComments(refs: ReviewRef[]): Promise<ReviewComment[]> {
  if (!refs.length) return [];
  const key = new Map(refs.map((r) => [r.userId, reviewKey(r.title, r.bookId)]));
  const { data, error } = await supabase.from("review_comments").select("*")
    .in("reviewer_user_id", [...key.keys()]).in("book_key", [...new Set(key.values())]).order("created_at", { ascending: true });
  if (error) throw error;
  return ((data ?? []) as ReviewComment[]).filter((c) => key.get(c.reviewer_user_id) === c.book_key);
}

async function tell(ref: ReviewRef, me: string, type: "review_like" | "review_comment", text: string) {
  if (ref.userId === me) return;
  await supabase.from("notifications").insert({ user_id: ref.userId, type, from_user_id: me, book_id: ref.bookId, book_title: ref.title });
  notifyUser(ref.userId, "Swena", text, reviewHref(ref.bookId, ref.userId), type === "review_like" ? "likes" : "comments");
}

/** Aime ou n'aime plus une critique. Renvoie false si l'enregistrement a échoué. */
export async function setReviewLike(ref: ReviewRef, me: string, myName: string, on: boolean): Promise<boolean> {
  if (!on) {
    try {
      const ids = (await likeRows([ref], me)).map((l) => l.book_id);
      if (!ids.length) return true;
      const { error } = await supabase.from("review_likes").delete().eq("reviewer_user_id", ref.userId).eq("liker_user_id", me).in("book_id", ids);
      return !error;
    } catch { return false; }
  }
  const { error } = await supabase.from("review_likes").insert({ book_id: ref.bookId, reviewer_user_id: ref.userId, liker_user_id: me });
  if (error) return error.code === "23505"; // déjà aimée
  await tell(ref, me, "review_like", `${myName} a aimé ta critique sur «${ref.title}»`);
  return true;
}

export async function addReviewComment(ref: ReviewRef, me: string, myName: string, content: string): Promise<ReviewComment | null> {
  const { data, error } = await supabase.from("review_comments")
    .insert({ book_key: reviewKey(ref.title, ref.bookId), reviewer_user_id: ref.userId, user_id: me, content }).select("*").single();
  if (error || !data) return null;
  await tell(ref, me, "review_comment", `${myName} a commenté ta critique sur «${ref.title}»`);
  return data as ReviewComment;
}
