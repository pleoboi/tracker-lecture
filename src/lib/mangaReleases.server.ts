import { adminSupabase, sendPushToUser } from "./push.server";

// MangaDex bloque les appels navigateur (challenge anti-bot) mais répond
// normalement côté serveur avec un User-Agent identifiable.
const MD = "https://api.mangadex.org";
const UA = "Swena/1.0 (tracker de lecture perso)";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function md<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${MD}${path}`, { headers: { "User-Agent": UA }, cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

type MdManga = { id: string; attributes: { links?: Record<string, string> | null } };
type MdChapter = {
  id: string;
  attributes: {
    chapter: string | null;
    title: string | null;
    translatedLanguage: string;
    externalUrl: string | null;
    publishAt: string;
  };
};

/** Retrouve la série MangaDex correspondant à un id AniList (MangaDex stocke le lien "al"). */
export async function resolveMangadexId(title: string, anilistId: number | null): Promise<string | null> {
  if (!anilistId) return null;
  const q = new URLSearchParams({ title, limit: "15" });
  ["safe", "suggestive", "erotica"].forEach((c) => q.append("contentRating[]", c));
  const json = await md<{ data: MdManga[] }>(`/manga?${q}`);
  const hit = json?.data?.find((m) => m.attributes.links?.al === String(anilistId));
  return hit?.id ?? null;
}

export type LatestChapter = { number: number; title: string | null; at: string; url: string };

/**
 * Dernier chapitre sorti, EN FRANÇAIS en priorité : le numéro et le lien viennent de la même entrée
 * (lien officiel MANGA Plus VF quand MangaDex le connaît, sinon la page du chapitre français).
 * Les liens d'une édition anglaise ne mènent pas à la VF : on ne les utilise que s'il n'existe
 * aucun chapitre français pour la série.
 */
export async function fetchLatestChapter(mangadexId: string): Promise<LatestChapter | null> {
  const build = async (langs: string[] | null) => {
    const q = new URLSearchParams({ manga: mangadexId, limit: "30", "order[chapter]": "desc" });
    langs?.forEach((l) => q.append("translatedLanguage[]", l));
    ["safe", "suggestive", "erotica"].forEach((c) => q.append("contentRating[]", c));
    const json = await md<{ data: MdChapter[] }>(`/chapter?${q}`);
    const chapters = (json?.data ?? []).filter((c) => c.attributes.chapter && !isNaN(Number(c.attributes.chapter)));
    if (!chapters.length) return null;
    const max = Math.max(...chapters.map((c) => Number(c.attributes.chapter)));
    const same = chapters.filter((c) => Number(c.attributes.chapter) === max);
    // Lien officiel en priorité pour la lecture
    const official = same.find((c) => c.attributes.externalUrl);
    const ref = official ?? same[0];
    return {
      number: max,
      title: ref.attributes.title,
      at: same.map((c) => c.attributes.publishAt).sort()[0],
      url: official?.attributes.externalUrl ?? `https://mangadex.org/chapter/${ref.id}`,
    } as LatestChapter;
  };
  return (await build(["fr"])) ?? (await build(null));
}

/**
 * Dernier épisode d'un manhwa / manhua sur Webtoon (français en priorité, sinon anglais), via le lien
 * officiel référencé sur AniList et le flux RSS de la série. MangaDex n'a pas ces séries (liens externes seulement).
 */
export async function fetchWebtoonLatest(anilistId: number): Promise<LatestChapter | null> {
  try {
    const al = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "query($id:Int){Media(id:$id,type:MANGA){externalLinks{site url type language}}}", variables: { id: anilistId } }),
      signal: AbortSignal.timeout(9000),
    }).then((r) => r.json());
    const links = (al?.data?.Media?.externalLinks ?? []) as { site: string; url: string; language: string | null }[];
    const web = (lang: string) => links.find((l) => /^webtoon$/i.test(l.site) && l.language === lang);
    const link = web("French") ?? web("English");
    const m = link?.url.match(/^https:\/\/www\.webtoons\.com\/([a-z-]+)\/([^/]+)\/([^/]+)\/list\?title_no=(\d+)/);
    if (!m) return null;
    const xml = await fetch(`https://www.webtoons.com/${m[1]}/${m[2]}/${m[3]}/rss?title_no=${m[4]}`, { headers: { "User-Agent": "Mozilla/5.0 (compatible; Swena)" }, cache: "no-store", signal: AbortSignal.timeout(9000) }).then((r) => (r.ok ? r.text() : ""));
    const it = xml.match(/<item>[\s\S]*?<title><!\[CDATA\[(.*?)\]\]><\/title>[\s\S]*?<link>(.*?)<\/link>[\s\S]*?<pubDate>(.*?)<\/pubDate>/);
    const n = Number(it?.[1].match(/(\d+)/)?.[1]);
    if (!it || !n) return null;
    return { number: n, title: it[1], at: new Date().toISOString(), url: it[2].replace(/&amp;/g, "&") };
  } catch {
    return null;
  }
}

