// Normalisation des genres d'un livre : une liste propre de genres connus, avec toujours
// une étiquette « Fiction » ou « Non-Fiction » quand on peut la déterminer.
// Utilisé par le script de nettoyage (scripts/books-enrich.mjs) et à l'ajout d'un livre.

export const CANONICAL_GENRES = [
  "Roman", "Fiction", "Non-Fiction", "Classique", "Nouvelle",
  "Thriller", "Thriller psychologique", "Policier", "Crime", "Mystère",
  "Fantasy", "Science-Fiction", "Dystopie", "Horreur", "Littérature contemporaine",
  "Histoire", "Guerre", "Biographie", "Témoignage", "Jeunesse", "Young Adult", "LGBTQ+",
  "BD / Roman graphique", "Manga", "Comics",
  "Développement personnel", "Philosophie", "Poésie", "Psychologie",
  "Économie", "Science", "Sciences humaines", "Sciences politiques",
  "Essai", "Aventure", "Romance", "Dark Romance", "Humour", "Sport", "Cinéma",
  "Musique", "Drame", "Suspense", "Théâtre", "Voyage", "Art", "Religion", "Bien-être",
] as const;

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9/& ]+/g, " ").replace(/\s+/g, " ").trim();

const CANON_BY_KEY = new Map<string, string>(CANONICAL_GENRES.map((g) => [norm(g), g]));

