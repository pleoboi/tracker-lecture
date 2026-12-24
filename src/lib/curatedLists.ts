// Listes Swena : classements et palmarès publics (prix littéraires…), rapprochés des livres déjà présents dans l'app.
// Chaque entrée : [repère affiché (année ou rang), auteur, titre ; titres français ou alternatifs séparés par « | »].
// Rien n'est inventé : une liste ne reprend que des palmarès officiels. Le rapprochement se fait par auteur + titre.
import { norm, GENERIC_GENRES, type CatalogBook } from "./explore";

export type ListEntry = [label: string, author: string, titles: string];
export type CuratedList = {
  slug: string;
  title: string;
  /** Phrase d'accroche sous le titre. */
  blurb: string;
  /** D'où vient la liste. */
  source: string;
  entries: ListEntry[];
};

const GONCOURT: ListEntry[] = [
  ["1950", "Paul Colin", "Les Jeux sauvages"], ["1952", "Béatrix Beck", "Léon Morin, prêtre"], ["1953", "Pierre Gascar", "Les Bêtes"],
  ["1954", "Simone de Beauvoir", "Les Mandarins"], ["1955", "Roger Ikor", "Les Eaux mêlées"], ["1956", "Romain Gary", "Les Racines du ciel"],
  ["1957", "Roger Vailland", "La Loi"], ["1958", "Francis Walder", "Saint-Germain ou la Négociation"], ["1959", "André Schwarz-Bart", "Le Dernier des Justes"],
  ["1960", "Vintila Horia", "Dieu est né en exil"], ["1961", "Jean Cau", "La Pitié de Dieu"], ["1962", "Anna Langfus", "Les Bagages de sable"],
  ["1963", "Armand Lanoux", "Quand la mer se retire"], ["1964", "Georges Conchon", "L'État sauvage"], ["1965", "Jacques Borel", "L'Adoration"],
  ["1966", "Edmonde Charles-Roux", "Oublier Palerme"], ["1967", "André Pieyre de Mandiargues", "La Marge"], ["1968", "Bernard Clavel", "Les Fruits de l'hiver"],
  ["1969", "Félicien Marceau", "Creezy"], ["1970", "Michel Tournier", "Le Roi des Aulnes"], ["1971", "Jacques Laurent", "Les Bêtises"],
  ["1972", "Jean Carrière", "L'Épervier de Maheux"], ["1973", "Jacques Chessex", "L'Ogre"], ["1974", "Pascal Lainé", "La Dentellière"],
  ["1975", "Émile Ajar", "La Vie devant soi"], ["1976", "Patrick Grainville", "Les Flamboyants"], ["1977", "Didier Decoin", "John l'Enfer"],
  ["1978", "Patrick Modiano", "Rue des Boutiques obscures"], ["1979", "Antonine Maillet", "Pélagie-la-Charrette"], ["1980", "Yves Navarre", "Le Jardin d'acclimatation"],
  ["1981", "Lucien Bodard", "Anne Marie"], ["1982", "Dominique Fernandez", "Dans la main de l'ange"], ["1983", "Frédérick Tristan", "Les Égarés"],
  ["1984", "Marguerite Duras", "L'Amant"], ["1985", "Yann Queffélec", "Les Noces barbares"], ["1986", "Michel Host", "Valet de nuit"],
  ["1987", "Tahar Ben Jelloun", "La Nuit sacrée"], ["1988", "Erik Orsenna", "L'Exposition coloniale"], ["1989", "Jean Vautrin", "Un grand pas vers le Bon Dieu"],
  ["1990", "Jean Rouaud", "Les Champs d'honneur"], ["1991", "Pierre Combescot", "Les Filles du Calvaire"], ["1992", "Patrick Chamoiseau", "Texaco"],
  ["1993", "Amin Maalouf", "Le Rocher de Tanios"], ["1994", "Didier van Cauwelaert", "Un aller simple"], ["1995", "Andreï Makine", "Le Testament français"],
  ["1996", "Pascale Roze", "Le Chasseur Zéro"], ["1997", "Patrick Rambaud", "La Bataille"], ["1998", "Paule Constant", "Confidence pour confidence"],
  ["1999", "Jean Echenoz", "Je m'en vais"], ["2000", "Jean-Jacques Schuhl", "Ingrid Caven"], ["2001", "Jean-Christophe Rufin", "Rouge Brésil"],
  ["2002", "Pascal Quignard", "Les Ombres errantes"], ["2003", "Jacques-Pierre Amette", "La Maîtresse de Brecht"], ["2004", "Laurent Gaudé", "Le Soleil des Scorta"],
  ["2005", "François Weyergans", "Trois jours chez ma mère"], ["2006", "Jonathan Littell", "Les Bienveillantes"], ["2007", "Gilles Leroy", "Alabama Song"],
  ["2008", "Atiq Rahimi", "Syngué sabour"], ["2009", "Marie NDiaye", "Trois femmes puissantes"], ["2010", "Michel Houellebecq", "La Carte et le Territoire"],
  ["2011", "Alexis Jenni", "L'Art français de la guerre"], ["2012", "Jérôme Ferrari", "Le Sermon sur la chute de Rome"], ["2013", "Pierre Lemaitre", "Au revoir là-haut"],
  ["2014", "Lydie Salvayre", "Pas pleurer"], ["2015", "Mathias Enard", "Boussole"], ["2016", "Leïla Slimani", "Chanson douce"],
  ["2017", "Éric Vuillard", "L'Ordre du jour"], ["2018", "Nicolas Mathieu", "Leurs enfants après eux"], ["2019", "Jean-Paul Dubois", "Tous les hommes n'habitent pas le monde de la même façon"],
  ["2020", "Hervé Le Tellier", "L'Anomalie"], ["2021", "Mohamed Mbougar Sarr", "La Plus Secrète Mémoire des hommes"], ["2022", "Brigitte Giraud", "Vivre vite"],
  ["2023", "Jean-Baptiste Andrea", "Veiller sur elle"], ["2024", "Kamel Daoud", "Houris"], ["2025", "Laurent Gaudé", "Chien 51"],
];

