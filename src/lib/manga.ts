import { supabase } from "./supabase";

export type MangaStatus = "reading" | "completed" | "to-read" | "paused" | "abandoned";
export type MangaUnit = "chapter" | "volume";
/** Catégorie éditoriale (public visé). "autre" = vérifiée mais sans catégorie connue. */
export type MangaDemographic = "shonen" | "seinen" | "shojo" | "josei" | "kodomo" | "autre";

export interface Manga {
  id: number;
  /** Numéros des tomes possédés en papier. */
  owned_volumes?: number[];
  created_at: string;
  user_id: string;
  title: string;
  title_native?: string | null;
  author?: string | null;
  cover_url?: string | null;
  anilist_id?: number | null;
  format?: string | null;
  publication_status?: string | null;
  total_chapters?: number | null;
  total_volumes?: number | null;
  genres?: string[] | null;
  published_year?: number | null;
  status: MangaStatus;
  current_chapter: number;
  current_volume: number;
  rating?: number | null;
  notes?: string | null;
  date_started?: string | null;
  date_finished?: string | null;
  mangadex_id?: string | null;
  latest_chapter?: number | null;
  latest_volume?: number | null;
  manual_latest_chapter?: number | null;
  manual_latest_volume?: number | null;
  latest_chapter_title?: string | null;
  latest_chapter_at?: string | null;
  latest_chapter_url?: string | null;
  latest_checked_at?: string | null;
  read_url?: string | null;
  read_url_volume?: string | null;
  last_unit?: MangaUnit | null;
  summary?: string | null;
  summary_source?: string | null;
  summary_url?: string | null;
  demographic?: MangaDemographic | null;
}

export interface MangaLog {
  id: number;
  created_at?: string;
  user_id: string;
  manga_id: number;
  date: string;
  unit: MangaUnit;
  amount: number;
  end_value: number;
  notes?: string | null;
  cover_url?: string | null;
  /** Tome qui contient les chapitres lus (rempli côté serveur après la session). */
  volume?: number | null;
  /** Note (0,5 à 5) des chapitres lus pendant la session. */
  rating?: number | null;
  /** Planche préférée de la session (photo envoyée par le lecteur). */
  panel_url?: string | null;
  /** La planche révèle un gros spoil : floutée pour les autres membres. */
  panel_spoiler?: boolean | null;
}

export const MANGA_STATUS_LABELS: Record<MangaStatus, string> = {
  reading: "En cours",
  "to-read": "À lire",
  paused: "En pause",
  completed: "Terminé",
  abandoned: "Abandonné",
};

export const MANGA_STATUS_ORDER: MangaStatus[] = ["reading", "to-read", "paused", "completed", "abandoned"];

export const MANGA_DEMOGRAPHICS: { key: MangaDemographic; label: string; hint: string; color: string }[] = [
  { key: "shonen", label: "Shonen", hint: "Ados garçons : action, aventure", color: "#e1252c" },
  { key: "seinen", label: "Seinen", hint: "Jeunes adultes : plus mature", color: "var(--color-ink)" },
  { key: "shojo", label: "Shojo", hint: "Ados filles : romance, émotions", color: "#f08ab0" },
  { key: "josei", label: "Josei", hint: "Jeunes femmes : vie réaliste", color: "#8a5cc2" },
  { key: "kodomo", label: "Kodomo", hint: "Enfants", color: "#f2b134" },
  { key: "autre", label: "Autre", hint: "Sans catégorie précise", color: "#9a9a9a" },
];

export function demographicLabel(d?: MangaDemographic | null): string {
  return MANGA_DEMOGRAPHICS.find((x) => x.key === d)?.label ?? "Non classé";
}

/** Tag « Demographic » d'AniList (Shounen, Seinen, Shoujo, Josei, Kids) → catégorie interne. */
function pickDemographic(tags: { name: string; category: string; rank: number | null }[] | null | undefined): MangaDemographic | null {
  const map: Record<string, MangaDemographic> = { shounen: "shonen", seinen: "seinen", shoujo: "shojo", josei: "josei", kids: "kodomo" };
  const best = (tags ?? [])
    .filter((t) => t.category === "Demographic" && map[t.name.toLowerCase()])
    .sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0))[0];
  return best ? map[best.name.toLowerCase()] : null;
}

