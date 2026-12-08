// Génère supabase-quiz-seed-8.sql : lot 8, livres connus avec certitude parmi ceux sans question.
// node scripts/quiz-seed-8.js
const fs = require("fs");
const key = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

// [titres, [palier, question, options (bonne réponse en premier avant mélange), 0, explication]]
const BOOKS = [
  [["Hunger Games"], [
    [50, "Comment s'appelle l'héroïne qui se porte volontaire à la place de sa sœur ?", ["Katniss Everdeen", "Primrose Everdeen", "Johanna Mason", "Clove Wells"], 0,
      "Katniss Everdeen prend la place de sa petite sœur Primrose lors de la Moisson du district 12."],
    [100, "Quel est le nom du pays dans lequel se déroule l'histoire ?", ["Panem", "Capitol", "Pandora", "Alderaan"], 0,
      "Panem est la nation dirigée depuis le Capitole, divisée en districts qui fournissent les tributs des Hunger Games."],
  ]],
  [["Divergent"], [
    [50, "Comment s'appelle l'héroïne du roman de Veronica Roth ?", ["Beatrice Prior", "Katniss Everdeen", "Tris Eaton", "Cassie Prior"], 0,
      "Beatrice Prior, qui se fait ensuite appeler Tris, choisit une autre faction que celle de sa famille."],
    [100, "Quelle faction Beatrice choisit-elle lors de la cérémonie du choix ?", ["Les Audacieux", "Les Érudits", "Les Altruistes", "Les Sincères"], 0,
      "Beatrice quitte les Altruistes et rejoint les Audacieux, la faction du courage."],
  ]],
  [["The Prince"], [
    [50, "Quel est le pays natal de Machiavel ?", ["L'Italie", "La France", "L'Espagne", "L'Allemagne"], 0,
      "Niccolò Machiavelli est un penseur florentin de la Renaissance italienne."],
    [100, "À quel prince Machiavel dédie-t-il Le Prince ?", ["Laurent de Médicis", "César Borgia", "Charles Quint", "François Ier"], 0,
      "Machiavel dédie son traité à Laurent de Médicis, dans l'espoir de retrouver une place dans les affaires de Florence."],
  ]],
  [["The Housemaid"], [
    [50, "Quel est le prénom de l'héroïne engagée comme femme de ménage ?", ["Millie", "Nina", "Cecelia", "Wendy"], 0,
      "Millie, tout juste sortie de prison, accepte un poste de femme de ménage chez les Winchester."],
    [100, "Quel est le nom de famille de la famille qui l'emploie ?", ["Winchester", "Crawford", "Hawkins", "Barrett"], 0,
      "Millie est employée par Nina et Andrew Winchester, dans leur grande maison."],
  ]],
  [["Verity"], [
    [50, "Quel est le métier de Lowen Ashleigh, l'héroïne du roman ?", ["Autrice", "Journaliste", "Avocate", "Médecin"], 0,
      "Lowen est une autrice en difficulté, engagée pour terminer les romans de la série d'une écrivaine à succès."],
    [100, "Comment s'appelle l'autrice dont Lowen doit terminer la série ?", ["Verity Crawford", "Jessica Hartley", "Corinne Hale", "Amelia Rowe"], 0,
      "Lowen est recrutée par Jeremy Crawford pour achever les livres de sa femme, Verity Crawford."],
  ]],
  [["A Good Girl's Guide to Murder"], [
    [50, "Quel est le prénom de l'héroïne qui enquête pour son projet de fin d'année ?", ["Pip", "Andie", "Sal", "Ravi"], 0,
      "Pippa Fitz-Amobi, surnommée Pip, mène une enquête sur un ancien crime dans le cadre de son projet scolaire."],
    [100, "Quelle disparition Pip cherche-t-elle à élucider ?", ["Celle d'Andie Bell", "Celle de Sal Singh", "Celle de Ravi Singh", "Celle de Max Hastings"], 0,
      "Pip enquête sur la disparition d'Andie Bell, lycéenne disparue cinq ans plus tôt."],
  ]],
  [["People We Meet On Vacation"], [
    [50, "Comment s'appellent les deux amis du roman d'Emily Henry ?", ["Poppy et Alex", "Emma et Nick", "Hannah et Luke", "Clara et Sam"], 0,
      "Poppy et Alex sont des amis très différents qui partent en vacances ensemble chaque été."],
    [100, "Quel est le principe qui rythme leurs retrouvailles ?", ["Un voyage ensemble chaque été", "Un dîner chaque hiver", "Une lettre chaque année", "Un week-end chaque mois"], 0,
      "Depuis des années, ils passent une semaine de vacances ensemble chaque été, jusqu'à un voyage qui change tout."],
  ]],
  [["Golden Son"], [
    [50, "Comment s'appelle le héros de la série Red Rising ?", ["Darrow", "Sevro", "Cassius", "Octavia"], 0,
      "Darrow est un Rouge transformé en Or pour infiltrer la caste dirigeante de la société."],
    [100, "Qui est l'auteur de Golden Son ?", ["Pierce Brown", "Brandon Sanderson", "Joe Abercrombie", "James Islington"], 0,
      "Golden Son est le deuxième tome de la série Red Rising de Pierce Brown."],
  ]],
];

require("./quiz-overrides.js")(BOOKS);
const esc = (s) => s.replace(/'/g, "''");
let out = "-- Questions de lecture, lot 8 : livres connus avec certitude (généré par scripts/quiz-seed-8.js)\n";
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
fs.writeFileSync("supabase-quiz-seed-8.sql", out);
fs.mkdirSync("src/data/quiz", { recursive: true });
fs.writeFileSync("src/data/quiz/8.json", JSON.stringify(entries, null, 1));
console.log(rows.length + " lignes, " + BOOKS.length + " livres");
