// Génère supabase-quiz-seed-7.sql : lot 7, livres en cours et les plus lus (livres connus avec certitude).
// node scripts/quiz-seed-7.js
const fs = require("fs");
const key = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

// [titres, [palier, question, options (bonne réponse en premier avant mélange), 0, explication]]
const BOOKS = [
  [["Candide"], [
    [50, "Quel est le nom du précepteur optimiste de Candide ?", ["Pangloss", "Martin", "Cacambo", "Pococurante"], 0,
      "Le docteur Pangloss enseigne que tout est pour le mieux dans le meilleur des mondes possibles, philosophie que Voltaire tourne en ridicule."],
    [100, "Quelle conclusion Candide tire-t-il à la fin du conte ?", ["Il faut cultiver notre jardin", "Il faut voyager encore", "Il faut croire au destin", "Il faut oublier le passé"], 0,
      "Après tant de malheurs, Candide conclut qu'il faut cultiver notre jardin : travailler et agir plutôt que raisonner à l'infini."],
  ]],
  [["La Petite Fadette"], [
    [50, "Quels sont les prénoms des jumeaux du roman de George Sand ?", ["Landry et Sylvinet", "Pierre et Jean", "Julien et Mathieu", "Louis et Étienne"], 0,
      "Landry et Sylvinet Barbeau sont des jumeaux inséparables, ce qui nourrit la jalousie de Sylvinet quand Landry s'éloigne."],
    [100, "Dans quelle région se déroule l'histoire ?", ["Le Berry", "La Provence", "La Bretagne", "L'Alsace"], 0,
      "George Sand situe ses romans champêtres dans le Berry, la campagne de son enfance, autour de Nohant."],
  ]],
  [["How to Win Friends & Influence People"], [
    [50, "Quel est l'auteur de ce classique du développement personnel ?", ["Dale Carnegie", "Napoleon Hill", "Stephen Covey", "Zig Ziglar"], 0,
      "Dale Carnegie publie ce livre en 1936 ; il a été vendu à des dizaines de millions d'exemplaires."],
    [100, "Quel conseil figure parmi les principes du livre ?", ["S'intéresser sincèrement aux autres", "Parler le plus possible de soi", "Éviter de sourire en public", "Corriger les erreurs des autres"], 0,
      "Parmi les principes de Carnegie : s'intéresser sincèrement aux autres, sourire, et retenir les prénoms."],
  ]],
  [["The Richest Man in Babylon"], [
    [50, "Comment s'appelle l'homme le plus riche de Babylone ?", ["Arkad", "Sargon", "Nabuchodonosor", "Bansir"], 0,
      "Arkad, parti de rien, devient le plus riche de Babylone et enseigne ses lois de l'argent."],
    [100, "Quelle part de ses revenus faut-il d'abord garder pour soi ?", ["Un dixième", "La moitié", "Un quart", "Un tiers"], 0,
      "Le principe de base du livre : garder au moins un dixième de tout ce que l'on gagne, avant toute dépense."],
  ]],
  [["Eragon (The Inheritance Cycle #1)"], [
    [50, "Que trouve Eragon dans la Crête au début du roman ?", ["Une pierre bleue, un œuf de dragon", "Une épée enchantée", "Un livre de sorts", "Une carte au trésor"], 0,
      "En chassant dans la Crête, Eragon découvre une pierre polie qui se révèle être un œuf de dragon."],
    [100, "Comment s'appelle la dragonne d'Eragon ?", ["Saphira", "Glaedr", "Thorn", "Firnen"], 0,
      "La dragonne Saphira éclot pour Eragon, qui devient Dragonnier, guidé par le vieux conteur Brom."],
  ]],
  [["Les Secrets de la femme de ménage"], [
    [50, "Quel est le métier de Millie, l'héroïne du roman ?", ["Femme de ménage", "Infirmière", "Cuisinière", "Gouvernante"], 0,
      "Millie, qui sort de prison et cherche du travail, est embauchée comme femme de ménage chez les Winchester."],
    [100, "Chez quelle famille Millie travaille-t-elle ?", ["Les Winchester", "Les Whitaker", "Les Carter", "Les Brooks"], 0,
      "Millie est engagée par Nina Winchester, qui vit avec son mari Andrew et sa fille Cecelia dans une grande maison."],
  ]],
  [["La glace noire"], [
    [50, "Quel est le prénom de l'inspecteur héros de ce roman de Michael Connelly ?", ["Harry", "Mickey", "Jack", "Terry"], 0,
      "Harry Bosch, détective de la police de Los Angeles, mène l'enquête dans ce deuxième roman de la série."],
    [100, "Dans quelle ville frontalière l'enquête conduit-elle Bosch ?", ["Mexicali", "Tijuana", "Phoenix", "San Diego"], 0,
      "Bosch suit la piste de la « glace noire », une héroïne venue du Mexique, jusqu'à la région de Calexico et Mexicali."],
  ]],
  [["Premier de cordée"], [
    [50, "Dans quelle vallée se déroule le roman de Roger Frison-Roche ?", ["La vallée de Chamonix", "La vallée d'Aoste", "La vallée de l'Ubaye", "La vallée d'Ossau"], 0,
      "L'histoire se passe à Chamonix, au pied du mont Blanc, au sein d'une famille de guides de haute montagne."],
    [100, "Quel est le métier de Pierre Servettaz ?", ["Guide de haute montagne", "Berger", "Hôtelier", "Géologue"], 0,
      "Pierre Servettaz rêve de devenir « premier de cordée », c'est-à-dire un guide qui mène les ascensions."],
  ]],
  [["Le Trône de fer, Tome 2 : Le Donjon rouge"], [
    [50, "Dans quelle ville se trouve le Donjon rouge ?", ["Port-Réal", "Winterfell", "Castral Roc", "Peyredragon"], 0,
      "Le Donjon rouge est le château des rois à Port-Réal, la capitale des Sept Couronnes."],
    [100, "Quelle est la devise de la maison Stark ?", ["L'hiver vient", "Nous ne semons pas", "Entendez-moi rugir", "Feu et sang"], 0,
      "« L'hiver vient » est la devise de la maison Stark, seigneurs de Winterfell, dans le cycle de George R.R. Martin."],
  ]],
  [["Holly (Holly Gibney, #3)"], [
    [50, "Quel est le métier de Holly Gibney ?", ["Détective privée", "Journaliste", "Policière", "Avocate"], 0,
      "Holly Gibney dirige l'agence Finders Keepers ; elle apparaît d'abord dans la trilogie de Bill Hodges."],
    [100, "Quel type d'affaire occupe Holly dans ce roman de Stephen King ?", ["La disparition d'une femme", "Un vol de bijoux", "Un trafic d'œuvres d'art", "Un incendie criminel"], 0,
      "Holly enquête sur la disparition d'une jeune femme, qui la mène vers un couple de professeurs retraités aux sombres secrets."],
  ]],
  [["La Gloire de mon père"], [
    [50, "Quel est le métier du père de Marcel Pagnol ?", ["Instituteur", "Médecin", "Boulanger", "Facteur"], 0,
      "Joseph Pagnol est instituteur, un homme respecté et sûr de ses principes, que son fils admire."],
    [100, "Quel gibier fait la gloire du père lors d'une partie de chasse ?", ["Deux bartavelles", "Un sanglier", "Un lièvre", "Une paire de faisans"], 0,
      "Lors de sa première chasse, le père abat deux bartavelles, de grosses perdrix, ce qui fait sa fierté aux yeux de son fils."],
  ]],
  [["Les Affranchis"], [
    [50, "Quel est le métier de l'auteur, Nicholas Pileggi ?", ["Journaliste", "Policier", "Avocat", "Juge"], 0,
      "Nicholas Pileggi, journaliste spécialisé dans le crime organisé, a raconté la vie du gangster Henry Hill."],
    [100, "Quel réalisateur a adapté ce livre au cinéma en 1990 ?", ["Martin Scorsese", "Francis Ford Coppola", "Brian De Palma", "Michael Mann"], 0,
      "Le livre est adapté par Martin Scorsese sous le titre Les Affranchis (Goodfellas), avec Ray Liotta."],
  ]],
  [["Le Meurtre du Commandeur Livre 2 La métaphore se déplace"], [
    [50, "Quel est le métier du narrateur ?", ["Portraitiste", "Écrivain", "Musicien", "Architecte"], 0,
      "Le narrateur est un peintre portraitiste, qui s'installe dans la maison d'un maître de la peinture japonaise."],
    [100, "Quel opéra de Mozart inspire le tableau du roman ?", ["Don Giovanni", "La Flûte enchantée", "Cosi fan tutte", "Les Noces de Figaro"], 0,
      "Le tableau « Le Meurtre du Commandeur » du peintre Tomohiko Amada s'inspire de la scène du Commandeur dans Don Giovanni."],
  ]],
  [["Ma vie en rouge et blanc"], [
    [50, "Quel club Arsène Wenger a-t-il entraîné de 1996 à 2018 ?", ["Arsenal", "Chelsea", "Monaco", "Tottenham"], 0,
      "Arsène Wenger a dirigé Arsenal pendant vingt-deux ans, d'où le rouge et blanc du titre."],
    [100, "Comment appelle-t-on l'équipe d'Arsenal invaincue en championnat en 2003-2004 ?", ["Les Invincibles", "Les Imbattables", "Les Intouchables", "Les Immortels"], 0,
      "Arsenal termine la saison 2003-2004 de Premier League sans aucune défaite : on parle des Invincibles."],
  ]],
  [["Gino Bartali"], [
    [50, "Dans quel sport Gino Bartali s'est-il illustré ?", ["Le cyclisme", "Le football", "L'athlétisme", "La boxe"], 0,
      "Gino Bartali, champion italien, a gagné le Tour de France en 1938 puis en 1948."],
    [100, "Que fait Bartali pendant la Seconde Guerre mondiale ?", ["Il aide à sauver des Juifs", "Il rejoint l'armée de l'air", "Il part vivre en Suisse", "Il arrête le sport"], 0,
      "Sous couvert d'entraînements à vélo, Bartali transporte des faux papiers et aide à sauver des Juifs ; il est reconnu Juste parmi les nations."],
  ]],
  [["Béate et Serge Klarsfeld"], [
    [50, "Quelle cause Béate et Serge Klarsfeld défendent-ils ?", ["La traque des criminels nazis", "Les droits des animaux", "La défense de l'environnement", "L'aide aux réfugiés"], 0,
      "Le couple Klarsfeld consacre sa vie à la mémoire de la Shoah et à la poursuite des criminels nazis."],
    [100, "Quel criminel nazi les Klarsfeld contribuent-ils à faire arrêter en 1983 ?", ["Klaus Barbie", "Adolf Eichmann", "Josef Mengele", "Rudolf Hess"], 0,
      "Après des années de recherches, Klaus Barbie, le « boucher de Lyon », est localisé en Bolivie puis jugé en France."],
  ]],
  [["Justicière, tome 1 (Les Archives de Roshar #3.1)"], [
    [50, "Quel ordre de Radieux Kaladin rejoint-il ?", ["Les Fendeurs de vent", "Les Danseurs du vide", "Les Tisseurs de lumière", "Les Sculpteurs de roche"], 0,
      "Kaladin devient un Fendeur de vent, ordre de Radieux dont les pouvoirs sont liés au vent et à la gravité."],
    [100, "Comment s'appelle le spren de Kaladin ?", ["Syl", "Pattern", "Wyndle", "Ico"], 0,
      "Syl est le spren d'honneur qui accompagne Kaladin dans Les Archives de Roshar de Brandon Sanderson."],
  ]],
  [["Dans la tête de Sherlock Holmes - L'affaire du Ticket Scandaleux PT1", "Dans la tête de Sherlock Holmes - L’affaire du ticket scandaleux PT2", "Dans la tête de Sherlock Holmes - Le Cauchemar du Loch Leathan PT1"], [
    [50, "À quelle adresse Sherlock Holmes habite-t-il ?", ["221B Baker Street", "10 Downing Street", "7 Park Lane", "12 Grimmauld Place"], 0,
      "Holmes vit au 221B Baker Street, à Londres, adresse célèbre devenue un lieu de pèlerinage."],
    [100, "Quel est le métier du compagnon de Holmes, John Watson ?", ["Médecin", "Avocat", "Journaliste", "Policier"], 0,
      "Le docteur Watson est un ancien médecin militaire, narrateur des enquêtes de Holmes."],
  ]],
];

require("./quiz-overrides.js")(BOOKS);
const esc = (s) => s.replace(/'/g, "''");
let out = "-- Questions de lecture, lot 7 : livres en cours et les plus lus (généré par scripts/quiz-seed-7.js)\n";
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
fs.writeFileSync("supabase-quiz-seed-7.sql", out);
fs.mkdirSync("src/data/quiz", { recursive: true });
fs.writeFileSync("src/data/quiz/7.json", JSON.stringify(entries, null, 1));
console.log(rows.length + " lignes, " + BOOKS.length + " livres");
