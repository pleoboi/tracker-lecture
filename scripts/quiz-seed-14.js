// Lot 14 : 3 livres (faits vérifiés sur le web : fiches Gallimard, libraires, Babelio). node scripts/quiz-seed-14.js
// Pousse aussi les lignes en base par upsert REST (clé de .env.local).
const fs = require("fs");
const key = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const BOOKS = [
  [["«Cher Monsieur Germain,...»"], [
    [50, "À qui Albert Camus adresse-t-il la lettre qui a donné son titre à ce recueil ?", ["À son instituteur, Louis Germain", "À son éditeur, Michel Gallimard", "À son ami le philosophe Jean Grenier", "À sa mère, restée à Alger"], 0,
      "La lettre est adressée à Louis Germain, l'instituteur d'Alger qui avait poussé le jeune Camus vers le lycée."],
    [100, "Quel personnage du Premier Homme est inspiré de Louis Germain ?", ["M. Bernard, l'instituteur", "Jacques Cormery, le héros", "Meursault, l'étranger", "Le docteur Rieux, médecin"], 0,
      "Le recueil reprend un extrait du Premier Homme où apparaît l'instituteur M. Bernard, inspiré de Louis Germain."],
  ]],
  [["Christmas Time to kill"], [
    [50, "Dans quelle ville le « Boucher de Noël » sévit-il depuis quinze ans ?", ["New York", "Chicago", "Boston", "Los Angeles"], 0,
      "Le roman d'Okéanos S. met en scène un tueur en série qui frappe à New York à chaque fête de fin d'année, depuis quinze ans."],
  ]],
  [["Lakestone Vol. 1"], [
    [50, "Pourquoi Iris a-t-elle besoin d'argent au début de l'histoire ?", ["Pour payer sa scolarité à l'université", "Pour rembourser les dettes de sa mère malade", "Pour acheter une maison près d'un lac", "Pour financer un long voyage en Europe"], 0,
      "Étudiante, Iris cherche de quoi payer ses frais de scolarité : c'est ce qui l'entraîne dans la rencontre avec le mercenaire Lakestone."],
  ]],
];
for (const b of BOOKS) { const seen = new Set(); b[1] = b[1].filter((q) => !seen.has(q[0]) && seen.add(q[0])); }
require("./quiz-overrides.js")(BOOKS);
const esc = (s) => s.replace(/'/g, "''");
let out = "-- Questions de lecture, lot 14 (généré par scripts/quiz-seed-14.js)\ninsert into public.book_quiz (book_key, book_title, tier, question, options, answer, explanation) values\n";
const rows = [], entries = [];
for (const [titles, qs] of BOOKS) for (const t of titles) for (const [tier, q, opts, ans, expl] of qs) {
  rows.push(`('${esc(key(t))}', '${esc(t)}', ${tier}, '${esc(q)}', '${esc(JSON.stringify(opts))}'::jsonb, ${ans}, '${esc(expl)}')`);
  entries.push({ book_key: key(t), book_title: t, tier, question: q, options: opts, answer: ans, explanation: expl });
}
out += rows.join(",\n") + "\non conflict (book_key, tier) do update set book_title = excluded.book_title, question = excluded.question, options = excluded.options, answer = excluded.answer, explanation = excluded.explanation;\n";
fs.writeFileSync("supabase-quiz-seed-14.sql", out);
fs.mkdirSync("src/data/quiz", { recursive: true });
fs.writeFileSync("src/data/quiz/14.json", JSON.stringify(entries, null, 1));
console.log(rows.length + " lignes, " + BOOKS.length + " livres");
if (process.argv.includes("--push")) {
  const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")]; }));
  fetch(env.NEXT_PUBLIC_SUPABASE_URL + "/rest/v1/book_quiz?on_conflict=book_key,tier", {
    method: "POST",
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(entries),
  }).then((r) => console.log("push", r.status));
}
