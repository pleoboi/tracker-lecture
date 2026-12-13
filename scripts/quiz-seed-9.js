// Génère supabase-quiz-seed-9.sql : lot 9, livres connus avec certitude parmi ceux sans question (faits vérifiés sur le web).
// node scripts/quiz-seed-9.js
const fs = require("fs");
const key = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

// [titres, [palier, question, options (bonne réponse en premier avant mélange), 0, explication]]
const BOOKS = [
  [["Insurgent"], [
    [50, "Vers quelle faction Tris et ses compagnons se réfugient-ils au début du roman ?", ["Les Fraternels", "Les Sincères", "Les Érudits", "Les Altruistes"], 0,
      "Tris, Tobias, Caleb, Peter et Marcus gagnent en train le quartier général des Fraternels pour fuir l'attaque."],
    [50, "Quelle dirigeante des Érudits est à l'origine de l'attaque contre les Altruistes ?", ["Jeanine Matthews", "Evelyn Johnson", "Tori Wu", "Natalie Prior"], 0,
      "Jeanine Matthews dirige les Érudits et manipule les Audacieux pour attaquer les Altruistes."],
    [100, "Qui est la mère de Tobias, dont l'existence est révélée dans ce tome ?", ["Evelyn Johnson", "Natalie Prior", "Jeanine Matthews", "Tori Wu"], 0,
      "Evelyn, que Tobias croyait morte, dirige les Sans-faction."],
    [100, "Quel est le titre du roman qui suit Insurgent dans la trilogie ?", ["Allegiant", "Divergent", "Four", "Ascendant"], 0,
      "La trilogie de Veronica Roth se compose de Divergent, Insurgent puis Allegiant."],
  ]],
  [["Allegiant"], [
    [50, "Qui raconte l'histoire en alternance avec Tris dans ce tome ?", ["Tobias", "Caleb", "Peter", "Christina"], 0,
      "C'est la première fois que la trilogie donne la parole à un second narrateur : Tobias."],
    [50, "Que franchissent les héros pour découvrir le monde extérieur ?", ["L'enceinte qui entoure Chicago", "Le lac Michigan", "Le pont de la ville", "Les rails du train"], 0,
      "Les personnages quittent la ville fermée par une enceinte pour savoir ce qu'il y a au-delà."],
    [100, "Que découvrent-ils sur la ville de Chicago ?", ["C'est une expérience génétique", "C'est une prison d'État", "C'est un refuge climatique", "C'est une base militaire"], 0,
      "La ville et ses factions ont été conçues comme une expérience pour réparer les gènes."],
    [100, "Comment Tobias est-il considéré à l'extérieur de la ville ?", ["Génétiquement endommagé", "Génétiquement pur", "Descendant du fondateur", "Sans aucun don"], 0,
      "Hors de la ville, Tobias est jugé « endommagé » sur le plan génétique, ce qui le bouleverse."],
  ]],
  [["Morning Star"], [
    [50, "De quelle caste Darrow est-il issu à l'origine ?", ["Les Rouges", "Les Ors", "Les Gris", "Les Bleus"], 0,
      "Darrow est un Rouge, mineur sur Mars, avant de devenir un Or grâce à une transformation physique."],
    [50, "Quel surnom Virginia au Augustus porte-t-elle ?", ["Mustang", "Reaper", "Bellona", "Valkyrie"], 0,
      "Virginia au Augustus est appelée « Mustang » par Darrow et ses proches."],
    [100, "Comment se présente la situation de Darrow au début de ce roman ?", ["Il est prisonnier de ses ennemis", "Il commande la flotte rebelle", "Il règne sur Mars", "Il vit caché sur Terre"], 0,
      "Le troisième tome s'ouvre sur Darrow en captivité, séparé de ses alliés."],
    [100, "Quel personnage change de camp et rejoint Darrow ?", ["Cassius au Bellona", "Adrius au Augustus", "Lorn au Arcos", "Atalantia au Grimmus"], 0,
      "Cassius, ancien ami devenu ennemi de Darrow, finit par combattre à ses côtés."],
  ]],
  [["Changer l'eau des fleurs"], [
    [50, "Quel est le métier de Violette Toussaint ?", ["Garde-cimetière", "Fleuriste", "Institutrice", "Libraire"], 0,
      "Violette est garde-cimetière, elle s'occupe aussi de ceux qui viennent se recueillir."],
    [50, "Dans quelle région de France se déroule l'histoire ?", ["La Bourgogne", "La Bretagne", "L'Alsace", "La Provence"], 0,
      "L'action se passe à Brancion-en-Chalon, village imaginaire de Bourgogne."],
    [100, "Quel prix littéraire le roman a-t-il reçu en 2018 ?", ["Le prix Maison de la Presse", "Le prix Goncourt", "Le prix Renaudot", "Le prix Femina"], 0,
      "Changer l'eau des fleurs a reçu le prix Maison de la Presse en 2018."],
    [100, "Quel réalisateur a adapté le roman au cinéma ?", ["Jean-Pierre Jeunet", "Luc Besson", "Michel Gondry", "Claude Lelouch"], 0,
      "Jean-Pierre Jeunet, réalisateur d'Amélie Poulain, a adapté le roman de Valérie Perrin."],
  ]],
  [["Si c'est un homme"], [
    [50, "Dans quel camp Primo Levi est-il interné ?", ["Auschwitz", "Dachau", "Buchenwald", "Mauthausen"], 0,
      "Levi est déporté en février 1944 à Auschwitz, au camp de Monowitz."],
    [50, "Quelle est la profession de Primo Levi ?", ["Chimiste", "Médecin", "Ingénieur", "Professeur"], 0,
      "Chimiste de formation, il est affecté au laboratoire de l'usine de caoutchouc synthétique Buna."],
    [100, "Qui est Lorenzo, dont Levi parle avec reconnaissance ?", ["Un ouvrier civil italien qui l'aide", "Un gardien du camp", "Un médecin du camp", "Un prisonnier de sa baraque"], 0,
      "Lorenzo, ouvrier civil italien, lui apporte du pain et de la soupe pendant des mois."],
    [100, "Quel poète est cité dans le chapitre « Le Chant d'Ulysse » ?", ["Dante", "Homère", "Virgile", "Pétrarque"], 0,
      "Levi tente de réciter à un compagnon le chant d'Ulysse de la Divine Comédie de Dante."],
  ]],
];

// La base accepte une seule question par palier et par livre : on garde la première de chaque palier
for (const b of BOOKS) { const seen = new Set(); b[1] = b[1].filter((q) => !seen.has(q[0]) && seen.add(q[0])); }
require("./quiz-overrides.js")(BOOKS);
const esc = (s) => s.replace(/'/g, "''");
let out = "-- Questions de lecture, lot 9 : livres connus avec certitude (généré par scripts/quiz-seed-9.js)\n";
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
fs.writeFileSync("supabase-quiz-seed-9.sql", out);
fs.mkdirSync("src/data/quiz", { recursive: true });
fs.writeFileSync("src/data/quiz/9.json", JSON.stringify(entries, null, 1));
console.log(rows.length + " lignes, " + BOOKS.length + " livres");
