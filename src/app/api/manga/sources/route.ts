import { NextRequest, NextResponse } from "next/server";

// Où lire une série légalement : plateformes officielles (liens AniList), puis le chapitre officiel
// de MangaDex quand il existe (ex. MANGA Plus en VF). MangaDex hébergeant aussi des scans de fans,
// ses pages ne sont proposées qu'en dernier recours, avec leur langue.
export const maxDuration = 30;

const UA = "Swena/1.0 (tracker de lecture perso)";
const LANG_RANK: Record<string, number> = { French: 0, English: 1 };
const LANG_CODE: Record<string, string> = { French: "fr", English: "en", Japanese: "ja", Korean: "ko", Spanish: "es", German: "de", Thai: "th", Chinese: "zh", Indonesian: "id", Portuguese: "pt" };
const CODE_LABEL: Record<string, string> = { fr: "Français", en: "Anglais", ja: "Japonais", ko: "Coréen", es: "Espagnol", de: "Allemand", th: "Thaï", zh: "Chinois", id: "Indonésien", pt: "Portugais" };
const LANG_FR: Record<string, string> = { French: "Français", English: "Anglais", Japanese: "Japonais", Korean: "Coréen", Spanish: "Espagnol", German: "Allemand", Thai: "Thaï", Chinese: "Chinois", Indonesian: "Indonésien", Portuguese: "Portugais" };

export type ReadSource = { site: string; url: string; lang: string; langCode: string; official: boolean; chapter?: number; isNext?: boolean };

async function getText(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; Swena)" }, next: { revalidate: 3600 }, signal: AbortSignal.timeout(9000) });
    return r.ok ? await r.text() : null;
  } catch {
    return null;
  }
}

async function getJson<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const r = await fetch(url, { ...init, headers: { "User-Agent": UA, ...(init?.headers ?? {}) }, next: { revalidate: 21600 }, signal: AbortSignal.timeout(9000) });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