/** Dernier tome sorti : plus grand numéro de tome connu de MangaDex (toutes langues). */
export async function fetchLatestVolume(mangadexId: string): Promise<number | null> {
  const json = await md<{ volumes?: Record<string, { volume: string }> }>(`/manga/${mangadexId}/aggregate`);
  const nums = Object.values(json?.volumes ?? {})
    .map((v) => Number(v.volume))
    .filter((n) => Number.isFinite(n) && n > 0);
  return nums.length ? Math.floor(Math.max(...nums)) : null;
}

type Row = {
  id: number;
  user_id: string;
  title: string;
  anilist_id: number | null;
  format?: string | null;
  mangadex_id: string | null;
  latest_chapter: number | null;
  current_chapter: number;
  status: string;
};

/**
 * Met à jour le dernier chapitre sorti pour les lignes données (et toutes les
 * lignes des autres membres qui partagent la même série), puis prévient par
 * push les membres qui lisent la série quand un nouveau chapitre apparaît.
 * Pas de notification au premier remplissage (latest_chapter encore vide).
 */
export async function refreshReleases(rows: Row[], opts: { skipNotifyUserId?: string } = {}) {
  const now = new Date().toISOString();
  let checked = 0;
  let released = 0;

  // 1. Rattacher les séries qui n'ont pas encore d'id MangaDex
  for (const r of rows.filter((r) => !r.mangadex_id && r.anilist_id)) {
    const mdId = await resolveMangadexId(r.title, r.anilist_id);
    await sleep(250);
    if (mdId) {
      r.mangadex_id = mdId;
      await adminSupabase.from("mangas").update({ mangadex_id: mdId }).eq("anilist_id", r.anilist_id!).is("mangadex_id", null);
    } else {
      // Pas trouvé : on note la vérification pour ne pas réessayer à chaque ouverture
      await adminSupabase.from("mangas").update({ latest_checked_at: now }).eq("id", r.id);
    }
  }

  // 2. Un appel par série, pas par membre
  const ids = [...new Set(rows.map((r) => r.mangadex_id).filter(Boolean))] as string[];
  for (const mdId of ids) {
    const latest = await fetchLatestChapter(mdId);
    await sleep(250);
    checked++;
    if (!latest) {
      await adminSupabase.from("mangas").update({ latest_checked_at: now }).eq("mangadex_id", mdId);
      continue;
    }

    const { data: all } = await adminSupabase
      .from("mangas")
      .select("id, user_id, title, latest_chapter, current_chapter, status")
      .eq("mangadex_id", mdId);
    const members = (all ?? []) as Row[];

    await adminSupabase
      .from("mangas")
      .update({
        latest_chapter: latest.number,
        latest_chapter_title: latest.title,
        latest_chapter_at: latest.at,
        latest_chapter_url: latest.url,
        latest_checked_at: now,
      })
      .eq("mangadex_id", mdId);

    // Colonne ajoutée par la migration v41 : mise à jour séparée pour ne rien casser si elle manque.
    const latestVolume = await fetchLatestVolume(mdId);
    if (latestVolume) await adminSupabase.from("mangas").update({ latest_volume: latestVolume }).eq("mangadex_id", mdId);

    for (const m of members) {
      const isNew = m.latest_chapter != null && latest.number > Number(m.latest_chapter);
      if (!isNew || m.status !== "reading" || m.user_id === opts.skipNotifyUserId) continue;
      released++;
      await sendPushToUser(
        m.user_id,
        {
          title: `${m.title} · chapitre ${latest.number}`,
          body: latest.title ? `« ${latest.title} » est sorti.` : "Un nouveau chapitre vient de sortir.",
          url: `/manga/${m.id}`,
        },
        "manga",
      );
    }
  }

  // 3. Manhwa / manhua : Webtoon (MangaDex n'a pas leurs chapitres)
  const toons = rows.filter((r) => (r.format === "MANHWA" || r.format === "MANHUA") && r.anilist_id);
  for (const aid of [...new Set(toons.map((r) => r.anilist_id!))]) {
    const latest = await fetchWebtoonLatest(aid);
    checked++;
    if (!latest) continue;
    const { data: all } = await adminSupabase.from("mangas").select("id, user_id, title, latest_chapter, current_chapter, status").eq("anilist_id", aid);
    await adminSupabase
      .from("mangas")
      .update({ latest_chapter: latest.number, latest_chapter_title: latest.title, latest_chapter_url: latest.url, latest_checked_at: now })
      .eq("anilist_id", aid);
    for (const m of (all ?? []) as Row[]) {
      const isNew = m.latest_chapter != null && latest.number > Number(m.latest_chapter);
      if (!isNew || m.status !== "reading" || m.user_id === opts.skipNotifyUserId) continue;
      released++;
      await sendPushToUser(m.user_id, { title: `${m.title} · chapitre ${latest.number}`, body: "Un nouveau chapitre vient de sortir.", url: `/manga/${m.id}` }, "manga");
    }
  }

  return { checked, released };
}

