// Génère supabase-quiz-seed-11.sql : lot 11, livres connus avec certitude (faits vérifiés sur le web).
// node scripts/quiz-seed-11.js
const fs = require("fs");
const key = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

// [titres, [palier, question, options (bonne réponse en premier avant mélange), 0, explication]]
const BOOKS = [
  [["The Old Man and the Sea"], [
    [50, "Depuis combien de jours Santiago n'a-t-il rien pêché au début du récit ?", ["84 jours", "40 jours", "12 jours", "100 jours"], 0,
      "Le vieux pêcheur cubain revient bredouille depuis 84 jours quand il part plus au large."],
    [100, "Que reste-t-il du marlin quand Santiago rentre au port ?", ["Son squelette", "Sa tête seule", "Le poisson entier", "Rien du tout"], 0,
      "Les requins ont dévoré le marlin attaché à la barque : Santiago ne ramène que le squelette."],
  ]],
  [["Monsieur Ibrahim et les fleurs du Coran"], [
    [50, "Quel est le métier de Monsieur Ibrahim ?", ["Épicier", "Libraire", "Boulanger", "Professeur"], 0,
      "Monsieur Ibrahim tient l'épicerie de la rue Bleue, où vit Moïse, dit Momo."],
    [100, "Quel lien finit par unir Momo et Monsieur Ibrahim ?", ["Ibrahim l'adopte", "Ils deviennent associés", "Ils sont cousins", "Momo l'emploie"], 0,
      "Monsieur Ibrahim adopte légalement Momo, qui n'a plus de parents."],
  ]],
  [["L'Arabe du futur: Une jeunesse au Moyen-Orient (1978-1984)"], [
    [50, "Dans quel premier pays vit la famille Sattouf ?", ["La Libye", "La Syrie", "Le Liban", "L'Algérie"], 0,
      "Le récit commence en Libye, sous Kadhafi, avant le départ pour la Syrie."],
    [100, "D'où vient la mère de Riad ?", ["De Bretagne", "De Syrie", "D'Alsace", "De Provence"], 0,
      "Riad Sattouf est né d'un père syrien et d'une mère bretonne."],
  ]],
  [["After We Fell"], [
    [50, "Quelle est la place d'After We Fell dans la série ?", ["Le tome 3", "Le tome 1", "Le tome 2", "Le tome 5"], 0,
      "After We Fell vient après After et After We Collided."],
    [100, "Quel tome suit After We Fell ?", ["After Ever Happy", "Before", "After", "After We Collided"], 0,
      "Après After We Fell vient After Ever Happy, puis le préquel Before."],
  ]],
  [["The Martian"], [
    [50, "Pourquoi Mark Watney se retrouve-t-il seul sur Mars ?", ["Son équipage le croit mort", "Il a refusé de partir", "Sa fusée a explosé", "Il s'est perdu en mission"], 0,
      "Pendant une tempête de poussière, l'équipage d'Ares 3 le croit mort et repart sans lui."],
    [100, "Que cultive Watney pour survivre ?", ["Des pommes de terre", "Du blé", "Des tomates", "Du riz"], 0,
      "Botaniste, il fait pousser des pommes de terre dans l'habitat, avec un engrais improvisé."],
  ]],
  [["Le Dernier Jour d'un condamné"], [
    [50, "Sous quelle forme le roman est-il écrit ?", ["Le journal du condamné", "Des lettres à sa fille", "Le récit de son avocat", "Un dialogue de théâtre"], 0,
      "Le condamné écrit ses pensées pendant les dernières heures qui précèdent son exécution."],
    [100, "Contre quoi Victor Hugo plaide-t-il avec ce livre ?", ["La peine de mort", "Le travail des enfants", "La censure", "L'esclavage"], 0,
      "Hugo présente lui-même le livre comme un plaidoyer pour l'abolition de la peine de mort."],
  ]],
  [["Des souris et des hommes"], [
    [50, "De quoi rêvent George et Lennie ?", ["D'avoir leur ferme à eux", "De partir en ville", "D'ouvrir un saloon", "De devenir chercheurs d'or"], 0,
      "Ils rêvent d'acheter une petite maison où Lennie s'occuperait des lapins."],
    [100, "Que fait Lennie quand Curley le frappe ?", ["Il lui broie la main", "Il s'enfuit", "Il appelle George", "Il ne réagit pas"], 0,
      "Lennie se laisse frapper, puis, sur ordre de George, saisit la main de Curley et la broie."],
  ]],
  [["The Seven Husbands of Evelyn Hugo"], [
    [50, "Quelle journaliste Evelyn Hugo choisit-elle pour raconter sa vie ?", ["Monique Grant", "Celia St. James", "Harry Cameron", "Rebecca Vance"], 0,
      "Evelyn demande au magazine Vivant que ce soit Monique Grant qui l'interviewe."],
    [100, "Qui est le véritable amour d'Evelyn ?", ["Celia St. James", "Don Adler", "Harry Cameron", "Max Girard"], 0,
      "Evelyn révèle que son grand amour n'était aucun de ses maris, mais l'actrice Celia St. James."],
  ]],
  [["Le Dévouement du suspect X"], [
    [50, "Quel est le métier d'Ishigami ?", ["Professeur de mathématiques", "Inspecteur de police", "Médecin légiste", "Avocat"], 0,
      "Ishigami, voisin de Yasuko, enseigne les mathématiques dans un lycée."],
    [100, "Quel enquêteur physicien affronte Ishigami ?", ["Yukawa, dit Galileo", "Kusanagi", "Togashi", "Kudo"], 0,
      "Manabu Yukawa, surnommé « Galileo », est un ancien camarade d'université d'Ishigami."],
  ]],
  [["Les Cerfs-volants de Kaboul"], [
    [50, "Quel est le lien entre Amir et Hassan ?", ["Hassan est le fils du serviteur", "Ce sont des cousins", "Ce sont des voisins", "Hassan est son professeur"], 0,
      "Hassan, fils du serviteur de Baba, est le compagnon d'enfance d'Amir à Kaboul."],
    [100, "Qui agresse Hassan après le tournoi de cerfs-volants ?", ["Assef", "Baba", "Rahim Khan", "Sohrab"], 0,
      "Hassan, parti chercher le cerf-volant d'Amir, est agressé par Assef ; Amir n'intervient pas."],
  ]],
  [["The Fault in Our Stars"], [
    [50, "Quel écrivain Hazel et Augustus partent-ils rencontrer ?", ["Peter Van Houten", "Isaac Green", "John Waters", "Anna Lancaster"], 0,
      "Ils vont rencontrer l'auteur de « Une impériale affliction », le livre préféré d'Hazel."],
    [100, "Dans quelle ville vit cet écrivain ?", ["Amsterdam", "Londres", "Paris", "Berlin"], 0,
      "Peter Van Houten s'est retiré à Amsterdam après la publication de son roman."],
  ]],
  [["Harry Potter et le Prisonnier d'Azkaban"], [
    [50, "Qui s'est échappé de la prison d'Azkaban au début du livre ?", ["Sirius Black", "Peter Pettigrow", "Remus Lupin", "Bellatrix Lestrange"], 0,
      "Sirius Black est le premier à s'être jamais évadé d'Azkaban."],
    [100, "Quel professeur de défense contre les forces du Mal est un loup-garou ?", ["Remus Lupin", "Gilderoy Lockhart", "Alastor Maugrey", "Quirinus Quirrell"], 0,
      "Remus Lupin enseigne cette année-là, et se révèle être un loup-garou."],
  ]],
  [["Harry Potter et la Coupe de feu"], [
    [50, "Quel tournoi se tient à Poudlard cette année-là ?", ["Le Tournoi des Trois Sorciers", "La Coupe de Quidditch", "Le Tournoi des Duels", "La Coupe des Maisons"], 0,
      "Poudlard accueille Beauxbâtons et Durmstrang pour le Tournoi des Trois Sorciers."],
    [100, "Quel autre champion représente Poudlard avec Harry ?", ["Cedric Diggory", "Viktor Krum", "Fleur Delacour", "Ron Weasley"], 0,
      "Cedric Diggory, de Poufsouffle, est le champion officiel de Poudlard."],
  ]],
  [["Le Messie de Dune"], [
    [50, "Quel titre porte Paul Atréides au début du livre ?", ["Empereur", "Duc", "Mentat", "Naib"], 0,
      "Paul est devenu empereur de l'univers connu à la fin de Dune."],
    [100, "Comment s'appelle la compagne fremen de Paul ?", ["Chani", "Irulan", "Alia", "Jessica"], 0,
      "Chani est la compagne fremen de Paul ; Irulan est son épouse officielle."],
  ]],
  [["Dune #01 Éd. Collector"], [
    [50, "Sur quelle planète la famille Atréides s'installe-t-elle ?", ["Arrakis", "Caladan", "Giedi Prime", "Kaitain"], 0,
      "Les Atréides quittent Caladan pour gouverner Arrakis, la planète des sables."],
    [100, "Quelle substance précieuse ne se trouve que sur Arrakis ?", ["L'épice", "Le mélange d'or", "L'eau lourde", "Le cristal"], 0,
      "L'épice, ou mélange, n'existe que sur Arrakis et rend possible le voyage spatial."],
  ]],
];