// Variantes (clés normalisées) → genre(s) canonique(s). Une liste vide = on ignore le terme.
const ALIASES: Record<string, string[]> = {
  "romans": ["Roman"], "novel": ["Roman"], "novels": ["Roman"],
  "roman policier": ["Policier"], "polar": ["Policier"], "detective": ["Policier"], "police procedural": ["Policier"], "fiction detective": ["Fiction", "Policier"], "police": ["Policier"], "murder": ["Policier"],
  "historical": ["Histoire"], "fiction historique": ["Roman", "Histoire"], "fiction historical": ["Roman", "Histoire"], "military": ["Guerre"], "cold war": ["Histoire", "Guerre"],
  "politique": ["Sciences politiques"], "geopolitics": ["Sciences politiques"], "geography": ["Sciences humaines"],
  "space": ["Science-Fiction"], "aliens": ["Science-Fiction"], "time travel": ["Science-Fiction"], "litrpg": ["Fantasy"], "dragons": ["Fantasy"], "epic": ["Fantasy"],
  "action & adventure": ["Aventure"], "action and adventure": ["Aventure"], "biographies & memoirs": ["Biographie", "Témoignage"],
  "personal growth": ["Développement personnel"], "spiritual": ["Religion"], "novella": ["Nouvelle"], "satire": ["Humour"], "gothic": ["Horreur"],
  "children s literature": ["Jeunesse"], "children s audiobooks": ["Jeunesse"], "enemies to lovers": ["Romance"], "mystery": ["Mystère"],
  "roman historique": ["Roman", "Histoire"], "historical fiction": ["Roman", "Histoire"],
  "nouvelles": ["Nouvelle"], "short stories": ["Nouvelle"],
  "drama": ["Drame"], "classical literature": ["Classique"], "classics": ["Classique"],
  "science fiction": ["Science-Fiction"], "sci fi": ["Science-Fiction"], "scifi": ["Science-Fiction"],
  "horror": ["Horreur"], "romance": ["Romance"], "love stories": ["Romance"],
  "biography": ["Biographie"], "biography & autobiography": ["Biographie"], "autobiography": ["Biographie"],
  "history": ["Histoire"], "philosophy": ["Philosophie"], "poetry": ["Poésie"], "psychology": ["Psychologie"],
  "self help": ["Développement personnel"], "self-help": ["Développement personnel"],
  "business & economics": ["Économie"], "economics": ["Économie"], "science": ["Science"],
  "political science": ["Sciences politiques"], "social science": ["Sciences humaines"],
  "sports & recreation": ["Sport"], "sports": ["Sport"], "sport": ["Sport"],
  "true crime": ["Crime", "Non-Fiction"], "travel": ["Voyage"], "music": ["Musique"],
  "juvenile fiction": ["Jeunesse", "Fiction"], "young adult fiction": ["Young Adult", "Fiction"],
  "juvenile nonfiction": ["Jeunesse", "Non-Fiction"], "young adult nonfiction": ["Young Adult", "Non-Fiction"],
  "children s stories": ["Jeunesse"], "album jeunesse": ["Jeunesse"],
  "comics & graphic novels": ["BD / Roman graphique"], "comic books strips etc": ["BD / Roman graphique"],
  "graphic novels": ["BD / Roman graphique"], "bd": ["BD / Roman graphique"],
  "literary criticism": ["Essai"], "essays": ["Essai"], "nonfiction": ["Non-Fiction"], "non fiction": ["Non-Fiction"],
  "world war 1939 1945": ["Guerre", "Histoire"], "guerre mondiale 1939 1945": ["Guerre", "Histoire"],
  "theatre": ["Théâtre"], "theater": ["Théâtre"], "plays": ["Théâtre"],
  "literary collections": [], "study aids": [], "education": [], "design": [], "families": [],
  "french literature": [], "english literature": [], "american literature": [], "french fiction": ["Fiction"],
  "french language materials": [], "contests": [], "correspondence": [], "religion": ["Religion"],
  "bien etre": ["Bien-être"], "wellness": ["Bien-être"], "art": ["Art"], "humor": ["Humour"],
  "adventure": ["Aventure"], "thrillers": ["Thriller"], "suspense": ["Suspense"],
  "cinema": ["Cinéma"], "motion picture": ["Cinéma"],
  // Vocabulaire Hardcover (genres votés par les lecteurs, en anglais)
  "young adult": ["Young Adult"], "teen & young adult": ["Young Adult"], "teen young adult": ["Young Adult"], "ya": ["Young Adult"], "teen": ["Young Adult"], "teens": ["Young Adult"],
  "middle grade": ["Jeunesse"], "childrens": ["Jeunesse"], "children s": ["Jeunesse"], "children s books": ["Jeunesse"], "juvenile": ["Jeunesse"],
  "war": ["Guerre"], "world war ii": ["Guerre", "Histoire"], "world war i": ["Guerre", "Histoire"], "military fiction": ["Guerre", "Fiction"], "military history": ["Guerre", "Histoire"],
  "literary fiction": ["Roman", "Fiction", "Littérature contemporaine"], "literary": ["Roman", "Littérature contemporaine"], "contemporary": ["Roman", "Fiction", "Littérature contemporaine"], "contemporary fiction": ["Roman", "Fiction", "Littérature contemporaine"], "litterature contemporaine": ["Roman", "Littérature contemporaine"], "roman contemporain": ["Roman", "Littérature contemporaine"], "general fiction": ["Roman", "Fiction"], "literature": ["Roman"],
  "classic": ["Classique"], "classic literature": ["Classique"],
  "mystery & thriller": ["Mystère", "Thriller"], "mystery thriller": ["Mystère", "Thriller"], "mystery & detective": ["Mystère", "Policier"], "crime fiction": ["Crime", "Policier"], "crime": ["Crime"], "detective fiction": ["Policier"], "psychological thriller": ["Thriller", "Thriller psychologique"], "psychological": ["Thriller psychologique"], "psychological fiction": ["Fiction", "Thriller psychologique"], "psychological suspense": ["Thriller psychologique", "Suspense"], "thriller psychologique": ["Thriller", "Thriller psychologique"],
  "dark romances": ["Dark Romance"], "dark mafia romance": ["Dark Romance", "Crime"], "dark contemporary romance": ["Dark Romance"], "dark paranormal romance": ["Dark Romance", "Fantasy"], "romantasy": ["Romance", "Fantasy"], "contemporary romance": ["Romance"], "historical romance": ["Romance", "Histoire"], "romantic comedy": ["Romance", "Humour"], "erotica": ["Romance"], "new adult": ["Romance"],
  "paranormal": ["Fantasy"], "paranormal romance": ["Romance", "Fantasy"], "urban fantasy": ["Fantasy"], "high fantasy": ["Fantasy"], "epic fantasy": ["Fantasy"], "dark fantasy": ["Fantasy"], "magic": ["Fantasy"], "fairy tales": ["Fantasy"], "mythology": ["Fantasy"],
  "dystopian": ["Science-Fiction", "Dystopie"], "dystopia": ["Science-Fiction", "Dystopie"], "dystopian fiction": ["Science-Fiction", "Dystopie"], "dystopie": ["Science-Fiction", "Dystopie"], "space opera": ["Science-Fiction"], "post apocalyptic": ["Science-Fiction"], "cyberpunk": ["Science-Fiction"],
  "memoir": ["Biographie", "Témoignage"], "memoirs": ["Biographie", "Témoignage"], "biography & memoir": ["Biographie", "Témoignage"], "autobiography & memoir": ["Biographie", "Témoignage"],
  "personal development": ["Développement personnel"], "self improvement": ["Développement personnel"], "productivity": ["Développement personnel"],
  "business": ["Économie"], "finance": ["Économie"], "economics & business": ["Économie"], "politics": ["Sciences politiques"], "sociology": ["Sciences humaines"], "anthropology": ["Sciences humaines"],
  "humour": ["Humour"], "comedy": ["Humour"], "graphic novel": ["BD / Roman graphique"], "comic": ["Comics"], "short story": ["Nouvelle"], "play": ["Théâtre"],
  "spirituality": ["Religion"], "health": ["Bien-être"], "nature": [], "lgbtq": ["LGBTQ+"], "lgbt": ["LGBTQ+"], "lgbtqia": ["LGBTQ+"], "lgbtq fiction": ["LGBTQ+", "Fiction"], "queer": ["LGBTQ+"], "gay": ["LGBTQ+"], "lesbian": ["LGBTQ+"], "m m romance": ["LGBTQ+", "Romance"], "sapphic": ["LGBTQ+"], "feminism": ["Essai"], "true story": ["Témoignage"],
};