const PUBLICATION_LABELS: Record<string, string> = {
  FINISHED: "Série terminée",
  RELEASING: "En cours de parution",
  HIATUS: "En pause (hiatus)",
  CANCELLED: "Arrêtée",
  NOT_YET_RELEASED: "Pas encore sortie",
};

export function publicationLabel(s?: string | null): string | null {
  return s ? PUBLICATION_LABELS[s] ?? null : null;
}

const FORMAT_LABELS: Record<string, string> = {
  MANGA: "Manga",
  ONE_SHOT: "One shot",
  NOVEL: "Light novel",
};

/** AniList ne distingue pas manhwa / manhua par le format, mais par le pays d'origine. */
export function formatLabel(format?: string | null): string | null {
  if (!format) return null;
  return FORMAT_LABELS[format] ?? format.charAt(0) + format.slice(1).toLowerCase();
}

export function unitLabel(unit: MangaUnit, n: number, short = false): string {
  if (short) return unit === "chapter" ? "ch." : "t.";
  if (unit === "chapter") return n > 1 ? "chapitres" : "chapitre";
  return n > 1 ? "tomes" : "tome";
}

/** Série encore en cours de parution : pas de fin connue (One Piece...). Une série en hiatus (Vagabond) n'en fait pas partie. */
export function isOngoing(m: Pick<Manga, "publication_status">): boolean {
  return m.publication_status === "RELEASING";
}

/**
 * Retard sur le dernier chapitre sorti (séries en cours de parution).
 * Le numéro vient UNIQUEMENT de la source qui fournit aussi le lien officiel
 * (latest_chapter / latest_chapter_url) : jamais d'annonce d'un chapitre vers
 * lequel le bouton "Lire" ne mène pas. Le total saisi à la main est ignoré ici.
 */
export function releaseState(m: Manga): { latest: number; behind: number; upToDate: boolean } | null {
  const source = m.manual_latest_chapter ?? m.latest_chapter;
  if (!isOngoing(m) || source == null) return null;
  const latest = Math.floor(Number(source));
  if (latest <= 0) return null;
  const behind = Math.max(0, latest - m.current_chapter);
  return { latest, behind, upToDate: behind === 0 };
}

/** Nombre de tomes sortis : valeur corrigée à la main, sinon détectée, sinon total connu. */
export function releasedVolumes(m: Manga): number | null {
  return m.manual_latest_volume ?? (isOngoing(m) ? m.latest_volume ?? null : null) ?? m.total_volumes ?? null;
}

/**
 * Bouton "Lire" : l'URL ET le libellé qui annonce exactement où elle mène.
 * - deux liens perso possibles (chapitres / tomes) : on prend celui de l'unité
 *   de la dernière session, ou le seul rempli ;
 * - lien avec {chapitre} / {tome} : prochain chapitre / tome à lire ;
 * - lien fixe (Drive...) : pas de numéro, on ne promet rien ;
 * - sinon lien officiel du dernier chapitre sorti, au numéro de latest_chapter.
 */
/** Manhwa / manhua : publiés en épisodes sur Webtoon and co, sans tomes. */
export function isWebtoon(m: Pick<Manga, "format">): boolean {
  return m.format === "MANHWA" || m.format === "MANHUA";
}

