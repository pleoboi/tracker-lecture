import { supabase } from "./supabase";

type Row = Record<string, unknown>;
const PAGE = 1000;

/** [nom dans le fichier, table, colonne du propriétaire, colonne de tri] : seulement ce que le membre a écrit ou enregistré. */
const TABLES: [string, string, string, string][] = [
  ["livres", "books", "user_id", "id"],
  ["seances_de_lecture", "reading_logs", "user_id", "id"],
  ["relectures", "book_read_sessions", "user_id", "id"],
  ["historique_des_notes", "book_ratings_history", "user_id", "id"],
  ["citations", "book_quotes", "user_id", "id"],
  ["listes", "book_lists", "user_id", "id"],
  ["objectifs", "user_goals", "user_id", "id"],
  ["badges", "user_badges", "user_id", "id"],
  ["abonnements", "user_follows", "follower_id", "id"],
  ["frise", "user_timeline_events", "user_id", "id"],
  ["reponses_quiz", "book_quiz_answers", "user_id", "id"],
  ["mangas", "mangas", "user_id", "id"],
  ["chapitres_et_tomes_lus", "manga_logs", "user_id", "id"],
  ["personnages_favoris", "manga_favorite_characters", "user_id", "id"],
  ["commentaires_critiques", "review_comments", "user_id", "id"],
  ["commentaires_seances", "session_comments", "user_id", "id"],
  ["messages_envoyes", "direct_messages", "sender_id", "id"],
  ["messages_de_groupe_envoyes", "chat_group_messages", "sender_id", "id"],
  ["messages_de_club_envoyes", "book_club_messages", "user_id", "id"],
  ["clubs", "book_club_members", "user_id", "id"],
  ["defis", "challenge_participants", "user_id", "id"],
];

async function allRows(table: string, column: string, values: unknown[], order: string): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select("*").in(column, values).order(order).range(from, from + PAGE - 1);
    if (error) throw new Error(`${table} : ${error.message}`);
    out.push(...((data ?? []) as Row[]));
    if ((data ?? []).length < PAGE) return out;
  }
}

/** Jour du lecteur, pas celui de Londres : une lecture notée tard le soir garderait sinon la date de la veille. */
const today = () => new Date().toLocaleDateString("sv-SE");

/** Tout le compte dans un seul fichier. Une table illisible arrête l'export : pas de fichier incomplet sans le dire. */
export async function exportAll(userId: string, email: string | undefined): Promise<File> {
  const [profile, ...parts] = await Promise.all([
    allRows("user_profiles", "id", [userId], "id"),
    ...TABLES.map(([, table, column, order]) => allRows(table, column, [userId], order)),
  ]);
  const data: Row = { export_du: new Date().toISOString(), adresse_email: email ?? null, profil: profile[0] ?? null };
  TABLES.forEach(([name], i) => { data[name] = parts[i]; });
  const lists = (data.listes as Row[]).map((l) => l.id);
  data.livres_des_listes = lists.length ? await allRows("book_list_items", "list_id", lists, "id") : [];
  return new File([JSON.stringify(data, null, 2)], `swena-mes-donnees-${today()}.json`, { type: "application/json" });
}

const STATUS: Record<string, string> = { completed: "Terminé", reading: "En cours", "to-read": "À lire", abandoned: "Abandonné", paused: "En pause" };

const COLUMNS: [string, (b: Row) => unknown][] = [
  ["Titre", (b) => b.title],
  ["Auteur", (b) => b.author],
  ["Statut", (b) => STATUS[String(b.status)] ?? b.status],
  ["Ma note", (b) => (Number(b.rating) > 0 ? String(b.rating).replace(".", ",") : "")],
  ["Pages", (b) => b.pages],
  ["Début", (b) => b.date_started],
  ["Fin", (b) => b.date_read],
  ["Genres", (b) => b.genre],
  ["Année", (b) => b.published_year],
  ["Série", (b) => b.series],
  ["Tome", (b) => b.series_number],
  ["ISBN", (b) => b.isbn13],
  ["Ma critique", (b) => b.notes],
];

/** Une case du tableur : entre guillemets, et jamais lue comme une formule (titre qui commence par =, +, - ou @). */
function cell(v: unknown): string {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/** La bibliothèque pour Excel, Numbers ou Google Sheets (points-virgules et BOM : lecture directe dans un tableur français). */
export async function exportBooks(userId: string): Promise<File> {
  const books = await allRows("books", "user_id", [userId], "id");
  const lines = [COLUMNS.map(([h]) => cell(h)), ...books.map((b) => COLUMNS.map(([, get]) => cell(get(b))))];
  return new File(["\uFEFF" + lines.map((l) => l.join(";")).join("\r\n")], `swena-mes-livres-${today()}.csv`, { type: "text/csv" });
}

/** Sur téléphone : menu « Enregistrer dans Fichiers ». Ailleurs : téléchargement. */
export async function saveFile(file: File): Promise<void> {
  if (window.matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; }
    catch (e) { if (e instanceof DOMException && e.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