/** Séries à surveiller : uniquement celles en cours de parution (pas les séries finies ni en hiatus, ex. Vagabond). */
export const RELEASE_ROW_SELECT = "id, user_id, title, anilist_id, format, mangadex_id, latest_chapter, current_chapter, status, publication_status, total_chapters, latest_checked_at";

export function needsReleaseTracking(r: { publication_status: string | null; status: string }) {
  if (r.status === "completed" || r.status === "abandoned") return false;
  return r.publication_status === "RELEASING";
}

/* ---------------- Couvertures de tomes ---------------- */

type MdCover = { attributes: { volume: string | null; locale: string | null; fileName: string } };

type MdAggregate = { volumes?: Record<string, { volume: string; chapters: Record<string, unknown> }> };

/** Agrégat MangaDex : tomes numérotés triés, et si les chapitres y sont vraiment rattachés aux tomes. */
async function loadAggregate(mangadexId: string) {
  const json = await md<MdAggregate>(`/manga/${mangadexId}/aggregate`);
  const vols = Object.values(json?.volumes ?? {})
    .filter((v) => v.volume !== "none" && Number.isFinite(Number(v.volume)))
    .sort((x, y) => Number(x.volume) - Number(y.volume));
  const mapped = vols.reduce((n, v) => n + Object.keys(v.chapters).length, 0);
  // Séries licenciées (ex. Black Clover) : MangaDex n'a que quelques chapitres rattachés à un tome,
  // l'agrégat n'est alors pas fiable.
  return { vols, wellMapped: mapped >= 30 };
}

type VolRange = { volume: number; last: number };
const wikiCache = new Map<string, VolRange[] | null>();
const WIKI_HEADERS = { "User-Agent": "Swena/1.0 (manga volume lookup)" };

/**
 * Dernier chapitre de chaque tome, d'après la page Wikipédia « List of X chapters » (nombre de
 * chapitres listés par tome, cumulés). Sert quand MangaDex ne relie pas les chapitres aux tomes.
 */