export function readTarget(m: Manga): { url: string; label: string } | null {
  const personal =
    m.read_url && m.read_url_volume
      ? m.last_unit === "volume" ? m.read_url_volume : m.read_url
      : m.read_url || m.read_url_volume;
  if (personal) {
    const nextCh = m.current_chapter + 1;
    const nextVol = m.current_volume + 1;
    const url = personal.replace(/{chapitre}/gi, String(nextCh)).replace(/{tome}/gi, String(nextVol));
    const label = /{chapitre}/i.test(personal)
      ? `Lire le ch. ${nextCh}`
      : /{tome}/i.test(personal)
        ? `Lire le tome ${nextVol}`
        : "Lire";
    return { url, label };
  }
  // Les pages MangaDex (scans de fans) peuvent être dans n'importe quelle langue : seules les plateformes officielles sont proposées ici ; le reste est sur la fiche (« Où lire »)
  // Webtoon : le lien enregistré mène au dernier épisode ; on le recalcule pour le prochain chapitre à lire
  const wt = m.latest_chapter_url?.match(/^(https:\/\/www\.webtoons\.com\/[^?]*\/)(ep(?:isode)?-)(\d+)(\/viewer\?title_no=\d+&episode_no=)(\d+)/);
  if (wt && m.latest_chapter != null) {
    const latest = Math.floor(Number(m.latest_chapter));
    const target = Math.min(latest, Math.max(1, Math.floor(m.current_chapter) + 1));
    const offset = Number(wt[5]) - Number(wt[3]);
    return { url: `${wt[1]}${wt[2]}${target}${wt[4]}${target + offset}`, label: `Lire le ch. ${target}` };
  }
  if (m.latest_chapter_url && m.latest_chapter != null && !/mangadex\.org/i.test(m.latest_chapter_url)) {
    return { url: m.latest_chapter_url, label: `Lire le ch. ${Math.floor(Number(m.latest_chapter))}` };
  }
  return null;
}

/** Progression 0..1 sur l'unité la plus parlante pour la série. */
export function mangaProgress(m: Manga): { value: number; label: string } | null {
  // Série sans fin : on mesure par rapport au dernier chapitre sorti
  const rs = releaseState(m);
  if (rs && rs.latest > 0 && m.current_chapter > 0) {
    return {
      value: Math.min(1, m.current_chapter / rs.latest),
      label: rs.upToDate ? "À jour" : `${rs.behind} ch. de retard`,
    };
  }
  if (m.total_chapters && m.current_chapter > 0) {
    return {
      value: Math.min(1, m.current_chapter / m.total_chapters),
      label: `Ch. ${m.current_chapter} / ${m.total_chapters}`,
    };
  }
  if (m.total_volumes && m.current_volume > 0) {
    return {
      value: Math.min(1, m.current_volume / m.total_volumes),
      label: `T. ${m.current_volume} / ${m.total_volumes}`,
    };
  }
  return null;
}

/** Résumé court de l'avancement : "Ch. 1045 · T. 12" */
export function progressSummary(m: Manga): string {
  const parts: string[] = [];
  const latest = releaseState(m)?.latest ?? null;
  if (m.current_chapter > 0) parts.push(`Ch. ${m.current_chapter}${latest ? ` / ${latest} sortis` : m.total_chapters ? ` / ${m.total_chapters}` : ""}`);
  if (m.current_volume > 0) parts.push(`T. ${m.current_volume}${releasedVolumes(m) ? ` / ${releasedVolumes(m)}` : ""}`);
  return parts.join(" · ") || "Pas commencé";
}

/* ---------------- AniList ---------------- */

export interface AniListResult {
  anilist_id: number;
  title: string;
  title_english?: string | null;
  title_native: string | null;
  author: string | null;
  cover_url: string | null;
  format: string | null;
  country: string | null;
  publication_status: string | null;
  total_chapters: number | null;
  total_volumes: number | null;
  genres: string[];
  published_year: number | null;
  demographic: MangaDemographic | null;
}

const ANILIST_QUERY = `
query ($search: String) {
  Page(perPage: 12) {
    media(search: $search, type: MANGA, isAdult: false, sort: SEARCH_MATCH) {
      id
      title { romaji english native userPreferred }
      coverImage { large }
      format
      countryOfOrigin
      status
      chapters
      volumes
      genres
      tags { name category rank }
      startDate { year }
      staff(perPage: 4, sort: RELEVANCE) {
        edges { role node { name { full } } }
      }
    }
  }
}`;

type AniListMedia = {
  id: number;
  title: { romaji: string | null; english: string | null; native: string | null; userPreferred: string | null };
  coverImage: { large: string | null } | null;
  format: string | null;
  countryOfOrigin: string | null;
  status: string | null;
  chapters: number | null;
  volumes: number | null;
  genres: string[] | null;
  tags: { name: string; category: string; rank: number | null }[] | null;
  startDate: { year: number | null } | null;
  staff: { edges: { role: string; node: { name: { full: string } } }[] } | null;
};

