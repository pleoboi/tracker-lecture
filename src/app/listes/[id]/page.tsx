"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { supabase } from "../../../lib/supabase";
import { useAuth } from "../../../lib/auth-context";
import { loadCatalog, norm } from "../../../lib/explore";

interface ListItem {
  id: string;
  book_title: string;
  book_author: string;
  book_cover_url: string | null;
  position: number;
  note: string | null;
}

interface BookList {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  is_public: boolean;
  created_at: string;
  ownerName: string;
  ownerAvatar: string | null;
}

interface MyBook {
  id: number;
  title: string;
  author: string;
  cover_url: string | null;
  genre: string | null;
  date_read: string | null;
  rating: number | null;
  status: string;
}

type SortKey = "title" | "date_read" | "rating";

const STOP = new Set(["the","and","les","des","une","tome","volume","vol","and","de","du","la","le","et","of","to","in"]);
const cleanTitle = (t: string) => norm(t.replace(/\([^)]*\)/g, " ")).replace(/\s+/g, " ").trim();
// Correspondances anglais -> français pour les titres traduits (séries connues)
const EN_FR: Record<string, string> = { chamber: "chambre", order: "ordre", phoenix: "phenix", sorcerer: "sorciers", sorcerers: "sorciers", half: "sang", blood: "mele", prince: "prince", goblet: "coupe", fire: "feu", prisoner: "prisonnier", azkaban: "azkaban", hallows: "reliques", deathly: "mort", stone: "pierre", kings: "rois", way: "voie", fellowship: "communaute", ring: "anneau", towers: "tours", return: "retour" };
const tokens = (t: string) => cleanTitle(t).split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w)).map((w) => EN_FR[w] ?? w);
const lastWord = (a: string) => norm(a).split(" ").pop() ?? "";