const KEYWORDS: [RegExp, string][] = [
  [/\bnon ?fiction\b/, "Non-Fiction"],
  [/(^|\s)(fiction|fiktion|ficcion)\b/, "Fiction"],
  [/\bdark (\w+ )?romance\b/, "Dark Romance"], [/\bromance\b/, "Romance"], [/\bthriller/, "Thriller"], [/\bfantasy\b/, "Fantasy"],
  [/\b(mystery|detective)\b/, "Mystère"], [/\bscience fiction\b/, "Science-Fiction"],
  [/\bhorror\b/, "Horreur"], [/\bgraphic novel|comics\b/, "BD / Roman graphique"],
];

const FICTION_SIGNALS =new Set(["Roman", "Thriller psychologique", "Dystopie", "Littérature contemporaine", "Fantasy", "Science-Fiction", "Thriller", "Policier", "Romance", "Dark Romance", "Horreur", "Mystère", "Suspense", "Nouvelle", "Théâtre", "Aventure", "Drame", "Poésie"]);
const NONFICTION_SIGNALS = new Set(["Biographie", "Essai", "Témoignage", "Développement personnel", "Philosophie", "Psychologie", "Économie", "Science", "Sciences humaines", "Sciences politiques", "Bien-être", "Voyage", "Religion", "Art"]);

const FICTION_FORMATS = new Set(["BD / Roman graphique", "Manga", "Comics", "Jeunesse", "Young Adult"]);
const WEB_NOISY = ["Sport", "Cinéma", "Musique", "Art", "Voyage", "Religion", "Bien-être"];