/** Auteur(s) : "Story & Art" en priorité, sinon scénariste + dessinateur. */
function pickAuthor(media: AniListMedia): string | null {
  const edges = media.staff?.edges ?? [];
  const both = edges.find((e) => /story\s*&\s*art/i.test(e.role));
  if (both) return both.node.name.full;
  const names = edges
    .filter((e) => /^(story|art)\b/i.test(e.role) || /original creator/i.test(e.role))
    .map((e) => e.node.name.full);
  const unique = [...new Set(names)];
  return unique.length ? unique.slice(0, 2).join(", ") : null;
}

export async function searchAniList(query: string, signal?: AbortSignal): Promise<AniListResult[]> {
  const res = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query: ANILIST_QUERY, variables: { search: query } }),
    signal,
  });
  if (!res.ok) throw new Error(`AniList ${res.status}`);
  const json = await res.json();
  const media: AniListMedia[] = json?.data?.Page?.media ?? [];
  return media.map((m) => ({
    anilist_id: m.id,
    // Titre le plus courant côté lecteurs français : romaji (One Piece, Shingeki
    // no Kyojin...) plutôt que l'anglais, qui diverge souvent des éditions FR.
    title: m.title.romaji || m.title.userPreferred || m.title.english || "Sans titre",
    title_english: m.title.english,
    title_native: m.title.native,
    author: pickAuthor(m),
    cover_url: m.coverImage?.large ?? null,
    format: m.countryOfOrigin === "KR" ? "MANHWA" : m.countryOfOrigin === "CN" ? "MANHUA" : m.format,
    country: m.countryOfOrigin,
    publication_status: m.status,
    total_chapters: m.chapters,
    total_volumes: m.volumes,
    // Manhwa / manhua : genre ajouté d'après le pays d'origine
    genres: [...(m.genres ?? []), ...(m.countryOfOrigin === "KR" ? ["Manhwa"] : m.countryOfOrigin === "CN" ? ["Manhua"] : [])],
    published_year: m.startDate?.year ?? null,
    demographic: pickDemographic(m.tags),
  }));
}

/* ---------------- Données ---------------- */

export async function fetchMyMangas(userId: string): Promise<Manga[]> {
  const { data } = await supabase
    .from("mangas")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  return (data as Manga[]) ?? [];
}

/** Tous les logs d'un membre, paginés (Supabase plafonne à 1000 lignes par requête). */
export async function fetchMyMangaLogs(userId: string, from?: string, to?: string): Promise<MangaLog[]> {
  const out: MangaLog[] = [];
  const PAGE = 1000;
  for (let offset = 0; ; offset += PAGE) {
    let q = supabase
      .from("manga_logs")
      .select("*")
      .eq("user_id", userId)
      .order("date", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + PAGE - 1);
    if (from) q = q.gte("date", from);
    if (to) q = q.lte("date", to);
    const { data, error } = await q;
    if (error || !data) break;
    out.push(...(data as MangaLog[]));
    if (data.length < PAGE) break;
  }
  return out;
}

/**
 * Recalcule current_chapter / current_volume d'une série à partir de ses logs
 * restants (après suppression d'une session).
 */
export async function recomputeMangaProgress(mangaId: number): Promise<{ current_chapter: number; current_volume: number }> {
  const { data } = await supabase.from("manga_logs").select("unit, end_value").eq("manga_id", mangaId);
  const logs = (data as Pick<MangaLog, "unit" | "end_value">[]) ?? [];
  const current_chapter = Math.max(0, ...logs.filter((l) => l.unit === "chapter").map((l) => l.end_value));
  const current_volume = Math.max(0, ...logs.filter((l) => l.unit === "volume").map((l) => l.end_value));
  await supabase.from("mangas").update({ current_chapter, current_volume }).eq("id", mangaId);
  return { current_chapter, current_volume };
}

/** Le mode manga se déduit de l'URL : tout ce qui vit sous /manga. */
export function isMangaPath(pathname: string | null): boolean {
  return !!pathname && (pathname === "/manga" || pathname.startsWith("/manga/"));
}

