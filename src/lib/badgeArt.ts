import type { BadgeDef } from "./badges";

/**
 * Chaque famille de badges est un marque-page illustré par une vraie œuvre du domaine public
 * (Metropolitan Museum of Art, Open Access). Images dans public/badges, recadrées en bande.
 * Plusieurs familles proches partagent une œuvre ; l'œuvre est créditée dans la fenêtre du badge.
 */
export type Artwork = { key: string; title: string; by: string };

export const ARTWORKS: Record<string, Artwork> = {
  vague:     { key: "vague",     title: "La Grande Vague",                              by: "Hokusai, vers 1831" },
  navire:    { key: "navire",    title: "Navire au clair de lune",                      by: "Aïvazovski" },
  moisson:   { key: "moisson",   title: "Les Moissonneurs",                             by: "Bruegel l'Ancien, 1565" },
  tour:      { key: "tour",      title: "Rivière avec une tour au loin",                by: "Corot, 1865" },
  vermeer:   { key: "vermeer",   title: "Jeune femme à la cruche d'eau",                by: "Vermeer, vers 1662" },
  cypres:    { key: "cypres",    title: "Champ de blé avec cyprès",                     by: "Van Gogh, 1889" },
  chateau:   { key: "chateau",   title: "Château de Milkel au clair de lune",           by: "Carus, vers 1834" },
  clair:     { key: "clair",     title: "Clair de lune, Strandgade 30",                 by: "Hammershøi, vers 1903" },
  volga:     { key: "volga",     title: "Scène nocturne sur la Volga",                  by: "Savrasov, 1871" },
  aube:      { key: "aube",      title: "Lever de soleil",                              by: "Claude Lorrain, vers 1646" },
  amour:     { key: "amour",     title: "La Demande en mariage",                        by: "Bouguereau, 1872" },
  automne:   { key: "automne",   title: "Automne : l'étang dans les bois",              by: "Diaz de la Peña, 1867" },
  lecteur:   { key: "lecteur",   title: "La Lectrice",                                  by: "Eglon van der Neer" },
  veillee:   { key: "veillee",   title: "Une école du soir",                            by: "Gerrit Dou, vers 1656" },
  magdalene: { key: "magdalene", title: "La Madeleine pénitente",                       by: "Georges de La Tour, vers 1640" },
  enfants:   { key: "enfants",   title: "Les Enfants du cottage",                       by: "Gainsborough, 1787" },
  ruines:    { key: "ruines",    title: "Arches en ruines",                             by: "Hubert Robert" },
  bataille:  { key: "bataille",  title: "La Défense de Champigny",                      by: "Detaille, 1879" },
  tempete:   { key: "tempete",   title: "Coucher de soleil après la tempête, Sicile",   by: "Andreas Achenbach, 1853" },
  marcheur:  { key: "marcheur",  title: "Marcheur dans la tempête",                     by: "Julius von Leypold, 1835" },
  philosophe:{ key: "philosophe",title: "Aristote contemplant le buste d'Homère",       by: "Rembrandt, 1653" },
  andes:     { key: "andes",     title: "Le Cœur des Andes",                            by: "Frederic Church, 1859" },
  sommet:    { key: "sommet",    title: "High Point : monts Shandaken",                 by: "Asher Durand, 1853" },
  portrait:  { key: "portrait",  title: "Madame X",                                     by: "John Singer Sargent, vers 1883" },
  fuji:      { key: "fuji",      title: "Vent du sud, ciel clair (Fuji rouge)",         by: "Hokusai, vers 1831" },
  neige:     { key: "neige",     title: "Neige du soir à Kanbara",                      by: "Hiroshige, vers 1834" },
  averse:    { key: "averse",    title: "Averse soudaine à Shōno",                      by: "Hiroshige, vers 1834" },
  bebe:      { key: "bebe",      title: "Le Nouveau-né",                                by: "Matthijs Naiveu, 1675" },
  sabines:   { key: "sabines",   title: "L'Enlèvement des Sabines",                    by: "Poussin, vers 1634" },
  lune:      { key: "lune",      title: "Deux hommes contemplant la lune",              by: "Caspar David Friedrich, vers 1825" },
  chevaux:   { key: "chevaux",   title: "Le Marché aux chevaux",                        by: "Rosa Bonheur, 1855" },
  bohemienne:{ key: "bohemienne",title: "La Diseuse de bonne aventure",                 by: "Georges de La Tour, vers 1630" },
  cartes:    { key: "cartes",    title: "Les Joueurs de cartes",                        by: "Cézanne, vers 1890" },
  musiciens: { key: "musiciens", title: "Les Musiciens",                                by: "Caravage, 1597" },
  ile:       { key: "ile",       title: "L'Île des morts",                              by: "Arnold Böcklin, 1880" },
  rome:      { key: "rome",      title: "Rome antique",                                 by: "Panini, 1757" },
  mezzetin:  { key: "mezzetin",  title: "Mezzetin",                                     by: "Watteau, vers 1719" },
  nympheas:  { key: "nympheas",  title: "Le Pont sur un étang de nymphéas",             by: "Monet, 1899" },
  orage:     { key: "orage",     title: "L'Orage",                                      by: "Pierre-Auguste Cot, 1880" },
  lettre:    { key: "lettre",    title: "La Lettre d'amour",                            by: "Fragonard, vers 1770" },
  coupe:     { key: "coupe",     title: "La Coupe du Titan",                            by: "Thomas Cole, 1833" },
};

