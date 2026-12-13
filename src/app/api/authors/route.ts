import { NextResponse, after } from "next/server";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { mirrorCover, isMirrored } from "../../../lib/coverMirror.server";
import { AUTHOR_CACHE_VERSION, authorKey, type AuthorInfo, type AuthorWork, type AuthorFacts } from "../../../lib/authorTypes";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Fiche auteur, gardée en base (table authors) et rafraîchie tous les 30 jours :
//  - bio, description et photo : Wikipédia en français (photo copiée dans notre stockage)
//  - œuvres et faits (prix, adaptations, naissance) : Wikidata, une entrée par œuvre (pas de traductions en double)
//  - couvertures et œuvres manquantes : Open Library (couvertures copiées chez nous)

const UA = { "User-Agent": "Swena/1.0 (fiches auteurs)" };
const REFRESH_DAYS = 30;

const norm = (s: string) => (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
/** Clé de comparaison des titres : sans article de tête (« L'Idiot » = « Idiot », « The Gambler » = « Gambler »). */
const titleKey = (s: string) => norm(s).replace(/^(l|le|la|les|un|une|des|the|a|an) /, "");
const LATIN = /^[\p{Script=Latin}\p{N}\p{P}\p{S}\s]+$/u;
const WRITER = /(écriv|ecriv|romanc|auteur|autrice|poète|poetesse|poétesse|dramaturge|scénariste|dessinat|mangaka|philosophe|essayiste|historien|journaliste|biograph|illustrat|bédéiste|nouvelliste|conteu|psycholog|chroniqu)/i;
const FRANCOPHONE = /(français|française|belge|suisse|québécois|québécoise|francophone|luxembourgeois|monégasque)/i;

function admin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
}

async function getJson<T>(url: string, headers: Record<string, string> = {}): Promise<T | null> {
  try {
    const r = await fetch(url, { headers: { ...UA, ...headers }, signal: AbortSignal.timeout(10000), cache: "no-store" });
    if (!r.ok) return null;
    return (await r.json()) as T;
  } catch {
    return null;
  }
}

// ── Wikipédia ────────────────────────────────────────────────────────────────

type WikiSummary = { type?: string; title?: string; description?: string; extract?: string; wikibase_item?: string; thumbnail?: { source?: string; width?: number }; originalimage?: { source?: string; width?: number } };

async function wiki(name: string): Promise<WikiSummary | null> {
  const ok = (w: WikiSummary | null) => !!w && w.type === "standard" && WRITER.test(`${w.description ?? ""} ${(w.extract ?? "").slice(0, 300)}`);
  const direct = await getJson<WikiSummary>(`https://fr.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name.replace(/ /g, "_"))}`);
  if (ok(direct)) return direct;
  const s = await getJson<{ query?: { search?: { title: string }[] } }>(
    `https://fr.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=3&srsearch=${encodeURIComponent(`${name} écrivain`)}`,
  );
  const words = norm(name).split(" ").filter((w) => w.length > 2);
  for (const hit of s?.query?.search ?? []) {
    if (!words.some((w) => norm(hit.title).split(" ").includes(w))) continue;
    const w = await getJson<WikiSummary>(`https://fr.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit.title.replace(/ /g, "_"))}`);
    if (ok(w)) return w;
  }
  return null;
}

/** Introduction complète de la page Wikipédia, en texte brut. */
async function wikiIntro(title: string): Promise<string | null> {
  const d = await getJson<{ query?: { pages?: Record<string, { extract?: string }> } }>(
    `https://fr.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&redirects=1&format=json&titles=${encodeURIComponent(title)}`,
  );
  const text = Object.values(d?.query?.pages ?? {})[0]?.extract
    ?.replace(/\s*\([^()]*\)/g, (m) => (m.length > 60 ? "" : m)) // longues parenthèses (prononciation, noms complets)
    .replace(/\s*\[[^\]]*\]/g, "") // prononciation phonétique [dʒoʊˈæn]
    .replace(/\n+/g, "\n\n")
    .trim();
  return text || null;
}

// ── Wikidata ─────────────────────────────────────────────────────────────────

type Binding = Record<string, { value: string } | undefined>;
async function sparql(q: string): Promise<Binding[]> {
  const d = await getJson<{ results?: { bindings?: Binding[] } }>(
    `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`,
    { Accept: "application/sparql-results+json" },
  );
  return d?.results?.bindings ?? [];
}

const isQid = (s?: string) => !s || /^Q\d+$/.test(s);