/** Va chercher le descriptif (Wikipédia FR, sinon AniList) et l'enregistre sur la série. */
export async function enrichMangaSummary(
  m: Pick<Manga, "id" | "title" | "anilist_id">
): Promise<Pick<Manga, "summary" | "summary_source" | "summary_url"> | null> {
  const q = new URLSearchParams({ title: m.title });
  if (m.anilist_id) q.set("anilistId", String(m.anilist_id));
  const res = await fetch(`/api/manga/enrich?${q}`).catch(() => null);
  if (!res?.ok) return null;
  const json = await res.json();
  if (!json.summary) return null;
  const patch = { summary: json.summary as string, summary_source: json.source as string, summary_url: json.url as string };
  await supabase.from("mangas").update(patch).eq("id", m.id);
  return patch;
}

/** Une série AniList par son identifiant (ajout en un clic depuis le flux des sorties). */
export async function getAniListById(id: number): Promise<AniListResult | null> {
  const query = ANILIST_QUERY.replace("query ($search: String)", "query ($id: Int)")
    .replace("Page(perPage: 12) {", "Page(perPage: 1) {")
    .replace("media(search: $search, type: MANGA, isAdult: false, sort: SEARCH_MATCH)", "media(id: $id, type: MANGA)");
  const res = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables: { id } }),
  });
  if (!res.ok) return null;
  const m: AniListMedia | undefined = (await res.json())?.data?.Page?.media?.[0];
  if (!m) return null;
  return {
    anilist_id: m.id,
    title: m.title.romaji || m.title.userPreferred || m.title.english || "Sans titre",
    title_native: m.title.native,
    author: pickAuthor(m),
    cover_url: m.coverImage?.large ?? null,
    format: m.countryOfOrigin === "KR" ? "MANHWA" : m.countryOfOrigin === "CN" ? "MANHUA" : m.format,
    country: m.countryOfOrigin,
    publication_status: m.status,
    total_chapters: m.chapters,
    total_volumes: m.volumes,
    genres: m.genres ?? [],
    published_year: m.startDate?.year ?? null,
    demographic: pickDemographic(m.tags),
  };
}

/* ---------------- Catégories (démographie) ---------------- */

/**
 * Renseigne la catégorie (shonen, seinen...) des séries qui n'en ont pas encore,
 * à partir d'AniList, et l'enregistre. Une série AniList sans tag de catégorie
 * est marquée "autre" pour ne pas être redemandée à chaque visite. À n'appeler
 * que pour ses propres séries (la sécurité de la base interdit d'écrire chez les autres).
 */
export async function backfillDemographics(mangas: Manga[]): Promise<Manga[]> {
  const todo = mangas.filter((m) => m.demographic == null && m.anilist_id);
  if (!todo.length) return mangas;
  const ids = [...new Set(todo.map((m) => m.anilist_id!))];
  const found = new Map<number, MangaDemographic>();
  const checked = new Set<number>();
  for (let i = 0; i < ids.length; i += 50) {
    const slice = ids.slice(i, i + 50);
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        query: `query ($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids, type: MANGA) { id tags { name category rank } } } }`,
        variables: { ids: slice },
      }),
    }).catch(() => null);
    if (!res?.ok) continue;
    const media: { id: number; tags: { name: string; category: string; rank: number | null }[] | null }[] =
      (await res.json())?.data?.Page?.media ?? [];
    slice.forEach((id) => checked.add(id));
    for (const m of media) {
      const d = pickDemographic(m.tags);
      if (d) found.set(m.id, d);
    }
  }
  const patched = new Map<number, MangaDemographic>();
  for (const m of todo) {
    if (!checked.has(m.anilist_id!)) continue;
    patched.set(m.id, found.get(m.anilist_id!) ?? "autre");
  }
  await Promise.all(
    [...patched.entries()].map(([id, demographic]) => supabase.from("mangas").update({ demographic }).eq("id", id))
  );
  return mangas.map((m) => (patched.has(m.id) ? { ...m, demographic: patched.get(m.id)! } : m));
}

/* ---------------- Fusion des sessions d'un même jour ---------------- */