const BOOKER: ListEntry[] = [
  ["1969", "P. H. Newby", "Something to Answer For"], ["1970", "Bernice Rubens", "The Elected Member"], ["1971", "V. S. Naipaul", "In a Free State|Dans un État libre"],
  ["1972", "John Berger", "G."], ["1973", "J. G. Farrell", "The Siege of Krishnapur"], ["1974", "Nadine Gordimer", "The Conservationist|Le Conservateur"],
  ["1974", "Stanley Middleton", "Holiday"], ["1975", "Ruth Prawer Jhabvala", "Heat and Dust|Chaleur et poussière"], ["1976", "David Storey", "Saville"],
  ["1977", "Paul Scott", "Staying On"], ["1978", "Iris Murdoch", "The Sea, the Sea|La Mer, la mer"], ["1979", "Penelope Fitzgerald", "Offshore|La Libraire"],
  ["1980", "William Golding", "Rites of Passage|Rites de passage"], ["1981", "Salman Rushdie", "Midnight's Children|Les Enfants de minuit"], ["1982", "Thomas Keneally", "Schindler's Ark|La Liste de Schindler"],
  ["1983", "J. M. Coetzee", "Life & Times of Michael K|Vie et temps de Michael K"], ["1984", "Anita Brookner", "Hotel du Lac"], ["1985", "Keri Hulme", "The Bone People"],
  ["1986", "Kingsley Amis", "The Old Devils"], ["1987", "Penelope Lively", "Moon Tiger"], ["1988", "Peter Carey", "Oscar and Lucinda|Oscar et Lucinda"],
  ["1989", "Kazuo Ishiguro", "The Remains of the Day|Les Vestiges du jour"], ["1990", "A. S. Byatt", "Possession"], ["1991", "Ben Okri", "The Famished Road|La Route de la faim"],
  ["1992", "Michael Ondaatje", "The English Patient|Le Patient anglais"], ["1992", "Barry Unsworth", "Sacred Hunger"], ["1993", "Roddy Doyle", "Paddy Clarke Ha Ha Ha"],
  ["1994", "James Kelman", "How Late It Was, How Late"], ["1995", "Pat Barker", "The Ghost Road|La Route des fantômes"], ["1996", "Graham Swift", "Last Orders|Le Dernier Pub avant la mer"],
  ["1997", "Arundhati Roy", "The God of Small Things|Le Dieu des petits riens"], ["1998", "Ian McEwan", "Amsterdam"], ["1999", "J. M. Coetzee", "Disgrace|Disgrâce"],
  ["2000", "Margaret Atwood", "The Blind Assassin|Le Tueur aveugle"], ["2001", "Peter Carey", "True History of the Kelly Gang|Véritable histoire du gang Kelly"], ["2002", "Yann Martel", "Life of Pi|L'Histoire de Pi"],
  ["2003", "DBC Pierre", "Vernon God Little"], ["2004", "Alan Hollinghurst", "The Line of Beauty|La Ligne de beauté"], ["2005", "John Banville", "The Sea|La Mer"],
  ["2006", "Kiran Desai", "The Inheritance of Loss"], ["2007", "Anne Enright", "The Gathering|Les Retrouvailles"], ["2008", "Aravind Adiga", "The White Tiger|Le Tigre blanc"],
  ["2009", "Hilary Mantel", "Wolf Hall"], ["2010", "Howard Jacobson", "The Finkler Question"], ["2011", "Julian Barnes", "The Sense of an Ending|Une fille, qui danse"],
  ["2012", "Hilary Mantel", "Bring Up the Bodies"], ["2013", "Eleanor Catton", "The Luminaries|Les Luminaires"], ["2014", "Richard Flanagan", "The Narrow Road to the Deep North|La Route étroite vers le Nord lointain"],
  ["2015", "Marlon James", "A Brief History of Seven Killings|Brève histoire de sept meurtres"], ["2016", "Paul Beatty", "The Sellout|Moi contre les États-Unis d'Amérique"], ["2017", "George Saunders", "Lincoln in the Bardo|Lincoln au Bardo"],
  ["2018", "Anna Burns", "Milkman"], ["2019", "Margaret Atwood", "The Testaments|Les Testaments"], ["2019", "Bernardine Evaristo", "Girl, Woman, Other|Fille, femme, autre"],
  ["2020", "Douglas Stuart", "Shuggie Bain"], ["2021", "Damon Galgut", "The Promise|La Promesse"], ["2022", "Shehan Karunatilaka", "The Seven Moons of Maali Almeida|Les Sept Lunes de Maali Almeida"],
  ["2023", "Paul Lynch", "Prophet Song|Le Chant du prophète"], ["2024", "Samantha Harvey", "Orbital"], ["2025", "David Szalay", "Flesh"],
];