type AlLink = { site: string; url: string; type: string; language: string | null };

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const anilistId = Number(sp.get("anilist"));
  const title = (sp.get("title") ?? "").slice(0, 120);
  const country = sp.get("country");
  // Prochain chapitre à lire (le tien + 1) : quand la plateforme le permet, le lien mène directement dessus
  const next = Number.isInteger(Number(sp.get("next"))) && Number(sp.get("next")) > 0 ? Number(sp.get("next")) : null;
  const sources: ReadSource[] = [];

  // 1. Plateformes officielles référencées sur AniList
  if (Number.isInteger(anilistId) && anilistId > 0) {
    const al = await getJson<{ data?: { Media?: { countryOfOrigin: string | null; externalLinks: AlLink[] } } }>("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: `query($id:Int){Media(id:$id,type:MANGA){countryOfOrigin externalLinks{site url type language}}}`, variables: { id: anilistId } }),
    });
    const seen = new Set<string>();
    for (const l of al?.data?.Media?.externalLinks ?? []) {
      if (l.type !== "STREAMING" || !l.url) continue;
      const lang = l.language ?? "Japanese";
      const key = `${l.site}|${lang}`;
      if (seen.has(key)) continue;
      seen.add(key);
      sources.push({ site: l.site, url: l.url, lang: LANG_FR[lang] ?? lang, langCode: LANG_CODE[lang] ?? "xx", official: true });
    }
  }

  // Webtoon : le flux RSS donne le dernier épisode ; le numéro d'épisode du site peut être décalé du numéro de chapitre
  for (const s of sources) {
    const m = s.url.match(/^https:\/\/www\.webtoons\.com\/([a-z-]+)\/([^/]+)\/([^/]+)\/list\?title_no=(\d+)/);
    if (!m || !["fr", "en"].includes(s.langCode)) continue;
    const [, loc, genre, slug, no] = m;
    const xml = await getText(`https://www.webtoons.com/${loc}/${genre}/${slug}/rss?title_no=${no}`);
    const it = xml?.match(/<item>[\s\S]*?<title><!\[CDATA\[(.*?)\]\]><\/title>[\s\S]*?episode_no=(\d+)/);
    const latest = Number(it?.[1].match(/(\d+)/)?.[1]);
    const epNo = Number(it?.[2]);
    if (!latest || !epNo) continue;
    const target = next && next <= latest ? next : latest;
    s.chapter = target;
    s.isNext = !!next && next <= latest;
    s.url = `https://www.webtoons.com/${loc}/${genre}/${slug}/ep-${target}/viewer?title_no=${no}&episode_no=${target + (epNo - latest)}`;
  }

  // 2. MangaDex : chapitre officiel en français / anglais, sinon page de lecture avec sa langue
  const mdParam = sp.get("md");
  let mdId = mdParam && /^[0-9a-f-]{36}$/.test(mdParam) ? mdParam : null;
  if (!mdId && anilistId) {
    const q = new URLSearchParams({ title, limit: "15" });
    ["safe", "suggestive", "erotica"].forEach((c) => q.append("contentRating[]", c));
    const res = await getJson<{ data: { id: string; attributes: { links?: Record<string, string> | null } }[] }>(`https://api.mangadex.org/manga?${q}`);
    mdId = res?.data?.find((m) => m.attributes.links?.al === String(anilistId))?.id ?? null;
  }
  if (mdId) {
    const meta = await getJson<{ data?: { attributes?: { availableTranslatedLanguages?: string[] } } }>(`https://api.mangadex.org/manga/${mdId}`);
    const available = meta?.data?.attributes?.availableTranslatedLanguages ?? [];
    for (const code of ["fr", "en"]) {
      if (!available.includes(code)) continue;
      const q = new URLSearchParams({ manga: mdId, limit: "20", "order[chapter]": "desc" });
      q.append("translatedLanguage[]", code);
      if (next) {
        const q2 = new URLSearchParams(q);
        q2.append("chapter[]", String(next));
        ["safe", "suggestive", "erotica"].forEach((c) => q2.append("contentRating[]", c));
        const r2 = await getJson<{ data: { id: string; attributes: { chapter: string | null; externalUrl: string | null } }[] }>(`https://api.mangadex.org/chapter?${q2}`);
        const hit = r2?.data ?? [];
        if (hit.length) {
          const off = hit.find((c) => c.attributes.externalUrl);
          if (off) {
            const host = new URL(off.attributes.externalUrl!).hostname.replace(/^www\./, "");
            sources.unshift({ site: /mangaplus/.test(host) ? "MANGA Plus" : host, url: off.attributes.externalUrl!, lang: CODE_LABEL[code], langCode: code, official: true, chapter: next, isNext: true });
          } else {
            sources.push({ site: "MangaDex", url: `https://mangadex.org/chapter/${hit[0].id}`, lang: CODE_LABEL[code], langCode: code, official: false, chapter: next, isNext: true });
          }
          continue;
        }
      }
      ["safe", "suggestive", "erotica"].forEach((c) => q.append("contentRating[]", c));
      const res = await getJson<{ data: { id: string; attributes: { chapter: string | null; externalUrl: string | null } }[] }>(`https://api.mangadex.org/chapter?${q}`);
      const chapters = (res?.data ?? []).filter((c) => c.attributes.chapter && !isNaN(Number(c.attributes.chapter)));
      if (!chapters.length) continue;
      const max = Math.max(...chapters.map((c) => Number(c.attributes.chapter)));
      const same = chapters.filter((c) => Number(c.attributes.chapter) === max);
      const official = same.find((c) => c.attributes.externalUrl);
      if (official) {
        const host = new URL(official.attributes.externalUrl!).hostname.replace(/^www\./, "");
        const site = /mangaplus/.test(host) ? "MANGA Plus" : host;
        sources.unshift({ site, url: official.attributes.externalUrl!, lang: CODE_LABEL[code], langCode: code, official: true, chapter: max });
      } else {
        sources.push({ site: "MangaDex", url: `https://mangadex.org/chapter/${same[0].id}`, lang: CODE_LABEL[code], langCode: code, official: false, chapter: max });
      }
    }
  }

  // 3. Manhwa / manhua sans plateforme connue : recherche directe sur Webtoon
  if ((country === "KR" || country === "CN") && !sources.some((s) => /webtoon/i.test(s.site))) {
    sources.push({ site: "WEBTOON", url: `https://www.webtoons.com/fr/search?keyword=${encodeURIComponent(title)}`, lang: "Français", langCode: "fr", official: true });
  }

  // Doublons de plateforme : on garde la meilleure langue ; officiel d'abord, puis français, anglais, le reste
  const rank = (s: ReadSource) => (s.official ? 0 : 10) + (s.langCode === "fr" ? 0 : s.langCode === "en" ? 1 : 2);
  const best = new Map<string, ReadSource>();
  for (const s of sources.sort((a, b) => rank(a) - rank(b))) {
    const k = s.site.toLowerCase().replace(/\s+/g, "");
    if (!best.has(k)) best.set(k, s);
  }
  const out = [...best.values()].sort((a, b) => rank(a) - rank(b) || (LANG_RANK[a.lang] ?? 2) - (LANG_RANK[b.lang] ?? 2));
  return NextResponse.json({ sources: out.slice(0, 3), more: Math.max(0, out.length - 3) }, { headers: { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400" } });
}