export interface MergeableMangaLog {
  id: number;
  user_id: string;
  manga_id: number;
  date: string;
  unit: MangaUnit;
  amount: number;
  end_value: number;
  notes?: string | null;
  cover_url?: string | null;
  volume?: number | null;
  rating?: number | null;
}

export type MergedMangaLog<T extends MergeableMangaLog> = T & {
  /** Nombre de sessions regroupées dans cette ligne. */
  sessions: number;
  /** Identifiants de toutes les sessions regroupées (la plus récente d'abord). */
  ids: number[];
  /** Moyenne des notes de chapitres des sessions regroupées (null si aucune). */
  avgRating: number | null;
};

/**
 * Regroupe les sessions d'un même membre, le même jour, sur le même tome :
 * 2 chapitres puis 2 autres du tome 3 → une seule ligne « +4 ch. ». Un nouveau
 * tome reste une ligne à part. Les sessions en tomes ne se regroupent que si
 * elles atteignent le même tome. Entrée attendue : plus récent d'abord.
 */
export function mergeMangaLogs<T extends MergeableMangaLog>(logs: T[]): MergedMangaLog<T>[] {
  const out: (MergedMangaLog<T> & { _ratings: number[]; _notes: string[] })[] = [];
  const byKey = new Map<string, (typeof out)[number]>();
  for (const l of logs) {
    const tome = l.unit === "volume" ? `v${l.end_value}` : `c${l.volume ?? l.cover_url ?? ""}`;
    const key = [l.user_id, l.manga_id, l.date, l.unit, tome].join("|");
    const note = l.notes?.trim();
    const hit = byKey.get(key);
    if (!hit) {
      const row = { ...l, sessions: 1, ids: [l.id], avgRating: null, _ratings: l.rating ? [Number(l.rating)] : [], _notes: note ? [note] : [] };
      byKey.set(key, row);
      out.push(row);
      continue;
    }
    hit.amount += l.amount;
    hit.end_value = Math.max(hit.end_value, l.end_value);
    hit.sessions += 1;
    hit.ids.push(l.id);
    hit.cover_url = hit.cover_url ?? l.cover_url ?? null;
    if (l.rating) hit._ratings.push(Number(l.rating));
    // Les plus anciennes d'abord : on parcourt du plus récent au plus ancien
    if (note && !hit._notes.includes(note)) hit._notes.unshift(note);
  }
  return out.map(({ _ratings, _notes, ...row }) => ({
    ...(row as unknown as MergedMangaLog<T>),
    notes: _notes.length ? _notes.join(" · ") : null,
    avgRating: _ratings.length ? _ratings.reduce((a, b) => a + b, 0) / _ratings.length : null,
  }));
}

/**
 * Demande au serveur d'attribuer les badges manga mérités. Les nouveaux sont
 * annoncés par un évènement (affiché en toast par la coquille de l'app).
 */
export async function checkMangaBadges(): Promise<{ id: string; name: string; tier: number }[]> {
  const res = await fetch("/api/manga/badges/check", { method: "POST" }).catch(() => null);
  if (!res?.ok) return [];
  const json = await res.json().catch(() => null);
  const awarded = (json?.awarded ?? []) as { id: string; name: string; tier: number }[];
  if (awarded.length && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("swena:manga-badges-awarded", { detail: awarded }));
  }
  return awarded;
}

/** Profil manga d'un membre (le profil Swena « livres » reste sur /membre/[id]). */
export function mangaProfileHref(userId: string): string {
  return `/manga/membre/${userId}`;
}

/* ---------------- Tomes lus ---------------- */

export interface VolumeEvent {
  date: string;
  manga_id: number;
  /** Tomes gagnés à cette date. */
  delta: number;
  /** Dernier tome atteint grâce à cette session. */
  volume: number;
  /** Session à l'origine (pour retrouver la couverture du tome). */
  logId: number;
}

/**
 * Tomes lus, y compris quand on ne note que des chapitres : le tome atteint se
 * déduit du chapitre (tome qui le contient). Pour chaque série, chaque nouveau tome
 * atteint compte à la date de la session qui l'a fait atteindre. Si tu notes en
 * tomes, ce sont les tomes notés qui comptent ; on garde la méthode qui en donne le plus.
 */