const PULITZER: ListEntry[] = [
  ["1980", "Norman Mailer", "The Executioner's Song|Les Armées de la nuit"], ["1981", "John Kennedy Toole", "A Confederacy of Dunces|La Conjuration des imbéciles"], ["1982", "John Updike", "Rabbit Is Rich|Rabbit est riche"],
  ["1983", "Alice Walker", "The Color Purple|La Couleur pourpre"], ["1984", "William Kennedy", "Ironweed"], ["1985", "Alison Lurie", "Foreign Affairs"],
  ["1986", "Larry McMurtry", "Lonesome Dove"], ["1987", "Peter Taylor", "A Summons to Memphis"], ["1988", "Toni Morrison", "Beloved|Beloved"],
  ["1989", "Anne Tyler", "Breathing Lessons"], ["1990", "Oscar Hijuelos", "The Mambo Kings Play Songs of Love"], ["1991", "John Updike", "Rabbit at Rest|Rabbit se repose"],
  ["1992", "Jane Smiley", "A Thousand Acres|Mille acres"], ["1993", "Robert Olen Butler", "A Good Scent from a Strange Mountain"], ["1994", "E. Annie Proulx", "The Shipping News|Les Nuits de Shipping News|Nœuds et dénouements"],
  ["1995", "Carol Shields", "The Stone Diaries|Les Marches de la vie"], ["1996", "Richard Ford", "Independence Day"], ["1997", "Steven Millhauser", "Martin Dressler"],
  ["1998", "Philip Roth", "American Pastoral|Pastorale américaine"], ["1999", "Michael Cunningham", "The Hours|Les Heures"], ["2000", "Jhumpa Lahiri", "Interpreter of Maladies|L'Interprète des maladies"],
  ["2001", "Michael Chabon", "The Amazing Adventures of Kavalier & Clay|Les Extraordinaires Aventures de Kavalier & Clay"], ["2002", "Richard Russo", "Empire Falls"], ["2003", "Jeffrey Eugenides", "Middlesex"],
  ["2004", "Edward P. Jones", "The Known World|Le Monde connu"], ["2005", "Marilynne Robinson", "Gilead"], ["2006", "Geraldine Brooks", "March"],
  ["2007", "Cormac McCarthy", "The Road|La Route"], ["2008", "Junot Díaz", "The Brief Wondrous Life of Oscar Wao|La Brève et Merveilleuse Vie d'Oscar Wao"], ["2009", "Elizabeth Strout", "Olive Kitteridge"],
  ["2010", "Paul Harding", "Tinkers"], ["2011", "Jennifer Egan", "A Visit from the Goon Squad|Qu'avons-nous fait de nos rêves ?"], ["2013", "Adam Johnson", "The Orphan Master's Son|Le Fils de l'orphelin"],
  ["2014", "Donna Tartt", "The Goldfinch|Le Chardonneret"], ["2015", "Anthony Doerr", "All the Light We Cannot See|Toute la lumière que nous ne pouvons pas voir"], ["2016", "Viet Thanh Nguyen", "The Sympathizer|Le Sympathisant"],
  ["2017", "Colson Whitehead", "The Underground Railroad"], ["2018", "Andrew Sean Greer", "Less"], ["2019", "Richard Powers", "The Overstory|L'Arbre-monde"],
  ["2020", "Colson Whitehead", "The Nickel Boys|Nickel Boys"], ["2021", "Louise Erdrich", "The Night Watchman|Le Veilleur de nuit"], ["2022", "Joshua Cohen", "The Netanyahus|Les Netanyahou"],
  ["2023", "Hernan Diaz", "Trust|Trust"], ["2023", "Barbara Kingsolver", "Demon Copperhead"], ["2024", "Jayne Anne Phillips", "Night Watch"], ["2025", "Percival Everett", "James"],
];