async function wikipediaVolumeRanges(title: string): Promise<VolRange[] | null> {
  const key = title.trim().toLowerCase();
  if (wikiCache.has(key)) return wikiCache.get(key)!;
  let ranges: VolRange[] | null = null;
  try {
    const q = encodeURIComponent(`List of ${title} chapters`);
    const search = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=3&srsearch=${q}`,
      { headers: WIKI_HEADERS, signal: AbortSignal.timeout(8000) }
    ).then((r) => r.json());
    const page = (search?.query?.search ?? [])
      .map((x: { title: string }) => x.title)
      .find((t: string) => /^List of .+ chapters$/i.test(t));
    if (page) {
      const parsed = await fetch(
        `https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(page)}&prop=wikitext&format=json&formatversion=2`,
        { headers: WIKI_HEADERS, signal: AbortSignal.timeout(8000) }
      ).then((r) => r.json());
      const text: string = parsed?.parse?.wikitext ?? "";
      let cum = 0;
      const out: VolRange[] = [];
      for (const block of text.split(/\{\{Graphic novel list/i).slice(1)) {
        const vn = Number(block.match(/VolumeNumber\s*=\s*([\d.]+)/i)?.[1]);
        const n = (block.match(/\{\{\s*Nihongo/gi) ?? []).length;
        if (!Number.isFinite(vn) || !n) continue;
        cum += n;
        out.push({ volume: vn, last: cum });
      }
      if (out.length >= 2) ranges = out;
    }
  } catch {
    ranges = null;
  }
  wikiCache.set(key, ranges);
  return ranges;
}

/** Tome qui contient un chapitre. `beyond` : le chapitre est plus récent que le dernier tome relié. */
async function resolveVolume(
  mangadexId: string,
  chapter: number,
  title?: string | null
): Promise<{ vol: number | null; beyond: boolean }> {
  const { vols, wellMapped } = await loadAggregate(mangadexId);
  const fromAggregate = () => {
    for (const v of vols) if (Object.keys(v.chapters).some((c) => Math.floor(Number(c)) === chapter)) return Number(v.volume);
    return null;
  };
  if (wellMapped) {
    const vol = fromAggregate();
    return { vol, beyond: vol == null };
  }
  const ranges = title ? await wikipediaVolumeRanges(title) : null;
  if (ranges) {
    const hit = ranges.find((r) => Math.floor(chapter) <= r.last);
    return hit ? { vol: hit.volume, beyond: false } : { vol: null, beyond: true };
  }
  return { vol: fromAggregate(), beyond: false };
}

/**
 * Dernier chapitre (entier) d'un tome : là où on en est quand on a fini ce tome.
 * L'agrégat MangaDex mélange plusieurs numérotations (chapitres bonus 0.05, anciennes
 * éditions) : on parcourt les tomes dans l'ordre et on ne garde que les chapitres entiers
 * au-delà de la fin du tome précédent.
 */
export async function lastChapterOfVolume(mangadexId: string, volume: number, title?: string | null): Promise<number | null> {
  const { vols, wellMapped } = await loadAggregate(mangadexId);
  if (!wellMapped && title) {
    const hit = (await wikipediaVolumeRanges(title))?.find((r) => r.volume === volume);
    if (hit) return hit.last;
  }
  let prevMax = 0;
  for (const v of vols) {
    const nums = Object.keys(v.chapters)
      .map(Number)
      .filter((n) => Number.isFinite(n) && n >= 1 && Number.isInteger(n) && n > prevMax);
    const max = nums.length ? Math.max(...nums) : null;
    if (Number(v.volume) === volume) return max ?? (prevMax || null);
    if (max != null) prevMax = max;
  }
  return null;
}

/**
 * Couverture du tome lu (ou du tome qui contient le chapitre lu), et numéro de
 * ce tome. Édition française en priorité, sinon japonaise. Si le tome n'a pas
 * encore de couverture (chapitres pas encore reliés), on prend le dernier tome connu.
 */
export async function findLogCover(
  mangadexId: string,
  unit: "chapter" | "volume",
  value: number,
  title?: string | null
): Promise<{ cover: string | null; volume: number | null; chapter: number | null }> {
  const resolved = unit === "volume" ? { vol: value, beyond: false } : await resolveVolume(mangadexId, value, title);
  const vol = resolved.vol;
  const chapter = unit === "volume" ? await lastChapterOfVolume(mangadexId, value, title) : null;
  // Tome inconnu alors que le chapitre devrait en avoir un : pas de couverture plutôt que celle du dernier tome.
  if (vol == null && !resolved.beyond) return { cover: null, volume: null, chapter };
  const covers: MdCover[] = [];
  for (let offset = 0; offset < 300; offset += 100) {
    const json = await md<{ data: MdCover[]; total: number }>(
      `/cover?manga[]=${mangadexId}&limit=100&offset=${offset}&order[volume]=asc`
    );
    covers.push(...(json?.data ?? []));
    if (!json || covers.length >= json.total) break;
  }
  const numbered = covers.filter((c) => c.attributes.volume && !isNaN(Number(c.attributes.volume)));
  if (!numbered.length) return { cover: null, volume: vol, chapter };
  const rank = (c: MdCover) => (c.attributes.locale === "fr" ? 0 : c.attributes.locale === "ja" ? 1 : 2);
  const vols = [...new Set(numbered.map((c) => Number(c.attributes.volume)))].sort((a, b) => a - b);
  const target = vol != null ? [...vols].reverse().find((v) => v <= vol) ?? vols[0] : vols[vols.length - 1];
  const best = numbered.filter((c) => Number(c.attributes.volume) === target).sort((a, b) => rank(a) - rank(b))[0];
  return { cover: `https://uploads.mangadex.org/covers/${mangadexId}/${best.attributes.fileName}.256.jpg`, volume: vol, chapter };
}