export function volumeEvents(
  mangas: Pick<Manga, "id" | "current_volume">[],
  logs: Pick<MangaLog, "id" | "manga_id" | "date" | "unit" | "amount" | "end_value" | "volume">[]
): VolumeEvent[] {
  const out: VolumeEvent[] = [];
  const byManga = new Map<number, typeof logs>();
  for (const l of logs) byManga.set(l.manga_id, [...(byManga.get(l.manga_id) ?? []), l]);
  const current = new Map(mangas.map((m) => [m.id, m.current_volume ?? 0]));

  for (const [mangaId, ls] of byManga) {
    const sorted = [...ls].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    // Méthode 1 : tomes notés tels quels
    const fromVolumes: VolumeEvent[] = sorted
      .filter((l) => l.unit === "volume")
      .map((l) => ({ date: l.date, manga_id: mangaId, delta: l.amount, volume: l.end_value, logId: l.id }));
    // Méthode 2 : tome atteint déduit des chapitres lus
    const fromChapters: VolumeEvent[] = [];
    const chapterLogs = sorted.filter((l) => l.unit === "chapter");
    // Série reprise en cours de route (ex. première session qui s'arrête au ch. 1176 après 1 chapitre) :
    // les tomes d'avant ne comptent pas, on part du premier tome connu.
    const first = chapterLogs[0];
    const midway = !!first && first.end_value - first.amount > 0;
    let reached: number | null = midway ? null : 0;
    for (const l of chapterLogs) {
      // Chapitres pas encore sortis en tome : pas de tome, rien à compter
      if (l.volume == null) continue;
      if (reached == null) {
        reached = l.volume;
        continue;
      }
      if (l.volume > reached) {
        fromChapters.push({ date: l.date, manga_id: mangaId, delta: l.volume - reached, volume: l.volume, logId: l.id });
        reached = l.volume;
      }
    }
    // Sessions anciennes sans tome mémorisé : la progression actuelle de la série complète
    // (seulement pour une série lue depuis le début)
    const cur = current.get(mangaId) ?? 0;
    const lastChapter = chapterLogs[chapterLogs.length - 1];
    if (!midway && lastChapter && cur > (reached ?? 0)) {
      fromChapters.push({ date: lastChapter.date, manga_id: mangaId, delta: cur - (reached ?? 0), volume: cur, logId: lastChapter.id });
    }

    const total = (evs: VolumeEvent[]) => evs.reduce((s, e) => s + e.delta, 0);
    out.push(...(total(fromChapters) >= total(fromVolumes) ? fromChapters : fromVolumes));
  }
  return out;
}

export const sumVolumeEvents = (events: VolumeEvent[], datePrefix = "") =>
  events.filter((e) => e.date.startsWith(datePrefix)).reduce((s, e) => s + e.delta, 0);

/**
 * Remet le tome en cours des séries en lecture d'équerre avec la dernière session en chapitres
 * (le tome qui contient le chapitre atteint). Corrige les séries dont le tome n'avait pas suivi.
 * Renvoie les séries à jour.
 */
export async function syncVolumesFromLogs(mangas: Manga[]): Promise<Manga[]> {
  const reading = mangas.filter((m) => m.status === "reading" && m.current_chapter > 0);
  if (!reading.length) return mangas;
  const { data } = await supabase
    .from("manga_logs")
    .select("manga_id, end_value, volume")
    .in("manga_id", reading.map((m) => m.id))
    .eq("unit", "chapter")
    .not("volume", "is", null)
    .order("date", { ascending: false })
    .order("id", { ascending: false });
  const rows = (data ?? []) as { manga_id: number; end_value: number; volume: number }[];
  const fixes = new Map<number, number>();
  for (const m of reading) {
    const hit = rows.find((r) => r.manga_id === m.id && r.end_value === m.current_chapter);
    if (hit && hit.volume !== m.current_volume) fixes.set(m.id, hit.volume);
  }
  if (!fixes.size) return mangas;
  await Promise.all([...fixes].map(([id, current_volume]) => supabase.from("mangas").update({ current_volume }).eq("id", id)));
  return mangas.map((m) => (fixes.has(m.id) ? { ...m, current_volume: fixes.get(m.id)! } : m));
}