export const LISTS: CuratedList[] = [
  { slug: "prix-goncourt", title: "Prix Goncourt", blurb: "Tous les lauréats depuis 1950.", source: "Académie Goncourt", entries: GONCOURT },
  { slug: "booker-prize", title: "Booker Prize", blurb: "Les romans couronnés par le Booker Prize, de 1969 à aujourd'hui.", source: "Booker Prize Foundation", entries: BOOKER },
  { slug: "pulitzer-fiction", title: "Pulitzer de la fiction", blurb: "Les lauréats du prix Pulitzer de la fiction depuis 1980.", source: "Prix Pulitzer", entries: PULITZER },
];

const stripArticle = (s: string) => s.replace(/^(l|le|la|les|un|une|des|the|a|an) /, "");
const lastName = (a: string) => norm(a).split(" ").filter(Boolean).pop() ?? "";

export type ListRow = { label: string; author: string; title: string; book: CatalogBook | null };

/** Rapproche chaque entrée d'une liste d'un livre du catalogue (même nom d'auteur et titre identique ou qui commence pareil). */
export function matchList(list: CuratedList, catalog: CatalogBook[]): ListRow[] {
  const byAuthor = new Map<string, CatalogBook[]>();
  for (const b of catalog) for (const w of new Set(norm(b.author).split(" "))) { if (!w) continue; (byAuthor.get(w) ?? byAuthor.set(w, []).get(w)!).push(b); }
  return list.entries.map(([label, author, titles]) => {
    const variants = titles.split("|").map((t) => stripArticle(norm(t))).filter(Boolean);
    const pool = byAuthor.get(lastName(author)) ?? [];
    const book = pool.find((b) => {
      const t = stripArticle(norm(b.title.replace(/\(.*?\)/g, "")));
      return variants.some((v) => t === v || t.startsWith(v + " ") || (v.startsWith(t + " ") && t.length >= 6));
    }) ?? null;
    return { label, author, title: titles.split("|")[0], book };
  });
}

