// Génère supabase-quiz-seed-13.sql : lot 13, livres connus avec certitude (faits vérifiés sur le web).
// node scripts/quiz-seed-13.js
const fs = require("fs");
const key = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

// [titres, [palier, question, options (bonne réponse en premier avant mélange), 0, explication]]
const BOOKS = [
  [["Catching Fire"], [
    [50, "D'où sont tirés les tributs de la 75e édition des Hunger Games ?", ["Parmi les anciens vainqueurs", "Parmi les volontaires de chaque district", "Parmi les enfants des anciens tributs", "Parmi les habitants du Capitole"], 0,
      "Pour ce troisième Quarter Quell, les tributs sont choisis parmi les vainqueurs encore en vie : Katniss, seule victorieuse du district 12, doit retourner dans l'arène."],
    [100, "Quel nouveau Haut Juge des Jeux fait en réalité partie du complot pour sauver Katniss ?", ["Plutarch Heavensbee", "Seneca Crane", "Caesar Flickerman", "Beetee"], 0,
      "Plutarch Heavensbee, devenu Haut Juge, a conçu l'arène : avec Haymitch, il veut sortir Katniss des Jeux pour faire d'elle le visage de la rébellion."],
  ]],
  [["Le diable dans la ville blanche"], [
    [50, "Quel événement relie les deux récits du livre ?", ["L'Exposition universelle de Chicago, en 1893", "Le grand incendie de Chicago, en 1871", "L'Exposition universelle de Paris, en 1889", "L'ouverture du canal de Panama, en 1914"], 0,
      "Erik Larson suit deux hommes autour de l'Exposition universelle de Chicago de 1893 : l'architecte Daniel Burnham, qui la bâtit, et le docteur H. H. Holmes, qui y attire ses victimes."],
    [100, "Quel détective mène l'enquête qui finit par confondre Holmes ?", ["Frank Geyer", "Allan Pinkerton", "Eliot Ness", "Wyatt Earp"], 0,
      "Le détective Frank Geyer remonte la piste de Holmes et de ses victimes dans l'enquête qui clôt le livre."],
  ]],
  [["La Valse des arbres et du ciel"], [
    [50, "À travers le regard de qui l'histoire de Van Gogh est-elle racontée ?", ["Marguerite Gachet, fille du docteur Gachet", "Théo van Gogh, le frère du peintre", "Paul Gauguin, son ami et rival", "Adeline Ravoux, fille de l'aubergiste"], 0,
      "Le roman de Jean-Michel Guenassia raconte les derniers jours de Van Gogh à Auvers-sur-Oise, en 1890, vus par Marguerite Gachet."],
    [100, "Quelle thèse historique le roman remet-il en question ?", ["Que Van Gogh se soit suicidé", "Que Van Gogh ait peint à Auvers", "Que Théo ait aidé son frère", "Que Van Gogh ait vendu peu de toiles"], 0,
      "Le roman s'appuie sur des théories récentes d'historiens américains qui contestent la thèse du suicide du peintre."],
  ]],
  [["Heated Rivalry"], [
    [50, "Dans quelle équipe joue Shane Hollander au début du roman ?", ["Les Voyageurs de Montréal", "Les Bears de Boston", "Les Maple Leafs de Toronto", "Les Canucks de Vancouver"], 0,
      "Shane Hollander joue pour les Montreal Voyageurs, tandis qu'Ilya Rozanov porte les couleurs des Boston Bears."],
    [100, "Comment Shane et Ilya vivent-ils leur relation pendant des années ?", ["En secret, à l'abri de la presse et de la ligue", "Au grand jour, dès leur première rencontre", "En couple officiel, annoncé à leurs familles", "Sans jamais se revoir après leur première nuit"], 0,
      "Leur relation reste cachée à leurs proches, à la presse et à la ligue : le roman suit ce secret sur de longues années."],
  ]],
  [["Gods Behaving Badly"], [
    [50, "Dans quelle ville vivent les dieux grecs du roman ?", ["Londres", "Athènes", "New York", "Rome"], 0,
      "Marie Phillips installe les dieux de l'Olympe dans une maison délabrée de Londres, où ils occupent des petits métiers."],
    [100, "Qu'arrive-t-il peu à peu aux pouvoirs des dieux ?", ["Ils s'affaiblissent avec le temps", "Ils redeviennent plus puissants", "Ils passent d'un dieu à l'autre", "Ils disparaissent en une seule nuit"], 0,
      "Les dieux sont toujours immortels, mais leurs pouvoirs déclinent : c'est ce qui rend leurs ennuis avec les humains si dangereux."],
  ]],
  [["The Will of the Many"], [
    [50, "Comment s'appelle la puissance qui domine le monde du roman ?", ["La République catène, dite la Hiérarchie", "L'Empire d'Ilium, dit la Grande Couronne", "La Ligue des cités libres du Nord", "Le Royaume uni des douze îles"], 0,
      "James Islington imagine la République catène, surnommée la Hiérarchie, qui règne sur le monde connu."],
    [100, "Où Vis est-il envoyé pour étudier ?", ["À une académie d'élite, sur une île", "Dans une abbaye isolée des montagnes", "À la cour de l'empereur, à la capitale", "Dans une école militaire du désert"], 0,
      "Vis, adopté par la famille Telimus, entre à l'Académie catène, un établissement d'élite installé sur une île."],
  ]],
  [["Le livre des Baltimore"], [
    [50, "Qui est le narrateur du roman ?", ["Marcus Goldman", "Harry Quebert", "Hillel Goldman", "Saul Goldman"], 0,
      "Joël Dicker reprend Marcus Goldman, déjà narrateur de La Vérité sur l'affaire Harry Quebert, pour raconter l'histoire de sa famille."],
    [100, "Comment appelle-t-on, dans le roman, l'événement qui sépare les deux familles Goldman ?", ["Le Drame", "La Chute", "Le Départ", "L'Incident"], 0,
      "Jusqu'au jour du Drame, il y avait deux familles Goldman : les Goldman-de-Baltimore et les Goldman-de-Montclair."],
  ]],
  [["Le Pumpkin Spice Café"], [
    [50, "Que Jeanie reçoit-elle de sa tante au début du roman ?", ["Un café de la ville de Dream Harbor", "Une ferme de citrouilles et de pommes", "Une librairie au centre de la ville", "Une auberge au bord d'un grand lac"], 0,
      "Sa tante lui confie le Pumpkin Spice Café, à Dream Harbor : Jeanie quitte son travail de bureau pour un nouveau départ."],
    [100, "Quel est le métier de Logan, le grincheux du roman ?", ["Fermier", "Pompier", "Boulanger", "Shérif"], 0,
      "Logan est un fermier du coin qui fuit les commérages de Dream Harbor : le roman joue sur l'opposition entre son caractère et l'optimisme de Jeanie."],
  ]],
];

// La base accepte une seule question par palier et par livre : on garde la première de chaque palier
for (const b of BOOKS) { const seen = new Set(); b[1] = b[1].filter((q) => !seen.has(q[0]) && seen.add(q[0])); }
require("./quiz-overrides.js")(BOOKS);
const esc = (s) => s.replace(/'/g, "''");
let out = "-- Questions de lecture, lot 13 : livres connus avec certitude (généré par scripts/quiz-seed-13.js)\n";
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
fs.writeFileSync("supabase-quiz-seed-13.sql", out);
fs.mkdirSync("src/data/quiz", { recursive: true });
fs.writeFileSync("src/data/quiz/13.json", JSON.stringify(entries, null, 1));
console.log(rows.length + " lignes, " + BOOKS.length + " livres");