async function wikidataWorks(qid: string): Promise<{ fr: string; en: string | null; year: number | null }[]> {
  // titre français obligatoire : pas de titres polonais ou tamouls venus d'éditions étrangères
  const rows = await sparql(`SELECT ?w ?wLabel ?en (MIN(?d) AS ?date) WHERE {
    ?w wdt:P50 wd:${qid} .
    ?w rdfs:label ?wLabel FILTER(lang(?wLabel) = "fr")
    FILTER NOT EXISTS { ?w wdt:P31 wd:Q3331189 }
    FILTER NOT EXISTS { ?w wdt:P31 wd:Q13442814 }
    OPTIONAL { ?w wdt:P577 ?d }
    OPTIONAL { ?w rdfs:label ?en FILTER(lang(?en) = "en") }
  } GROUP BY ?w ?wLabel ?en LIMIT 120`);
  const out = new Map<string, { fr: string; en: string | null; year: number | null }>();
  for (const r of rows) {
    const fr = r.wLabel?.value;
    if (isQid(fr) || !r.w) continue;
    const prev = out.get(r.w.value);
    const year = r.date?.value ? Number(r.date.value.slice(0, 4)) : null;
    if (!prev) out.set(r.w.value, { fr: fr!, en: r.en?.value ?? null, year: Number.isFinite(year) ? year : null });
  }
  return [...out.values()];
}

async function wikidataFacts(qid: string): Promise<AuthorFacts> {
  const [base, awards, adapt] = await Promise.all([
    sparql(`SELECT ?birth ?placeLabel ?death ?deathPlaceLabel ?pseudo WHERE {
      OPTIONAL { wd:${qid} wdt:P569 ?birth } OPTIONAL { wd:${qid} wdt:P19 ?place }
      OPTIONAL { wd:${qid} wdt:P570 ?death } OPTIONAL { wd:${qid} wdt:P20 ?deathPlace }
      OPTIONAL { wd:${qid} wdt:P742 ?pseudo }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "fr,en". } } LIMIT 1`),
    sparql(`SELECT DISTINCT ?aLabel WHERE { wd:${qid} wdt:P166 ?a . ?a rdfs:label ?aLabel FILTER(lang(?aLabel) = "fr") } LIMIT 12`),
    // titre français obligatoire (sinon « Will You Be There? »)
    sparql(`SELECT DISTINCT ?f ?fLabel (MIN(?d) AS ?date) WHERE {
      ?w wdt:P50 wd:${qid} . ?f wdt:P144 ?w . ?f rdfs:label ?fLabel FILTER(lang(?fLabel) = "fr")
      OPTIONAL { ?f wdt:P577 ?d } } GROUP BY ?f ?fLabel LIMIT 20`),
  ]);
  const b = base[0] ?? {};
  const seen = new Set<string>();
  const adaptations = adapt
    .map((r) => ({ title: r.fLabel?.value ?? "", year: r.date?.value ? Number(r.date.value.slice(0, 4)) : null }))
    .filter((a) => !isQid(a.title) && !seen.has(norm(a.title)) && seen.add(norm(a.title)))
    .sort((x, y) => (x.year ?? 9999) - (y.year ?? 9999));
  const place = (v?: string) => (isQid(v) ? null : v ?? null);
  return {
    birth: b.birth?.value?.slice(0, 10) ?? null,
    birthPlace: place(b.placeLabel?.value),
    death: b.death?.value?.slice(0, 10) ?? null,
    deathPlace: place(b.deathPlaceLabel?.value),
    pseudonym: b.pseudo?.value ?? null,
    awards: awards.map((r) => r.aLabel?.value ?? "").filter(Boolean),
    adaptations,
  };
}

// ── Open Library ─────────────────────────────────────────────────────────────

type OLDoc = {
  key?: string; title?: string; first_publish_year?: number; cover_i?: number; edition_count?: number; language?: string[];
  editions?: { docs?: { title?: string; cover_i?: number; isbn?: string[] }[] };
};
type OLItem = { title: string; year: number | null; coverUrl: string | null; editions: number; isbn: string | null };

function cleanTitle(t: string): string {
  let s = t
    .replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&apos;|&#39;/g, "'").replace(/&quot;/g, '"')
    .split(" ; ")[0].split(" / ")[0].replace(/\s+/g, " ").trim();
  s = s
    .replace(/,\s*$/, "")
    .replace(/\s*\[[^\]]*\]/g, "")
    .replace(/\s*\((?:[^)]*\b(?:edition|édition|collector|poche|tome|vol\.?|french|english|anglais)\b[^)]*)\)/gi, "")
    .replace(/\s+-\s+(?:collector|édition collector|poche|edition)$/i, "")
    .replace(/\s*:\s*(a novel|roman|novel)$/i, "")
    .replace(/^["«\s]+|["»\s]+$/g, "")
    .trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const olCover = (id?: number) => (id ? `https://covers.openlibrary.org/b/id/${id}-M.jpg` : null);