/** Famille d'un badge : « builder-3 » devient « builder ». */
const family = (id: string) => id.replace(/-\d+$/, "");

// Choix par famille, pensé pour ce que chaque badge raconte
const BY_FAMILY: Record<string, string> = {
  builder: "tour", explorer: "vague", streak: "moisson", marathon: "cypres", critic: "vermeer", voracious: "lecteur",
  polyglot: "vague", "genre-specialist": "sommet", "sprint-eclair": "tempete",
  "genre-fantasy": "chateau", "genre-scifi": "tempete", "genre-romance": "amour", "genre-thriller": "magdalene",
  "genre-policier": "veillee", "genre-aventure": "andes", "genre-jeunesse": "enfants", "genre-manga": "fuji",
  "genre-classique": "lecteur", "genre-histoire": "ruines", "genre-biographie": "portrait", "genre-devperso": "sommet",
  "genre-philosophie": "philosophe", "genre-psychologie": "veillee", "genre-essai": "philosophe", "genre-guerre": "bataille",
  "time-night": "navire", "time-dawn": "aube", evan: "bebe",
  "event-dec31": "clair", "event-jan1": "neige", "event-feb14": "amour", "event-mar8": "portrait", "event-sep1": "automne", "event-oct31": "magdalene",
  "perf-ritual": "moisson", "perf-unending": "marcheur", "perf-climbing": "sommet", "perf-brick": "tour", "perf-brick2": "ruines",
  "perf-shorts": "averse", "perf-week1000": "cypres", "perf-century": "cypres", "perf-100days": "moisson", "perf-comeback": "tempete",
  "social-liked": "amour", "social-id": "portrait", "social-photo": "volga", "social-archive": "tour", "social-photographer": "volga",
  "social-influencer": "enfants", "social-generous": "amour", "social-commenter": "lecteur", "social-mentor": "philosophe",
  "goal-set-pages": "sommet", "goal-set-books": "sommet", "goal-exceeded": "andes", "goal-3-months": "moisson", "goal-12-months": "aube",
  "challenge-winner": "bataille", "challenge-finisher": "marcheur", "challenge-addict": "marcheur",
  "author-loyal": "lecteur", "author-collect": "tour", "author-contemp": "clair", "author-classic": "ruines",
  "review-long": "philosophe", "review-curator": "vermeer", "note-quote": "lecteur",
  "rating-harsh": "bataille", "rating-lover": "amour", "rating-balanced": "vermeer",
  "secret-page394": "coupe", "secret-round": "fuji", "secret-onemore": "clair", "secret-rainbow": "nympheas",
  "duo-telepathy": "bohemienne", "duo-advice": "lettre", "duo-soulmates": "lune", "duo-disagree": "cartes",
  "champion-photofinish": "chevaux", "champion-heist": "sabines", "champion-second": "musiciens",
  "book-pageturner": "orage", "book-revived": "aube", "book-timetravel": "rome", "book-reread": "enfants",
  "event-apr1": "mezzetin", "event-apr23": "lecteur", "event-jun21": "moisson", "event-fri13": "ile",
  anniversary: "automne", "import-migrator": "averse", "isbn-librarian": "lecteur", referral: "amour",
};

// Repli selon le type de badge, pour toute famille ajoutée plus tard
const BY_TYPE: Record<string, string> = {
  volume: "tour", genre: "vague", genre_specific: "andes", sessions: "cypres", review: "vermeer", pages: "lecteur", streak: "moisson",
  time_of_day: "aube", performance: "marcheur", social: "enfants", goal: "sommet", event: "neige", challenge: "marcheur",
  author: "lecteur", milestone: "automne", referral: "amour", secret: "coupe", duo: "lune", duel: "chevaux",
};

const POOL = Object.keys(ARTWORKS);

/** L'œuvre d'un badge : par famille, sinon par type, sinon choisie de façon stable d'après son identifiant. */
export function artFor(def: Pick<BadgeDef, "id" | "type">): Artwork {
  const key = BY_FAMILY[family(def.id)] ?? BY_TYPE[def.type];
  if (key && ARTWORKS[key]) return ARTWORKS[key];
  let h = 0;
  for (let i = 0; i < def.id.length; i++) h = (h * 31 + def.id.charCodeAt(i)) >>> 0;
  return ARTWORKS[POOL[h % POOL.length]];
}

export const artUrl = (a: Artwork) => `/badges/${a.key}.webp`;

/** Miniature (150 x 375) pour les petits badges : dix fois plus légère que l'original. */
export const artThumbUrl = (a: Artwork) => `/badges/t/${a.key}.webp`;