/** Indices dans un résumé français : le genre n'est retenu qu'à partir du nombre d'indices différents demandé. */
const SUMMARY_HINTS: [string, number, RegExp[]][] = [
  ["Policier", 2, [/\benquet(e|es|eur|eurs|rice|er)\b/, /\b(commissaire|inspecteur|inspectrice|capitaine|lieutenant|gendarme|policier|policiere|detective)\b/, /\b(meurtres?|assassinats?|assassinee?s?|cadavres?|homicides?)\b/, /\b(police|brigade|crimes?)\b/, /\b(roman policier|polar)\b/]],
  ["Thriller", 1, [/\bthriller\b/, /\b(tueur|tueuse) en serie\b/, /\bcourse contre la montre\b/]],
  ["Histoire", 1, [/\b(roman|recit|fresque) historique\b/, /\b(1[0-9]|x|xi|xii|xiii|xiv|xv|xvi|xvii|xviii|xix)e siecle\b/, /\bdynastie\b/, /\bmoyen age\b/, /\brevolution francaise\b/, /\b(napoleon|louis xi?v|antiquite)\b/]],
  ["Guerre", 1, [/\b(premiere|seconde|deuxieme|grande) guerre\b/, /\bguerre (mondiale|d algerie|civile|froide|du vietnam)\b/, /\b(nazis?|deportation|tranchees|occupation allemande)\b/]],
  ["Romance", 1, [/\bhistoire d amour\b/, /\bcoup de foudre\b/, /\bromance\b/, /\btomber amoureu(x|se)\b/]],
  ["Fantasy", 2, [/\b(magie|magique|magiques)\b/, /\b(sorciers?|sorcieres?|mages?)\b/, /\bdragons?\b/, /\b(royaume|royaumes)\b/, /\b(elfes?|fae|demons?|creatures?)\b/, /\bprophetie\b/]],
  ["Science-Fiction", 2, [/\bscience fiction\b/, /\b(vaisseau|spatiale?|galaxie|planetes?)\b/, /\bextraterrestres?\b/, /\bfutur (proche|lointain)\b/, /\bintelligence artificielle\b/, /\b(androides?|robots?)\b/]],
  ["Dystopie", 1, [/\bdystopi(e|que)\b/]],
  ["Horreur", 1, [/\b(roman|recit|histoire) d (horreur|epouvante)\b/, /\bepouvante\b/]],
  ["Économie", 1, [/\b(entrepreneurs?|entrepreneuse|entrepreneuriat|entreprendre)\b/, /\bstart ?ups?\b/, /\b(femme|homme) d affaires\b/, /\bchef(fe)? d entreprise\b/]],
  ["Témoignage", 1, [/\btemoignage\b/, /\bautobiographi(e|que)\b/, /\b(raconte|livre|retrace|partage) son (parcours|histoire|enfance|combat|experience)\b/, /\bde (son|mon) parcours\b/, /\bse (livre|confie)\b/, /\balpinis(me|tes?)\b/]],
  ["Biographie", 1, [/\bbiographie\b/, /\bautobiographi(e|que)\b/]],
  ["Développement personnel", 1, [/\bdeveloppement personnel\b/, /\bconfiance en soi\b/, /\bconseils (pratiques|concrets)\b/, /\bchanger (de|sa|votre) vie\b/]],
  ["Philosophie", 1, [/\bphilosoph(e|es|ie|ique|iques)\b/]],
  ["Aventure", 1, [/\b(roman|recit) d aventures?\b/]],
  ["Sport", 1, [/\b(alpinis(me|tes?)|footballeurs?|boxeurs?|marathonien)\b/]],
  ["Drame", 2, [/\bdeuil\b/, /\bdrames?\b/, /\bsecrets? de famille\b/, /\btragedie\b/, /\bdisparition\b/]],
  ["Humour", 1, [/\bhilarante?\b/, /\bplein d humour\b/, /\bcomedie\b/]],
  ["Nouvelle", 1, [/\brecueil de nouvelles\b/]],
  ["Essai", 1, [/\b(cet|un|son|bel) essai\b/]],
  ["Roman", 1, [/\b(ce|un|premier|son|nouveau) roman\b/]],
];