export default function ListePage() {
  const { id } = useParams() as { id: string };
  const { user } = useAuth();
  const [list, setList] = useState<BookList | null>(null);
  const [items, setItems] = useState<ListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [likes, setLikes] = useState(0);
  const [liked, setLiked] = useState(false);

  // Add modal — multi-select
  const [showAdd, setShowAdd] = useState(false);
  const [myBooks, setMyBooks] = useState<MyBook[]>([]);
  const [addSearch, setAddSearch] = useState("");
  const [addGenre, setAddGenre] = useState("Tous");
  const [addSort, setAddSort] = useState<SortKey>("date_read");
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);

  // Edit list modal
  const [showEdit, setShowEdit] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");

  const uid = user?.id;
  const load = useCallback(async () => {
    const { data: listData } = await supabase.from("book_lists").select("*").eq("id", id).single();
    if (!listData) { setLoading(false); return; }
    const { data: profile } = await supabase.from("user_profiles").select("display_name, avatar_url").eq("id", (listData as { user_id: string }).user_id).single();
    setList({ ...(listData as BookList), ownerName: (profile as { display_name: string } | null)?.display_name ?? "Membre", ownerAvatar: (profile as { avatar_url: string | null } | null)?.avatar_url ?? null });
    const { data: itemsData } = await supabase.from("book_list_items").select("*").eq("list_id", id).order("position").order("added_at");
    {
      const seen = new Set<string>();
      setItems(((itemsData ?? []) as ListItem[]).filter((i) => { const k = `${(i.book_title ?? "").toLowerCase()}|${i.book_cover_url ?? ""}`; if (seen.has(k)) return false; seen.add(k); return true; }));
    }
    // « J'aime » : compteur et mon propre cœur (sans effet si la table n'existe pas encore)
    const { data: lk } = await supabase.from("book_list_likes").select("user_id").eq("list_id", id);
    const likeRows = (lk ?? []) as { user_id: string }[];
    setLikes(likeRows.length);
    setLiked(!!uid && likeRows.some((r) => r.user_id === uid));
    setLoading(false);
  }, [id, uid]);

  useEffect(() => { load(); }, [load]);

  const isOwner = user?.id === list?.user_id;

  // Les éléments d'une liste n'ont que titre, auteur et couverture : on retrouve la fiche du livre dans le catalogue de Swena
  const [catBooks, setCatBooks] = useState<{ id: number; title: string; last: string; toks: string[]; mine: boolean }[]>([]);
  useEffect(() => {
    if (!uid) return;
    let alive = true;
    loadCatalog(uid).then((cat) => {
      if (!alive) return;
      setCatBooks(cat.map((b) => ({ id: b.id, title: cleanTitle(b.title), last: lastWord(b.author), toks: tokens(b.title), mine: !!b.mine })));
    }).catch(() => {});
    return () => { alive = false; };
  }, [uid]);
  // Les éléments d'une liste n'ont que titre, auteur et couverture (anciens titres, parfois en anglais) : on retrouve la fiche par titre exact, puis par proximité chez le même auteur
  const hrefs = useMemo(() => {
    const out = new Map<string, string>();
    for (const it of items) {
      const last = lastWord(it.book_author);
      const t = cleanTitle(it.book_title);
      const same = catBooks.filter((c) => c.last === last);
      let best: (typeof same)[number] | undefined = same.filter((c) => c.title === t).sort((x, y) => Number(y.mine) - Number(x.mine))[0];
      if (!best) {
        const tk = tokens(it.book_title);
        let top = 0; let tied = 0;
        for (const c of same) {
          const sc = tk.filter((w) => c.toks.some((x) => x === w || (w.length >= 5 && x.length >= 5 && x.slice(0, 4) === w.slice(0, 4)))).length;
          if (sc > top) { top = sc; best = c; tied = 1; } else if (sc === top && sc > 0) { tied++; if (c.mine && !best?.mine) best = c; }
        }
        if (top < 1) best = undefined;
        void tied;
      }
      if (best) out.set(it.id, `/livre/${best.id}`);
    }
    return out;
  }, [items, catBooks]);
  const bookHref = (it: ListItem) => hrefs.get(it.id) ?? null;

  const toggleLike = async () => {
    if (!user?.id || !list || isOwner) return;
    const next = !liked;
    setLiked(next); setLikes((n) => n + (next ? 1 : -1));
    const { error } = next
      ? await supabase.from("book_list_likes").insert({ list_id: list.id, user_id: user.id })
      : await supabase.from("book_list_likes").delete().eq("list_id", list.id).eq("user_id", user.id);
    if (error) { setLiked(!next); setLikes((n) => n + (next ? -1 : 1)); }
  };

  // Titres déjà dans la liste (pour les griser)
  const alreadyInList = useMemo(() => new Set(items.map((i) => i.book_title.toLowerCase())), [items]);

  const openAdd = async () => {
    if (!user?.id) return;
    const { data } = await supabase
      .from("books")
      .select("id, title, author, cover_url, genre, date_read, rating, status")
      .eq("user_id", user.id)
      .order("title");
    setMyBooks((data ?? []) as MyBook[]);
    setSelectedIds(new Set());
    setAddSearch("");
    setAddGenre("Tous");
    setAddSort("date_read");
    setShowAdd(true);
  };

  // Genres uniques extraits de la bibliothèque
  const allGenres = useMemo(() => {
    const set = new Set<string>();
    myBooks.forEach((b) => {
      if (b.genre) b.genre.split(",").map((g) => g.trim()).filter(Boolean).forEach((g) => set.add(g));
    });
    return ["Tous", ...Array.from(set).sort()];
  }, [myBooks]);

  // Filtrage + tri
  const filteredBooks = useMemo(() => {
    let result = myBooks.filter((b) => {
      const matchSearch = !addSearch || b.title.toLowerCase().includes(addSearch.toLowerCase()) || b.author.toLowerCase().includes(addSearch.toLowerCase());
      const matchGenre = addGenre === "Tous" || (b.genre ?? "").split(",").map((g) => g.trim()).includes(addGenre);
      return matchSearch && matchGenre;
    });
    result = [...result].sort((a, b) => {
      if (addSort === "title") return a.title.localeCompare(b.title, "fr");
      if (addSort === "rating") return (b.rating ?? 0) - (a.rating ?? 0);
      if (addSort === "date_read") {
        const da = a.date_read ?? a.status === "reading" ? "9999" : "0000";
        const db = b.date_read ?? b.status === "reading" ? "9999" : "0000";
        return db.localeCompare(da);
      }
      return 0;
    });
    return result;
  }, [myBooks, addSearch, addGenre, addSort]);

  const toggleSelect = (bookId: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(bookId)) next.delete(bookId);
      else next.add(bookId);
      return next;
    });
  };

  const addItems = async () => {
    if (!selectedIds.size || !user?.id) return;
    setSaving(true);
    const toInsert = myBooks
      .filter((b) => selectedIds.has(b.id))
      .map((b, i) => ({
        list_id: id,
        book_title: b.title,
        book_author: b.author,
        book_cover_url: b.cover_url,
        position: items.length + i,
      }));
    await supabase.from("book_list_items").insert(toInsert);
    await load();
    setSaving(false);
    setShowAdd(false);
  };

  const removeItem = async (itemId: string) => {
    await supabase.from("book_list_items").delete().eq("id", itemId);
    setItems((prev) => prev.filter((i) => i.id !== itemId));
  };

  const saveEdit = async () => {
    if (!editTitle.trim()) return;
    await supabase.from("book_lists").update({ title: editTitle.trim(), description: editDesc.trim() || null }).eq("id", id);
    setList((prev) => prev ? { ...prev, title: editTitle.trim(), description: editDesc.trim() || null } : prev);
    setShowEdit(false);
  };

  if (loading) return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-violet border-t-transparent" />
    </div>
  );

  if (!list) return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="text-sm text-muted">Liste introuvable.</p>
      <Link href="/" className="text-sm font-medium text-violet-deep">Retour</Link>
    </div>
  );

  return (
    <div className="mx-auto max-w-lg px-4 py-6">
      {/* Retour */}
      {list.user_id && (
        <Link href={`/membre/${list.user_id}`} className="mb-4 flex w-fit items-center gap-1.5 text-[12px] font-medium text-muted hover:text-ink">
          ← Retour au profil
        </Link>
      )}

      {/* Header */}
      <div className="mb-6 flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="font-serif text-2xl font-black text-ink">{list.title}</h1>
            {list.description && <p className="mt-1 text-sm text-muted">{list.description}</p>}
          </div>
          {isOwner && (
            <button
              onClick={() => { setEditTitle(list.title); setEditDesc(list.description ?? ""); setShowEdit(true); }}
              className="shrink-0 rounded-xl border border-line bg-card px-3 py-1.5 text-xs font-medium text-muted"
            >
              Modifier
            </button>
          )}
        </div>
        <span className="text-[12px] text-muted">
          Liste de <Link href={`/membre/${list.user_id}`} className="font-semibold text-ink">{list.ownerName}</Link> · {items.length} livre{items.length !== 1 ? "s" : ""}
        </span>
        {(!isOwner || likes > 0) && (
          <button
            onClick={toggleLike}
            disabled={isOwner}
            aria-pressed={liked}
            className={`flex w-fit items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold transition-transform active:scale-[0.97] ${liked ? "bg-violet text-cream" : "bg-card text-ink-2"} disabled:cursor-default`}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill={liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z" /></svg>
            {isOwner ? "" : liked ? "Liste aimée" : "Aimer cette liste"}
            {likes > 0 && <span className={isOwner ? "" : "opacity-80"}>{isOwner ? `${likes} j'aime` : likes}</span>}
          </button>
        )}
      </div>

      {/* Livres */}
      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line bg-card py-12 text-center">
          <p className="text-sm text-muted">Aucun livre dans cette liste.</p>
          {isOwner && (
            <button onClick={openAdd} className="rounded-xl bg-violet px-4 py-2 text-sm font-bold text-cream">
              Ajouter des livres
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <ul className="grid grid-cols-4 gap-x-3 gap-y-5">
            {items.map((item, idx) => (
              <li key={item.id} className="relative">
                {bookHref(item) && <Link href={bookHref(item)!} aria-label={item.book_title} className="absolute inset-x-0 top-0 z-[1] aspect-[2/3] rounded-[3px]" />}
                {item.book_cover_url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={item.book_cover_url} alt={item.book_title} className="aspect-[2/3] w-full rounded-[3px] object-cover ring-1 ring-line" />
                  : <div className="flex aspect-[2/3] w-full items-center justify-center rounded-[3px] bg-card p-1 text-center text-[8px] font-semibold leading-tight text-muted ring-1 ring-line">{item.book_title}</div>}
                <span className="mt-1 block text-center text-[11px] font-semibold text-muted">{idx + 1}</span>
                {isOwner && (
                  <button onClick={() => removeItem(item.id)} aria-label={`Retirer ${item.book_title}`} className="absolute -right-1 -top-1 z-[2] flex h-[18px] w-[18px] items-center justify-center rounded-full bg-black/70 text-[9px] text-white">✕</button>
                )}
              </li>
            ))}
          </ul>
          {isOwner && (
            <button onClick={openAdd} className="mt-1 w-full rounded-2xl border border-dashed border-violet/40 py-3 text-sm font-semibold text-violet-deep hover:bg-violet-soft">
              + Ajouter des livres
            </button>
          )}
        </div>
      )}

      {/* ── Modal ajout multi-sélection ── */}
      {showAdd && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 px-4 pt-4 pb-24 [touch-action:none]" onClick={() => setShowAdd(false)}>
          <div className="animate-slideUp w-full max-w-sm rounded-2xl bg-card flex flex-col max-h-[90dvh]" onClick={(e) => e.stopPropagation()}>

            {/* Header fixe */}
            <div className="flex items-center justify-between px-5 pt-5 pb-3">
              <h3 className="font-serif text-base font-semibold text-ink">Ajouter des livres</h3>
              <button onClick={() => setShowAdd(false)} className="text-sm text-muted">✕</button>
            </div>

            {/* Recherche */}
            <div className="px-5 pb-2">
              <input
                type="text"
                placeholder="Rechercher…"
                value={addSearch}
                onChange={(e) => setAddSearch(e.target.value)}
                className="w-full rounded-xl border border-line bg-input px-3.5 py-2.5 text-sm text-ink outline-none focus:border-violet"
                autoFocus
              />
            </div>

            {/* Filtres genre */}
            <div className="flex gap-2 overflow-x-auto px-5 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {allGenres.map((g) => (
                <button
                  key={g}
                  onClick={() => setAddGenre(g)}
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${addGenre === g ? "bg-violet text-cream" : "bg-card border border-line text-muted"}`}
                >
                  {g}
                </button>
              ))}
            </div>

            {/* Tri */}
            <div className="flex gap-2 px-5 pb-3">
              {([
                { key: "date_read", label: "Date de lecture" },
                { key: "rating", label: "Note" },
                { key: "title", label: "Titre" },
              ] as { key: SortKey; label: string }[]).map(({ key, label }) => (
                <button
                  key={key}
                  onClick={() => setAddSort(key)}
                  className={`rounded-lg px-2.5 py-1 text-[10px] font-semibold transition-colors ${addSort === key ? "bg-violet-soft text-violet-deep" : "text-muted"}`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Liste scrollable */}
            <div className="flex-1 overflow-y-auto px-5 flex flex-col gap-1.5 pb-3">
              {filteredBooks.length === 0 && (
                <p className="py-6 text-center text-sm text-muted">Aucun livre trouvé.</p>
              )}
              {filteredBooks.map((b) => {
                const inList = alreadyInList.has(b.title.toLowerCase());
                const checked = selectedIds.has(b.id);
                return (
                  <button
                    key={b.id}
                    onClick={() => !inList && toggleSelect(b.id)}
                    disabled={inList}
                    className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      inList ? "opacity-40 cursor-not-allowed border-line" :
                      checked ? "border-violet bg-violet-soft" : "border-line hover:border-violet/40"
                    }`}
                  >
                    {/* Checkbox */}
                    <div className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors ${checked ? "border-violet bg-violet text-cream" : "border-line bg-card"}`}>
                      {checked && <span className="text-[11px] font-bold">✓</span>}
                    </div>
                    {b.cover_url
                      ? <img src={b.cover_url} alt="" className="h-11 w-7 shrink-0 rounded object-cover" />
                      : <div className="h-11 w-7 shrink-0 rounded bg-violet-soft" />
                    }
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-ink">{b.title}</p>
                      <p className="truncate text-[11px] text-muted">{b.author}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        {(b.rating ?? 0) > 0 && <span className="text-[10px] font-bold text-gold">★ {b.rating!.toFixed(1)}</span>}
                        {b.date_read && <span className="text-[10px] text-muted">{new Date(b.date_read).toLocaleDateString("fr-FR", { month: "short", year: "numeric" })}</span>}
                        {inList && <span className="text-[10px] font-semibold text-muted">déjà dans la liste</span>}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Footer fixe */}
            <div className="border-t border-line px-5 py-4">
              <button
                disabled={selectedIds.size === 0 || saving}
                onClick={addItems}
                className="w-full rounded-2xl bg-violet py-3.5 text-[14px] font-bold text-cream disabled:opacity-40"
              >
                {saving ? "Ajout…" : selectedIds.size === 0 ? "Sélectionne des livres" : `Ajouter ${selectedIds.size} livre${selectedIds.size > 1 ? "s" : ""}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal édition liste */}
      {showEdit && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 px-4 pt-4 pb-24 [touch-action:none]" onClick={() => setShowEdit(false)}>
          <div className="animate-slideUp w-full max-w-sm rounded-2xl bg-card p-5 flex flex-col gap-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-base font-semibold text-ink">Modifier la liste</h3>
              <button onClick={() => setShowEdit(false)} className="text-sm text-muted">✕</button>
            </div>
            <input type="text" placeholder="Titre de la liste" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="w-full rounded-xl border border-line bg-input px-3.5 py-2.5 text-sm text-ink outline-none focus:border-violet" />
            <textarea rows={2} placeholder="Description (optionnelle)" value={editDesc} onChange={(e) => setEditDesc(e.target.value)} className="w-full rounded-xl border border-line bg-input px-3.5 py-2.5 text-sm text-ink outline-none focus:border-violet resize-none" />
            <button disabled={!editTitle.trim()} onClick={saveEdit} className="w-full rounded-2xl bg-violet py-3.5 text-[14px] font-bold text-cream disabled:opacity-40">
              Enregistrer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