/**
 * Couverture exacte de chaque tome demandé (édition française en priorité, sinon japonaise).
 * Un tome sans couverture connue (pas encore relié) est absent du résultat.
 */
export async function findVolumeCovers(mangadexId: string, volumes: number[]): Promise<{ urls: Record<number, string>; max: number }> {
  const covers: MdCover[] = [];
  for (let offset = 0; offset < 600; offset += 100) {
    const json = await md<{ data: MdCover[]; total: number }>(
      `/cover?manga[]=${mangadexId}&limit=100&offset=${offset}&order[volume]=asc`
    );
    covers.push(...(json?.data ?? []));
    if (!json || covers.length >= json.total) break;
  }
  const rank = (c: MdCover) => (c.attributes.locale === "fr" ? 0 : c.attributes.locale === "ja" ? 1 : 2);
  const out: Record<number, string> = {};
  for (const v of volumes) {
    const best = covers
      .filter((c) => c.attributes.volume != null && Number(c.attributes.volume) === v)
      .sort((a, b) => rank(a) - rank(b))[0];
    if (best) out[v] = `https://uploads.mangadex.org/covers/${mangadexId}/${best.attributes.fileName}.256.jpg`;
  }
  // Dernier tome entier connu : sert à afficher toute la série quand le nombre de tomes n'est pas renseigné
  const max = covers.reduce((m, c) => {
    const n = Number(c.attributes.volume);
    return c.attributes.volume != null && Number.isInteger(n) && n > m ? n : m;
  }, 0);
  return { urls: out, max };
}

/* ---------------- Flux MANGA Plus (toutes séries, VF) ---------------- */

// Groupe officiel "MangaPlus" sur MangaDex : uniquement des chapitres publiés
// par Shueisha, avec leur lien MANGA Plus (externalUrl).
const MANGAPLUS_GROUP = "4f1de6a2-f0c5-4ac5-bce5-02c7dbb67deb";

type MdChapterWithManga = MdChapter & {
  relationships: { id: string; type: string; attributes?: { title?: Record<string, string>; links?: Record<string, string> | null } }[];
};

/**
 * Récupère les dernières sorties MANGA Plus en français et les enregistre dans
 * manga_releases. Numéro, titre et lien viennent de la même entrée MangaDex :
 * le chapitre annoncé est toujours celui vers lequel mène le lien.
 */