async function openLibrary(name: string, francophone: boolean): Promise<{ fr: OLItem[]; other: OLItem[] }> {
  const a = await getJson<{ docs?: { key: string; name: string; work_count?: number }[] }>(
    `https://openlibrary.org/search/authors.json?q=${encodeURIComponent(name)}&limit=5`,
  );
  const target = norm(name).split(" ").filter((w) => w.length > 2);
  const author = (a?.docs ?? [])
    .filter((d) => { const n = norm(d.name).split(" "); return target.every((w) => n.includes(w)) || target.filter((w) => n.includes(w)).length >= Math.min(2, target.length); })
    .sort((x, y) => (y.work_count ?? 0) - (x.work_count ?? 0))[0];
  const by = author ? `author_key=${author.key}` : `author=${encodeURIComponent(name)}`;
  const fields = "key,title,first_publish_year,cover_i,edition_count,language,editions,editions.title,editions.cover_i,editions.isbn";
  const [fr, all] = await Promise.all([
    getJson<{ docs?: OLDoc[] }>(`https://openlibrary.org/search.json?${by}&language=fre&sort=editions&limit=60&fields=${fields}`),
    // auteur francophone : ses titres anglais ne sont que des traductions, inutile de les chercher
    francophone ? Promise.resolve(null) : getJson<{ docs?: OLDoc[] }>(`https://openlibrary.org/search.json?${by}&sort=editions&limit=60&fields=${fields}`),
  ]);
  const toItem = (d: OLDoc, preferEdition: boolean): OLItem | null => {
    const ed = d.editions?.docs?.[0];
    const raw = preferEdition && ed?.title ? ed.title : d.title && LATIN.test(d.title) ? d.title : ed?.title || d.title;
    if (!raw) return null;
    const title = cleanTitle(raw);
    if (!title || title.length > 90) return null;
    const isbn = (ed?.isbn ?? []).map((i) => i.replace(/[^0-9Xx]/g, "")).find((i) => i.length === 13) ?? null;
    return { title, year: d.first_publish_year ?? null, coverUrl: olCover(ed?.cover_i || d.cover_i), editions: d.edition_count ?? 0, isbn };
  };
  const frItems = (fr?.docs ?? []).map((d) => toItem(d, true)).filter((x): x is OLItem => !!x);
  const other = (all?.docs ?? [])
    .filter((d) => { const l = d.language ?? []; return !l.includes("fre") && l.includes("eng") && (l.length === 1 || (d.edition_count ?? 0) >= 2); })
    .map((d) => toItem(d, false))
    .filter((x): x is OLItem => !!x);
  return { fr: frItems, other };
}

async function coverFor(title: string, author: string): Promise<string | null> {
  const d = await getJson<{ docs?: { cover_i?: number }[] }>(
    `https://openlibrary.org/search.json?title=${encodeURIComponent(title)}&author=${encodeURIComponent(author)}&limit=3&fields=cover_i`,
  );
  return olCover(d?.docs?.find((x) => x.cover_i)?.cover_i);
}

// ── Assemblage ───────────────────────────────────────────────────────────────

