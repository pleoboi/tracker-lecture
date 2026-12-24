// Explorer personnalisé : un profil de goût par lecteur, des lecteurs aux goûts proches, puis des rayons
// générés, notés et ordonnés pour lui. Rien n'est figé : les rayons changent avec la bibliothèque,
// le jour et ce qui a déjà été montré aux dernières visites.
import {
  type AuthorStat, type CatalogBook, type Saga,
  becauseYouRead, notMine, sagas as buildSagas, specific, topAuthors, withCover,
} from "./explore";
import { authorKey } from "./authorTypes";
import { norm } from "./explore";
import { LISTS, matchList, listHref } from "./curatedLists";

export type ShelfMeta = "readers" | "rating" | "author" | "pages";

export type Shelf = {
  id: string;
  /** Famille du rayon : sert à limiter les répétitions (3 rayons de genre au plus, etc.). */
  family: "because" | "saga-next" | "genre" | "author" | "peers" | "discover" | "popular" | "rated" | "sagas" | "authors" | "short" | "long" | "recent" | "trending" | "list";
  kind: "books" | "rank" | "sagas" | "authors";
  kicker: string;
  title: string;
  href?: string;
  meta?: ShelfMeta;
  books?: CatalogBook[];
  sagas?: Saga[];
  authors?: AuthorStat[];
  score: number;
};

export type Feed = {
  hero: Shelf | null;
  shelves: Shelf[];
  /** Niveau de personnalisation atteint : plus la bibliothèque est fournie, plus le fil est précis. */
  level: "cold" | "warm" | "rich";
  topGenres: string[];
  /** Genres cachés pour ce lecteur (sans rapport avec ce qu'il lit, ou qu'il a mal notés). */
  hidden: string[];
};

type Taste = {
  genres: Map<string, number>;
  authors: Map<string, number>;
  medianPages: number;
  mineCount: number;
};

const DAY = 86400000;

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967295;
}
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** Poids d'un signal de lecture : note si elle existe, sinon statut ; l'abandon compte contre. */
function signal(status: string, rating: number) {
  if (rating > 0) return (rating - 2.5) / 2.5; // 1★ = -0,6 · 3★ = 0,2 · 5★ = 1
  switch (status) {
    case "completed": return 0.55;
    case "reading": return 0.5;
    case "to-read": return 0.3;
    case "paused": return 0.2;
    case "abandoned": return -0.45;
    default: return 0.3;
  }
}

function tasteOf(c: CatalogBook[], now: number): Taste {
  const genres = new Map<string, number>();
  const authors = new Map<string, number>();
  const pages: number[] = [];
  let mineCount = 0;
  for (const b of c) {
    if (!b.mine) continue;
    mineCount++;
    if (b.pages > 0) pages.push(b.pages);
    const age = b.myAt ? Math.max(0, (now - Date.parse(b.myAt)) / DAY) : 365;
    const decay = 0.5 + 0.5 * Math.pow(0.5, age / 240); // les goûts récents pèsent plus, sans effacer les anciens
    const w = signal(b.myStatus ?? "", b.myRating) * decay * (b.myRating > 0 ? 1.2 : 1);
    const gs = specific(b.genres);
    for (const g of gs) genres.set(g, (genres.get(g) ?? 0) + w / Math.sqrt(gs.length));
    if (b.author && !/inconnu/i.test(b.author)) authors.set(authorKey(b.author), (authors.get(authorKey(b.author)) ?? 0) + w);
  }
  const norm1 = (m: Map<string, number>) => {
    const max = Math.max(0.0001, ...[...m.values()].map(Math.abs));
    for (const [k, v] of m) m.set(k, v / max);
  };
  norm1(genres); norm1(authors);
  pages.sort((a, b) => a - b);
  return { genres, authors, medianPages: pages.length ? pages[Math.floor(pages.length / 2)] : 0, mineCount };
}

