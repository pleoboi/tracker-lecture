/**
 * Sagas connues : titre anglais (tel qu'exporté par Goodreads) → titre français officiel, saga et tome.
 * Prioritaire sur la recherche web, qui se trompe parfois (titre de la saga entière, titre d'un film).
 */

export type KnownBook = { title: string; series: string | null; number: number | null };

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

function saga(series: string, books: [en: string, fr: string, n: number | null][]): [string, KnownBook][] {
  return books.map(([en, fr, n]) => [norm(en), { title: fr, series, number: n }]);
}

const TABLE = new Map<string, KnownBook>([
  ...saga("Harry Potter", [
    ["Harry Potter and the Sorcerer's Stone", "Harry Potter à l'école des sorciers", 1],
    ["Harry Potter and the Philosopher's Stone", "Harry Potter à l'école des sorciers", 1],
    ["Harry Potter and the Chamber of Secrets", "Harry Potter et la Chambre des secrets", 2],
    ["Harry Potter and the Prisoner of Azkaban", "Harry Potter et le Prisonnier d'Azkaban", 3],
    ["Harry Potter and the Goblet of Fire", "Harry Potter et la Coupe de feu", 4],
    ["Harry Potter and the Order of the Phoenix", "Harry Potter et l'Ordre du Phénix", 5],
    ["Harry Potter and the Half-Blood Prince", "Harry Potter et le Prince de sang-mêlé", 6],
    ["Harry Potter and the Deathly Hallows", "Harry Potter et les Reliques de la Mort", 7],
  ]),
  ...saga("Le Seigneur des anneaux", [
    ["The Fellowship of the Ring", "La Communauté de l'anneau", 1],
    ["The Two Towers", "Les Deux Tours", 2],
    ["The Return of the King", "Le Retour du roi", 3],
  ]),
  ...saga("Le Seigneur des anneaux", [["The Hobbit", "Le Hobbit", null]]).map(([k, v]): [string, KnownBook] => [k, { ...v, series: null }]),
  ...saga("Hunger Games", [
    ["The Hunger Games", "Hunger Games", 1],
    ["Catching Fire", "Hunger Games : L'Embrasement", 2],
    ["Mockingjay", "Hunger Games : La Révolte", 3],
    ["The Ballad of Songbirds and Snakes", "Hunger Games : La Ballade du serpent et de l'oiseau chanteur", 0],
  ]),
  ...saga("L'Épreuve", [
    ["The Maze Runner", "L'Épreuve : Le Labyrinthe", 1],
    ["The Scorch Trials", "L'Épreuve : La Terre brûlée", 2],
    ["The Death Cure", "L'Épreuve : Le Remède mortel", 3],
  ]),
  ...saga("Héros de l'Olympe", [
    ["The Lost Hero", "Le Héros perdu", 1],
    ["The Son of Neptune", "Le Fils de Neptune", 2],
    ["The Mark of Athena", "La Marque d'Athéna", 3],
    ["The House of Hades", "La Maison d'Hadès", 4],
    ["The Blood of Olympus", "Le Sang de l'Olympe", 5],
  ]),
  ...saga("Percy Jackson", [
    ["The Lightning Thief", "Percy Jackson - Le Voleur de foudre", 1],
    ["The Sea of Monsters", "Percy Jackson - La Mer des monstres", 2],
    ["The Titan's Curse", "Percy Jackson - La Malédiction du Titan", 3],
    ["The Battle of the Labyrinth", "Percy Jackson - La Bataille du labyrinthe", 4],
    ["The Last Olympian", "Percy Jackson - Le Dernier Olympien", 5],
  ]),
  ...saga("Chronique du tueur de roi", [
    ["The Name of the Wind", "Le Nom du vent", 1],
    ["The Wise Man's Fear", "La Peur du sage", 2],
  ]),
  ...saga("Sorceleur", [
    ["The Last Wish", "Le Dernier Vœu", 1],
    ["Sword of Destiny", "L'Épée de la providence", 2],
    ["Blood of Elves", "Le Sang des elfes", 3],
    ["Time of Contempt", "Le Temps du mépris", 4],
    ["Baptism of Fire", "Le Baptême du feu", 5],
    ["The Tower of the Swallow", "La Tour de l'hirondelle", 6],
    ["The Lady of the Lake", "La Dame du lac", 7],
  ]),
  ...saga("Dune", [
    ["Dune", "Dune", 1],
    ["Dune Messiah", "Le Messie de Dune", 2],
    ["Children of Dune", "Les Enfants de Dune", 3],
    ["God Emperor of Dune", "L'Empereur-Dieu de Dune", 4],
    ["Heretics of Dune", "Les Hérétiques de Dune", 5],
    ["Chapterhouse: Dune", "La Maison des mères", 6],
  ]),
  ...saga("Fils des brumes", [
    ["Mistborn: The Final Empire", "L'Empire ultime", 1],
    ["The Final Empire", "L'Empire ultime", 1],
    ["The Well of Ascension", "Le Puits de l'ascension", 2],
    ["The Hero of Ages", "Le Héros des siècles", 3],
  ]),
  ...saga("Divergent", [["Divergent", "Divergent", 1], ["Insurgent", "Insurgent", 2], ["Allegiant", "Allegiant", 3]]),
]);

/** Livre connu d'après son titre propre (sans « (Saga, #n) »), ou null. */
export function knownBook(cleanTitle: string): KnownBook | null {
  return TABLE.get(norm(cleanTitle)) ?? TABLE.get(norm(cleanTitle.split(/,s*ors|s*:s/i)[0])) ?? null;
}