async function build(name: string): Promise<AuthorInfo> {
  const w = await wiki(name);
  const francophone = FRANCOPHONE.test(`${w?.description ?? ""} ${(w?.extract ?? "").slice(0, 200)}`);
  const qid = w?.wikibase_item;
  const [intro, wdWorks, facts, ol] = await Promise.all([
    w?.title ? wikiIntro(w.title) : Promise.resolve(null),
    qid ? wikidataWorks(qid) : Promise.resolve([]),
    qid ? wikidataFacts(qid) : Promise.resolve({} as AuthorFacts),
    openLibrary(name, francophone),
  ]);

  const olByTitle = new Map<string, OLItem>();
  for (const it of [...ol.fr, ...ol.other]) if (!olByTitle.has(titleKey(it.title))) olByTitle.set(titleKey(it.title), it);

  const works: AuthorWork[] = [];
  const seen = new Set<string>();
  const push = (wk: AuthorWork) => {
    const keys = [wk.title, ...(wk.aliases ?? [])].map(titleKey).filter(Boolean);
    if (keys.some((k) => seen.has(k))) return;
    keys.forEach((k) => seen.add(k));
    works.push(wk);
  };
  // 1. œuvres Wikidata : titre français, titre anglais gardé comme alias (repère les traductions)
  for (const wd of wdWorks) {
    const match = olByTitle.get(titleKey(wd.fr)) ?? (wd.en ? olByTitle.get(titleKey(wd.en)) : undefined);
    push({
      key: `wd-${norm(wd.fr).replace(/ /g, "-")}`,
      title: cleanTitle(wd.fr),
      year: wd.year ?? match?.year ?? null,
      coverUrl: match?.coverUrl ?? null,
      editions: match?.editions ?? 0,
      isbn: match?.isbn ?? null,
      aliases: wd.en && norm(wd.en) !== norm(wd.fr) ? [wd.en] : [],
    });
  }
  // 2. éditions françaises d'Open Library ; 3. livres anglais, seulement pour un auteur peu traduit
  //    (sinon ce ne sont que des traductions de livres déjà listés)
  const frenchCount = new Set([...wdWorks.map((w) => norm(w.fr)), ...ol.fr.map((i) => norm(i.title))]).size;
  for (const it of [...ol.fr, ...(frenchCount >= 1 ? [] : ol.other)]) {
    push({ key: `ol-${norm(it.title).replace(/ /g, "-")}`, title: it.title, year: it.year, coverUrl: it.coverUrl, editions: it.editions, isbn: it.isbn, aliases: [] });
  }
  const list = works.sort((x, y) => y.editions - x.editions || (y.year ?? 0) - (x.year ?? 0)).slice(0, 40);

  // couvertures manquantes des œuvres Wikidata
  await Promise.all(list.filter((x) => !x.coverUrl).slice(0, 12).map(async (x) => { x.coverUrl = await coverFor(x.title, name); }));

  return {
    name,
    description: w?.description ?? null,
    bio: intro && intro.length > (w?.extract?.length ?? 0) ? intro : w?.extract ?? null,
    // vignette Wikimédia en 500 px (taille standard : les autres, comme 480, sont refusées) : nette et légère à copier
    // (Wikimédia refuse d'agrandir une image plus petite : dans ce cas on garde la vignette telle quelle)
    photo: !w?.thumbnail?.source ? null
      : (w.originalimage?.width ?? 0) > 500 ? w.thumbnail.source.replace(/\/\d+px-/, "/500px-")
      : w.thumbnail.source,
    facts,
    works: list,
  };
}

/** Photo et couvertures copiées dans notre stockage, puis la fiche mise à jour. */
async function mirrorAll(key: string, info: AuthorInfo) {
  const db = admin();
  const photo = info.photo && !isMirrored(info.photo)
    ? (await mirrorCover(info.photo, `authors/${createHash("sha1").update(key).digest("hex")}.webp`)) ?? info.photo
    : info.photo;
  const works = [...info.works];
  for (let i = 0; i < works.length; i += 6) {
    await Promise.all(works.slice(i, i + 6).map(async (wk, j) => {
      if (wk.coverUrl && !isMirrored(wk.coverUrl)) {
        const m = await mirrorCover(wk.coverUrl);
        works[i + j] = { ...wk, coverUrl: m ?? wk.coverUrl };
      }
    }));
  }
  await db.from("authors").update({ photo_url: photo, works }).eq("key", key);
}

export async function GET(req: Request) {
  const name = new URL(req.url).searchParams.get("nom")?.trim();
  if (!name || name.length < 2) return NextResponse.json({ error: "nom manquant" }, { status: 400 });
  const key = authorKey(name);
  const db = admin();

  const { data: row } = await db.from("authors").select("*").eq("key", key).maybeSingle();
  const fresh = row && row.facts?.v === AUTHOR_CACHE_VERSION && Date.now() - Date.parse(row.fetched_at) < REFRESH_DAYS * 86400000;
  if (row && fresh) {
    // images pas encore copiées chez nous (copie interrompue) : on relance la copie
    const pending = (row.photo_url && !isMirrored(row.photo_url)) || (row.works ?? []).some((w: AuthorWork) => w.coverUrl && !isMirrored(w.coverUrl));
    if (pending) after(() => mirrorAll(key, { name: row.name, description: row.description, bio: row.bio, photo: row.photo_url, facts: row.facts ?? {}, works: row.works ?? [] }));
    return NextResponse.json({ name: row.name, description: row.description, bio: row.bio, photo: row.photo_url, facts: row.facts ?? {}, works: row.works ?? [] } satisfies AuthorInfo);
  }

  const info = await build(name);
  const { error } = await db.from("authors").upsert({
    key, name: info.name, description: info.description, bio: info.bio, photo_url: info.photo,
    facts: { ...info.facts, v: AUTHOR_CACHE_VERSION }, works: info.works, fetched_at: new Date().toISOString(),
  });
  // la copie des images se fait après la réponse : le premier visiteur n'attend pas
  if (!error) after(() => mirrorAll(key, info));
  return NextResponse.json(info);
}