/** Lecteurs aux goûts proches : cosinus sur les signaux de lecture communs, puis note prédite des livres que je n'ai pas. */
function peerScores(c: CatalogBook[], userId: string): Map<string, number> {
  const norms = new Map<string, number>();
  for (const b of c) for (const e of b.byUser) {
    const s = signal(e.s, e.r);
    norms.set(e.u, (norms.get(e.u) ?? 0) + s * s);
  }
  const myNorm = Math.sqrt(norms.get(userId) ?? 0);
  const out = new Map<string, number>();
  if (!myNorm) return out;
  const dot = new Map<string, number>();
  const shared = new Map<string, number>();
  for (const b of c) {
    if (!b.mine) continue;
    const mine = b.byUser.find((e) => e.u === userId);
    if (!mine) continue;
    const sm = signal(mine.s, mine.r);
    for (const e of b.byUser) {
      if (e.u === userId) continue;
      dot.set(e.u, (dot.get(e.u) ?? 0) + sm * signal(e.s, e.r));
      shared.set(e.u, (shared.get(e.u) ?? 0) + 1);
    }
  }
  const sim = new Map<string, number>();
  for (const [u, d] of dot) {
    const n = shared.get(u) ?? 0;
    if (n < 2 || d <= 0) continue; // un seul livre en commun ne prouve rien
    sim.set(u, (d / (myNorm * Math.sqrt(norms.get(u) ?? 1))) * (n / (n + 2)));
  }
  if (!sim.size) return out;
  let max = 0;
  for (const b of c) {
    if (b.mine) continue;
    let sc = 0;
    for (const e of b.byUser) {
      const s = sim.get(e.u);
      if (!s) continue;
      const v = signal(e.s, e.r);
      if (v > 0.2) sc += s * v;
    }
    if (sc > 0) { out.set(b.key, sc); max = Math.max(max, sc); }
  }
  for (const [k, v] of out) out.set(k, v / max);
  return out;
}