export const listHref = (l: CuratedList) => `/communaute/listes/${l.slug}`;
export const listBySlug = (slug: string) => LISTS.find((l) => l.slug === slug) ?? null;

// ── Listes par genre : calculées sur le catalogue de Swena (mieux notés d'abord, puis les plus lus) ──
export const genreSlug = (g: string) => `genre-${norm(g).replace(/ /g, "-")}`;
const GENRE_MIN = 8;

/** Les genres qui ont assez de livres avec couverture pour faire une liste. */
export function genresWithLists(catalog: CatalogBook[], canonical: readonly string[]): { genre: string; books: CatalogBook[] }[] {
  return canonical
    .filter((g) => !GENERIC_GENRES.has(g))
    .map((genre) => ({ genre, books: rankedInGenre(catalog, genre) }))
    .filter((x) => x.books.length >= GENRE_MIN)
    .sort((a, b) => b.books.length - a.books.length);
}

/** Note lissée : un livre noté 5 par un seul lecteur ne passe pas devant un livre noté 4,6 par trente. */
const score = (b: CatalogBook) => (b.ratingAvg * b.ratingCount + 3.6 * 3) / (b.ratingCount + 3);

export function rankedInGenre(catalog: CatalogBook[], genre: string): CatalogBook[] {
  return catalog
    .filter((b) => b.cover && b.genres.includes(genre))
    .sort((a, b) => score(b) - score(a) || b.readers - a.readers)
    .slice(0, 30);
}

export function genreListFromSlug(slug: string, catalog: CatalogBook[], canonical: readonly string[]): { title: string; blurb: string; rows: ListRow[] } | null {
  const genre = canonical.find((g) => genreSlug(g) === slug);
  if (!genre) return null;
  const books = rankedInGenre(catalog, genre);
  if (!books.length) return null;
  return {
    title: genre,
    blurb: `Les livres de ${genre.toLowerCase()} les mieux notés par les membres de Swena.`,
    rows: books.map((book, i) => ({ label: String(i + 1), author: book.author, title: book.title, book })),
  };
}

// ── Top 500 Swena : classé par note moyenne des membres, recalculé à chaque ouverture (donc toujours à jour) ──
export const TOP_SLUG = "top-500";
/** Nombre minimum de notes pour entrer au classement (comme le seuil de notes du Top 500 de Letterboxd). */
export const TOP_MIN_RATINGS = 3;
export const TOP_SIZE = 500;

export function topRows(catalog: CatalogBook[]): ListRow[] {
  return catalog
    .filter((b) => b.ratingCount >= TOP_MIN_RATINGS)
    .sort((a, b) => b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount || b.readers - a.readers)
    .slice(0, TOP_SIZE)
    .map((book, i) => ({ label: String(i + 1), author: book.author, title: book.title, book }));
}