/** Genres suggérés par le titre et le résumé d'un livre, quand aucune base de livres ne les donne. */
export function genresFromSummary(text: string): string[] {
  const t = norm(text.replace(/['’]/g, " "));
  const out = SUMMARY_HINTS.filter(([, min, res]) => res.filter((re) => re.test(t)).length >= min).map(([g]) => g);
  // Un roman peut parler d'un témoignage ou d'une start-up sans en être un
  return out.includes("Roman") ? out.filter((g) => !NONFICTION_SIGNALS.has(g)) : out;
}

export type NormalizedGenre = {
  genre: string;
  fiction: "Fiction" | "Non-Fiction" | null;
  /** Genres contradictoires ou signaux insuffisants : à relire à la main. */
  review: boolean;
};

/** Transforme un texte de genres brut (ou une liste) en liste propre et ordonnée. */
export function normalizeGenres(raw: string | string[] | null | undefined, opts: { web?: boolean } = {}): NormalizedGenre {
  const parts = (Array.isArray(raw) ? raw : (raw ?? "").split(",")).map((t) => t.trim()).filter(Boolean);
  const set = new Set<string>();
  for (const p of parts) {
    const k = norm(p);
    const canon = CANON_BY_KEY.get(k);
    if (canon) { set.add(canon); continue; }
    const alias = ALIASES[k];
    if (alias) { alias.forEach((a) => set.add(a)); continue; }
    // Mots-clés dans un terme plus long (« romance fiction », « historical fiction--France »…)
    for (const [re, g] of KEYWORDS) if (re.test(k)) set.add(g);
    // sinon : terme parasite (lieu, nationalité, sujet isolé), on l'ignore
  }

  // Une dark romance est aussi une romance : filtres, badges et suggestions « Romance » la gardent
  if (set.has("Dark Romance")) set.add("Romance");

  // Sujets issus du web : pas de Sport / Cinéma / Art… tirés d'un mot isolé, ni de Roman générique
  if (opts.web) for (const g of WEB_NOISY) set.delete(g);

  // « Roman » n'a rien à faire sur un livre explicitement non-fiction
  if (set.has("Non-Fiction")) { set.delete("Roman"); set.delete("Fiction"); }
  if (set.has("Fiction") && set.has("Non-Fiction")) set.delete("Non-Fiction");

  let fiction: "Fiction" | "Non-Fiction" | null = set.has("Fiction") ? "Fiction" : set.has("Non-Fiction") ? "Non-Fiction" : null;
  let review = false;

  if (!fiction && set.size) {
    const f = [...set].some((g) => FICTION_SIGNALS.has(g));
    const n = [...set].some((g) => NONFICTION_SIGNALS.has(g));
    // BD, manga, comics, jeunesse : de la fiction, sauf signal d'ouvrage documentaire (Histoire, Guerre…)
    const factual = [...set].some((g) => g === "Histoire" || g === "Guerre");
    const format = [...set].some((g) => FICTION_FORMATS.has(g));
    if ((f && !n) || (format && !n && !factual)) fiction = "Fiction";
    else if (n && !f) fiction = "Non-Fiction";
    else review = true; // signaux contradictoires, ou seulement Histoire / BD / Jeunesse…
    if (fiction) set.add(fiction);
  }
  if (!set.size) review = true;

  // Ordre stable (celui de la liste des genres : Roman, Fiction, puis les thèmes)
  const order = new Map<string, number>(CANONICAL_GENRES.map((g, i) => [g, i]));
  const list = [...set].sort((a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99));
  return { genre: list.join(", "), fiction, review };
}

/** « Roman », « Fiction » et « Non-Fiction » sont des étiquettes de forme, pas des genres : on ne les compte pas dans les graphiques et filtres de genres. */
export const META_GENRES = new Set(["roman", "fiction", "non-fiction", "nonfiction"]);
export const isRealGenre = (g: string): boolean => !META_GENRES.has(g.trim().toLowerCase());