// La base accepte une seule question par palier et par livre : on garde la première de chaque palier
for (const b of BOOKS) { const seen = new Set(); b[1] = b[1].filter((q) => !seen.has(q[0]) && seen.add(q[0])); }
require("./quiz-overrides.js")(BOOKS);
const esc = (s) => s.replace(/'/g, "''");
let out = "-- Questions de lecture, lot 11 : livres connus avec certitude (généré par scripts/quiz-seed-11.js)\n";
out += "insert into public.book_quiz (book_key, book_title, tier, question, options, answer, explanation) values\n";
const rows = [];
const entries = [];
for (const [titles, qs] of BOOKS) {
  for (const t of titles) {
    for (const [tier, q, opts, ans, expl] of qs) {
      rows.push(`('${esc(key(t))}', '${esc(t)}', ${tier}, '${esc(q)}', '${esc(JSON.stringify(opts))}'::jsonb, ${ans}, '${esc(expl)}')`);
      entries.push({ book_key: key(t), book_title: t, tier, question: q, options: opts, answer: ans, explanation: expl });
    }
  }
}
out += rows.join(",\n") + "\non conflict (book_key, tier) do update set book_title = excluded.book_title, question = excluded.question, options = excluded.options, answer = excluded.answer, explanation = excluded.explanation;\n";
fs.writeFileSync("supabase-quiz-seed-11.sql", out);
fs.mkdirSync("src/data/quiz", { recursive: true });
fs.writeFileSync("src/data/quiz/11.json", JSON.stringify(entries, null, 1));
console.log(rows.length + " lignes, " + BOOKS.length + " livres");