export function buildFeed(
  catalog: CatalogBook[],
  userId: string,
  opts: { day: string; seen?: string[][]; now?: number } = { day: "" },
): Feed {
  const now = opts.now ?? Date.now();
  const taste = tasteOf(catalog, now);
  const level: Feed["level"] = taste.mineCount < 3 ? "cold" : taste.mineCount < 12 ? "warm" : "rich";
  const cf = level === "cold" ? new Map<string, number>() : peerScores(catalog, userId);
  const jit = (id: string) => hash(`${opts.day}|${userId}|${id}`);

  /** Pertinence d'un livre pour ce lecteur (plus c'est haut, mieux c'est). */
  const fit = (b: CatalogBook) => {
    const gs = specific(b.genres);
    const ga = gs.length ? mean(gs.map((g) => taste.genres.get(g) ?? 0)) : 0;
    const au = b.author ? taste.authors.get(authorKey(b.author)) ?? 0 : 0;
    const q = b.ratingCount ? ((b.ratingAvg * b.ratingCount + 3.6 * 2) / (b.ratingCount + 2) - 3.6) / 1.4 : 0;
    const pop = Math.min(1, Math.log2(1 + b.readers) / 4);
    const age = (now - Date.parse(b.lastActivity)) / DAY;
    const fresh = age < 60 ? 1 - age / 60 : 0;
    const len = taste.medianPages && b.pages ? 1 - Math.min(1, Math.abs(Math.log(b.pages / taste.medianPages)) / Math.log(2.5)) : 0.3;
    const w = level === "cold" ? { ga: 0, au: 0, cf: 0, q: 1, pop: 1, fresh: 0.5, len: 0 } : { ga: 1.4, au: 1.2, cf: 1.6, q: 0.5, pop: 0.35, fresh: 0.3, len: 0.25 };
    return w.ga * ga + w.au * au + w.cf * (cf.get(b.key) ?? 0) + w.q * q + w.pop * pop + w.fresh * fresh + w.len * len + 0.3 * jit(`b${b.key}`);
  };
  const fitCache = new Map<string, number>();
  const fitOf = (b: CatalogBook) => fitCache.get(b.key) ?? (fitCache.set(b.key, fit(b)), fitCache.get(b.key)!);
  const best = (list: CatalogBook[], n = 15) => [...list].sort((a, b) => fitOf(b) - fitOf(a)).slice(0, n);
  const strength = (list: CatalogBook[]) => mean(list.slice(0, 5).map(fitOf));

  const cands: Shelf[] = [];
  const add = (s: Omit<Shelf, "score"> & { prior: number; list?: CatalogBook[] }) => {
    const { prior, list, ...rest } = s;
    cands.push({ ...rest, score: prior + (list ? strength(list) * 0.6 : 0) });
  };

  const myGenres = [...taste.genres.entries()].sort((a, b) => b[1] - a[1]);
  const lovedGenres = myGenres.filter(([, w]) => w > 0.15).slice(0, 6);
  const topGenres = lovedGenres.slice(0, 3).map(([g]) => g);

  // Genres voisins / étrangers, déduits des bibliothèques de toute la communauté : un genre est « proche »
  // quand ses lecteurs lisent aussi les genres que j'aime (lift > 1), « étranger » sinon.
  const readersOfGenre = new Map<string, Set<string>>();
  const everyone = new Set<string>();
  for (const b of catalog) {
    const gs = specific(b.genres);
    for (const e of b.byUser) {
      if (e.u === userId || signal(e.s, e.r) <= 0) continue;
      everyone.add(e.u);
      for (const g of gs) (readersOfGenre.get(g) ?? readersOfGenre.set(g, new Set()).get(g)!).add(e.u);
    }
  }
  const likeMe = new Set<string>();
  for (const [g] of lovedGenres) for (const u of readersOfGenre.get(g) ?? []) likeMe.add(u);
  const closeness = (g: string) => {
    const r = readersOfGenre.get(g);
    if (!r || !likeMe.size || !everyone.size) return { n: 0, shared: 0, lift: 1 };
    let shared = 0;
    for (const u of r) if (likeMe.has(u)) shared++;
    return { n: r.size, shared, lift: shared / likeMe.size / (r.size / everyone.size) };
  };
  // Genres qui s'étiquettent ensemble dans les mêmes livres que ceux que j'aime (ex. Fantasy + Romance = romantasy)
  const cotag = new Map<string, number>();
  const myGenreCount = new Map<string, number>();
  let lovedBooks = 0;
  for (const b of catalog) {
    const gs = specific(b.genres);
    if (b.mine) for (const g of gs) myGenreCount.set(g, (myGenreCount.get(g) ?? 0) + 1);
    if (!gs.some((g) => topGenres.includes(g))) continue;
    lovedBooks++;
    for (const g of gs) if (!topGenres.includes(g)) cotag.set(g, (cotag.get(g) ?? 0) + 1);
  }
  const adjacent = (g: string) => {
    const c = closeness(g);
    const sub = topGenres.some((t) => norm(g).includes(norm(t)) || norm(t).includes(norm(g))); // « Thriller psychologique » dans « Thriller »
    return sub || (c.shared >= 3 && c.lift >= 1.3) || (lovedBooks > 0 && (cotag.get(g) ?? 0) / lovedBooks >= 0.06);
  };
  const blocked = new Set<string>();
  if (taste.mineCount >= 5) {
    for (const g of new Set([...taste.genres.keys(), ...readersOfGenre.keys()])) {
      const w = taste.genres.get(g) ?? 0;
      if (w > 0.05) continue;
      if (w < -0.15) { blocked.add(g); continue; } // mal noté ou abandonné : on n'en remontre pas
      // Jamais lu alors que la bibliothèque est bien fournie, genre pas universel, et sans lien avec ses genres : étranger
      const c = closeness(g);
      if (taste.mineCount >= 30 && !myGenreCount.get(g) && c.n >= 3 && c.n / everyone.size < 0.45 && !adjacent(g)) blocked.add(g);
    }
  }
  const visible = (b: CatalogBook) => {
    if (!blocked.size) return true;
    if (b.author && (taste.authors.get(authorKey(b.author)) ?? 0) > 0.4) return true; // un auteur aimé passe toujours
    return !specific(b.genres).some((g) => blocked.has(g));
  };
  const pool = catalog.filter((b) => notMine(b) && withCover(b) && visible(b));

  // 1. « Parce que tu as aimé… » : plusieurs points de départ, tournants d'un jour à l'autre
  const seeds = catalog
    .filter((b) => b.mine && (b.myRating >= 4 || (b.myStatus === "completed" && b.myRating === 0)))
    .sort((a, b) => (b.myAt ?? "").localeCompare(a.myAt ?? ""))
    .slice(0, 8)
    .sort((a, b) => jit(`s${a.key}`) - jit(`s${b.key}`))
    .slice(0, 3);
  for (const seed of seeds) {
    const list = becauseYouRead(catalog, seed, 30).filter(visible).slice(0, 15);
    if (list.length < 4) continue;
    const liked = seed.myRating >= 4;
    add({ id: `because-${seed.key}`, family: "because", kind: "books", kicker: `Parce que tu as ${liked ? "aimé" : "terminé"} ${seed.title}`, title: "Tu aimeras peut-être", books: list, prior: 1.5 + (liked ? 0.3 : 0), list });
  }

  // 2. La suite de mes sagas
  const mySagas = buildSagas(catalog, 200, false).filter((s) => s.mineCount > 0 && s.mineCount < s.tomes.length);
  const nextTomes = mySagas.flatMap((s) => s.tomes.filter((t) => notMine(t) && withCover(t)).slice(0, 2));
  if (nextTomes.length >= 3) {
    add({ id: "saga-next", family: "saga-next", kind: "books", kicker: "Tu as commencé ces séries", title: "La suite de tes sagas", books: nextTomes.slice(0, 15), meta: "author", prior: 2.4 });
  }

  // 3. Mes genres, pondérés par mon goût
  for (const [g, w] of lovedGenres) {
    const list = best(pool.filter((b) => b.genres.includes(g)));
    if (list.length < 4) continue;
    add({ id: `genre-${g}`, family: "genre", kind: "books", kicker: "En ce moment dans le rayon", title: g, href: `/communaute/parcourir?par=genre&genre=${encodeURIComponent(g)}`, books: list, meta: "rating", prior: 0.7 + w * 0.8, list });
  }

  // 4. Mes auteurs préférés
  const favAuthors = [...taste.authors.entries()].filter(([, w]) => w > 0.4).sort((a, b) => b[1] - a[1]).slice(0, 3);
  for (const [k, w] of favAuthors) {
    const list = best(pool.filter((b) => authorKey(b.author) === k), 12);
    if (list.length < 2) continue;
    add({ id: `author-${k}`, family: "author", kind: "books", kicker: "Un auteur que tu apprécies", title: `Plus de ${list[0].author}`, books: list, meta: "rating", prior: 1.1 + w * 0.5 });
  }

  // 5. Aimés par des lecteurs qui te ressemblent
  if (cf.size >= 4) {
    const list = pool.filter((b) => cf.has(b.key)).sort((a, b) => (cf.get(b.key) ?? 0) - (cf.get(a.key) ?? 0)).slice(0, 15);
    add({ id: "peers", family: "peers", kind: "books", kicker: "Des lecteurs aux goûts proches des tiens", title: "Ils ont adoré", books: list, meta: "rating", prior: 1.9 });
  }

  // 6. Un pas de côté (≈ 20 % de découverte) : seulement des genres voisins des miens, jamais un genre étranger
  if (topGenres.length) {
    const picks = [...readersOfGenre.keys()]
      .filter((g) => !topGenres.includes(g) && !blocked.has(g) && Math.abs(taste.genres.get(g) ?? 0) <= 0.1)
      .map((g) => ({ g, c: closeness(g) }))
      .filter((x) => adjacent(x.g))
      .sort((x, y) => y.c.lift * Math.log2(1 + y.c.shared) - x.c.lift * Math.log2(1 + x.c.shared))
      .slice(0, 4);
    for (const { g, c } of picks) {
      const list = best(pool.filter((b) => b.genres.includes(g) && (b.ratingAvg >= 3.5 || !b.ratingCount)));
      if (list.length < 4) continue;
      add({ id: `discover-${g}`, family: "discover", kind: "books", kicker: "Pour sortir de ta zone habituelle", title: g, href: `/communaute/parcourir?par=genre&genre=${encodeURIComponent(g)}`, books: list, meta: "rating", prior: 1.0 + Math.min(0.4, (c.lift - 1) / 2) });
    }
  }

  // 7. Rayons fixes de la communauté : toujours là, dans l'ordre d'origine (seuls les genres cachés en sont retirés)
  const anchor = (x: Omit<Shelf, "score">): Shelf => ({ ...x, score: 0 });
  const ranked = [...catalog].filter(withCover).sort((a, b) => b.readers - a.readers || b.ratingAvg - a.ratingAvg).slice(0, 10);
  const aPopular = ranked.length ? anchor({ id: "popular", family: "popular", kind: "rank", kicker: "Les livres les plus présents dans les bibliothèques", title: "Top 10 sur Swena", href: "/communaute/parcourir?par=populaires", books: ranked }) : null;

  const rated = catalog
    .filter((b) => withCover(b) && b.ratingCount >= 2 && (b.mine || visible(b)))
    .sort((a, b) => b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount)
    .slice(0, 15);
  const aRated = rated.length ? anchor({ id: "rated", family: "rated", kind: "books", kicker: "Note moyenne des membres", title: "Les mieux notés", href: "/communaute/parcourir?par=mieux-notes", books: rated, meta: "rating" }) : null;

  const sagaList = buildSagas(catalog, 40, true).filter((x) => x.tomes.some(visible)).slice(0, 12);
  const aSagas = sagaList.length ? anchor({ id: "sagas", family: "sagas", kind: "sagas", kicker: "Des séries suivies par les membres", title: "Sagas à démarrer", href: "/communaute/parcourir?par=sagas", sagas: sagaList }) : null;

  const authorList = topAuthors(catalog, 12);
  const aAuthors = authorList.length ? anchor({ id: "authors", family: "authors", kind: "authors", kicker: "Les plus lus en ce moment", title: "Les auteurs du moment", href: "/communaute/parcourir?par=auteurs", authors: authorList }) : null;

  // 8. Rayons variables, propres à chaque lecteur
  const shortPref = taste.medianPages > 0 && taste.medianPages < 280;
  const longPref = taste.medianPages > 380;
  const shorts = best(pool.filter((b) => b.pages >= 40 && b.pages <= 180));
  if (shorts.length >= 4) add({ id: "short", family: "short", kind: "books", kicker: "Court, à finir en une fois", title: "Pour une soirée", href: "/communaute/parcourir?par=courts", books: shorts, meta: "pages", prior: shortPref ? 1.2 : 0.4 });
  const longs = best(pool.filter((b) => b.pages >= 550));
  if (longs.length >= 4) add({ id: "long", family: "long", kind: "books", kicker: "Des centaines de pages devant toi", title: "Des pavés à dévorer", href: "/communaute/parcourir?par=paves", books: longs, meta: "pages", prior: longPref ? 1.2 : 0.35 });

  const recent = best([...pool].sort((a, b) => b.addedAt.localeCompare(a.addedAt)).slice(0, 80));
  if (recent.length >= 4) add({ id: "recent", family: "recent", kind: "books", kicker: "Les dernières entrées sur Swena", title: "Ajoutés récemment", href: "/communaute/parcourir?par=recents", books: recent, prior: 0.7, list: recent });

  const trending = best(pool.filter((b) => now - Date.parse(b.lastActivity) < 14 * DAY && b.readers >= 2));
  if (trending.length >= 4) add({ id: "trending", family: "trending", kind: "books", kicker: "Ces deux dernières semaines", title: "Ce que les membres lisent en ce moment", books: trending, meta: "readers", prior: 0.9, list: trending });

  // Listes Swena (prix et classements) : celles qui ont au moins 4 livres dans l'app, une par visite en rotation
  for (const l of LISTS) {
    const found = matchList(l, catalog).filter((r) => r.book && withCover(r.book) && (r.book.mine || visible(r.book))).map((r) => r.book!);
    if (found.length >= 4) add({ id: `list-${l.slug}`, family: "list", kind: "books", kicker: "Liste Swena", title: l.title, href: listHref(l), books: found.slice(0, 15), meta: "author", prior: 0.8 });
  }

  // Ordre des rayons variables : score + variation du jour − ce qui a été montré aux dernières visites.
  // Les rayons de genre varient davantage : parmi les genres que tu lis, ils tournent d'une visite à l'autre.
  const seen = opts.seen ?? [];
  const penalty = (id: string) => seen.slice(0, 3).reduce((p, visit, i) => p + (visit.includes(id) ? [0.5, 0.3, 0.15][i] : 0), 0);
  const ordered = cands
    .map((c) => ({ s: c, v: c.score + (c.family === "genre" ? 0.7 : 0.3) * jit(`shelf-${c.id}`) - penalty(c.id) }))
    .sort((x, y) => y.v - x.v)
    .map((x) => x.s);

  // Sélection : pas de doublon de livre entre rayons variables, quelques rayons par famille
  const MAX_FAMILY: Partial<Record<Shelf["family"], number>> = { genre: 3, because: 2, discover: 1, author: 1 };
  const used = new Set<string>();
  const famCount = new Map<string, number>();
  let hero: Shelf | null = null;
  const genreShelves: Shelf[] = [];
  const extras: Shelf[] = [];
  for (const c of ordered) {
    if ((famCount.get(c.family) ?? 0) >= (MAX_FAMILY[c.family] ?? 1)) continue;
    let books = c.books;
    if (books) {
      books = books.filter((b) => !used.has(b.key));
      if (books.length < (c.family === "saga-next" ? 3 : 4)) continue;
    }
    const chosen = { ...c, books };
    if (books) for (const b of books) used.add(b.key);
    famCount.set(c.family, (famCount.get(c.family) ?? 0) + 1);
    if (!hero && c.family === "because") hero = chosen;
    else if (c.family === "genre") genreShelves.push(chosen);
    else if (extras.length < 4) extras.push(chosen);
  }

  // Mise en page : la suite de tes sagas / les lecteurs proches en tête, puis les rayons fixes,
  // avec les genres que tu lis et les autres rayons variables intercalés.
  const top = extras.filter((e) => e.family === "saga-next" || e.family === "peers");
  const rest = extras.filter((e) => !top.includes(e));
  const picked: Shelf[] = [
    ...top,
    ...(aPopular ? [aPopular] : []),
    ...genreShelves.slice(0, 1),
    ...(aSagas ? [aSagas] : []),
    ...(aRated ? [aRated] : []),
    ...rest.slice(0, 1),
    ...(aAuthors ? [aAuthors] : []),
    ...genreShelves.slice(1, 2),
    ...rest.slice(1, 2),
    ...genreShelves.slice(2, 3),
    ...rest.slice(2),
  ];
  return { hero, shelves: picked, level, topGenres, hidden: [...blocked].sort() };
}