export async function syncMangaPlusReleases(): Promise<{ fetched: number; inserted: number; notified?: number }> {
  const q = new URLSearchParams({ limit: "100", "order[readableAt]": "desc" });
  q.append("groups[]", MANGAPLUS_GROUP);
  q.append("translatedLanguage[]", "fr");
  q.append("includes[]", "manga");
  ["safe", "suggestive", "erotica"].forEach((c) => q.append("contentRating[]", c));
  const json = await md<{ data: MdChapterWithManga[] }>(`/chapter?${q}`);
  const chapters = (json?.data ?? []).filter(
    (c) => c.attributes.externalUrl && c.attributes.chapter && !isNaN(Number(c.attributes.chapter))
  );
  if (!chapters.length) return { fetched: 0, inserted: 0 };

  // Ne garder que les chapitres pas encore connus
  const ids = chapters.map((c) => c.id);
  const { data: known } = await adminSupabase.from("manga_releases").select("mangadex_chapter_id").in("mangadex_chapter_id", ids);
  const knownSet = new Set(((known ?? []) as { mangadex_chapter_id: string }[]).map((k) => k.mangadex_chapter_id));
  const fresh = chapters.filter((c) => !knownSet.has(c.id));
  if (!fresh.length) return { fetched: chapters.length, inserted: 0 };

  // Couvertures des séries concernées (un seul appel)
  const mangaIds = [...new Set(fresh.map((c) => c.relationships.find((r) => r.type === "manga")!.id))];
  const mq = new URLSearchParams({ limit: "100" });
  mangaIds.forEach((id) => mq.append("ids[]", id));
  mq.append("includes[]", "cover_art");
  ["safe", "suggestive", "erotica"].forEach((c) => mq.append("contentRating[]", c));
  const mangaJson = await md<{ data: { id: string; relationships: { type: string; attributes?: { fileName?: string } }[] }[] }>(`/manga?${mq}`);
  const coverOf = new Map<string, string>();
  for (const m of mangaJson?.data ?? []) {
    const file = m.relationships.find((r) => r.type === "cover_art")?.attributes?.fileName;
    if (file) coverOf.set(m.id, `https://uploads.mangadex.org/covers/${m.id}/${file}.256.jpg`);
  }

  const rows = fresh.map((c) => {
    const rel = c.relationships.find((r) => r.type === "manga")!;
    const t = rel.attributes?.title ?? {};
    const al = rel.attributes?.links?.al;
    return {
      mangadex_chapter_id: c.id,
      mangadex_manga_id: rel.id,
      anilist_id: al && !isNaN(Number(al)) ? Number(al) : null,
      series_title: t.en || t["ja-ro"] || t.fr || Object.values(t)[0] || "Série",
      chapter: Number(c.attributes.chapter),
      chapter_title: c.attributes.title,
      url: c.attributes.externalUrl!,
      cover_url: coverOf.get(rel.id) ?? null,
      released_at: c.attributes.publishAt,
    };
  });
  await adminSupabase.from("manga_releases").upsert(rows, { onConflict: "mangadex_chapter_id", ignoreDuplicates: true });

  // Prévient tout de suite les lecteurs des séries concernées : une seule fois
  // par chapitre (latest_chapter mis à jour juste après), au numéro et au lien
  // exacts de la sortie MANGA Plus.
  const newestBySeries = new Map<string, (typeof rows)[number]>();
  for (const r of rows) {
    const cur = newestBySeries.get(r.mangadex_manga_id);
    if (!cur || r.chapter > cur.chapter) newestBySeries.set(r.mangadex_manga_id, r);
  }
  let notified = 0;
  for (const r of newestBySeries.values()) {
    const filter = r.anilist_id ? `mangadex_id.eq.${r.mangadex_manga_id},anilist_id.eq.${r.anilist_id}` : `mangadex_id.eq.${r.mangadex_manga_id}`;
    const { data: readers } = await adminSupabase
      .from("mangas")
      .select("id, user_id, title, status, current_chapter, latest_chapter, publication_status")
      .or(filter);
    for (const m of (readers ?? []) as { id: number; user_id: string; title: string; status: string; current_chapter: number; latest_chapter: number | null; publication_status: string | null }[]) {
      if (m.publication_status !== "RELEASING") continue;
      if (m.latest_chapter != null && Number(m.latest_chapter) >= r.chapter) continue;
      await adminSupabase
        .from("mangas")
        .update({
          mangadex_id: r.mangadex_manga_id,
          latest_chapter: r.chapter,
          latest_chapter_title: r.chapter_title,
          latest_chapter_at: r.released_at,
          latest_chapter_url: r.url,
          latest_checked_at: new Date().toISOString(),
        })
        .eq("id", m.id);
      if (m.status !== "reading" || m.current_chapter >= r.chapter) continue;
      notified++;
      await sendPushToUser(
        m.user_id,
        {
          title: `${m.title} · chapitre ${Math.floor(r.chapter)}`,
          body: r.chapter_title ? `« ${r.chapter_title} » est sorti en VF sur MANGA Plus.` : "Un nouveau chapitre est sorti en VF sur MANGA Plus.",
          url: `/manga/${m.id}`,
        },
        "manga",
      );
    }
  }
  return { fetched: chapters.length, inserted: rows.length, notified };
}
