// Génère supabase-quiz-seed-10.sql : lot 10, livres connus avec certitude (faits vérifiés sur le web).
// node scripts/quiz-seed-10.js
const fs = require("fs");
const key = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

// [titres, [palier, question, options (bonne réponse en premier avant mélange), 0, explication]]
const BOOKS = [
  [["Le vieil homme et la mer"], [
    [50, "Depuis combien de jours Santiago n'a-t-il rien pêché au début du récit ?", ["84 jours", "40 jours", "12 jours", "100 jours"], 0,
      "Le vieux pêcheur cubain revient bredouille depuis 84 jours quand il part plus au large."],
    [100, "Que reste-t-il du marlin quand Santiago rentre au port ?", ["Son squelette", "Sa tête seule", "Le poisson entier", "Rien du tout"], 0,
      "Les requins ont dévoré le marlin attaché à la barque : Santiago ne ramène que le squelette."],
  ]],
  [["Ils étaient dix"], [
    [50, "Qu'est-ce qui accompagne chaque mort sur l'île ?", ["Une comptine", "Une lettre", "Un coup de cloche", "Une photo"], 0,
      "Les morts suivent les couplets d'une comptine où dix petits personnages disparaissent l'un après l'autre."],
    [100, "Quel invité prend rapidement la direction des discussions ?", ["Le juge Wargrave", "Le docteur Armstrong", "Philip Lombard", "Vera Claythorne"], 0,
      "Le juge Wargrave s'impose dès le début comme le meneur du groupe des invités."],
  ]],
  [["Le crime de l'Orient-Express"], [
    [50, "Pourquoi le train est-il immobilisé pendant l'enquête ?", ["Il est bloqué par la neige", "Il a déraillé", "La voie est en travaux", "Une grève l'arrête"], 0,
      "L'Orient-Express reste coincé par la neige, ce qui enferme Poirot avec les suspects."],
    [100, "Quelle est la véritable identité de la victime, Ratchett ?", ["Cassetti", "Armstrong", "McQueen", "Hardman"], 0,
      "Ratchett est en réalité Cassetti, l'homme qui avait enlevé et tué la petite Daisy Armstrong."],
  ]],
  [["Les Fleurs Du Mal"], [
    [50, "En quelle année paraît la première édition des Fleurs du Mal ?", ["1857", "1830", "1871", "1899"], 0,
      "Le recueil de Baudelaire paraît en 1857 et vaut aussitôt un procès à son auteur."],
    [100, "Combien de poèmes la justice condamne-t-elle en 1857 ?", ["Six", "Deux", "Douze", "Vingt"], 0,
      "Baudelaire est condamné pour outrage à la morale publique et six poèmes doivent être retirés."],
  ]],
  [["Crime et Châtiment"], [
    [50, "Qui Raskolnikov assassine-t-il au début du roman ?", ["Une vieille usurière", "Un riche marchand", "Un policier", "Son propriétaire"], 0,
      "Raskolnikov tue à coups de hache la vieille prêteuse sur gages Aliona Ivanovna."],
    [100, "Où se déroule l'épilogue du roman ?", ["Au bagne en Sibérie", "À Saint-Pétersbourg", "Dans un monastère", "À Moscou"], 0,
      "Condamné, Raskolnikov purge sa peine au bagne en Sibérie, où Sonia l'a suivi."],
  ]],
  [["Oscar et la Dame rose"], [
    [50, "À qui Oscar écrit-il des lettres ?", ["À Dieu", "À ses parents", "À son médecin", "À un ami"], 0,
      "Sur le conseil de la dame rose, Oscar écrit chaque jour une lettre à Dieu."],
    [100, "Quel jeu la dame rose propose-t-elle à Oscar ?", ["Vivre chaque jour comme dix ans", "Compter les étoiles le soir", "Écrire un poème par jour", "Visiter un hôpital différent"], 0,
      "Elle lui propose de vivre chaque journée comme si elle valait dix ans de vie."],
  ]],
  [["The Song of Achilles"], [
    [50, "Qui raconte l'histoire ?", ["Patrocle", "Achille", "Ulysse", "Thétis"], 0,
      "Le roman de Madeline Miller revisite la guerre de Troie du point de vue de Patrocle."],
    [100, "Quel centaure forme Achille sur le mont Pélion ?", ["Chiron", "Nessos", "Pholos", "Eurytion"], 0,
      "Thétis envoie Achille s'entraîner auprès du centaure Chiron, et Patrocle l'y rejoint."],
  ]],
  [["Thirteen Reasons Why"], [
    [50, "Sur quel support Hannah Baker a-t-elle enregistré son histoire ?", ["Des cassettes audio", "Des vidéos en ligne", "Un journal intime", "Des messages vocaux"], 0,
      "Clay reçoit un colis de sept cassettes enregistrées par Hannah."],
    [100, "Combien de faces enregistrées les cassettes comportent-elles ?", ["Treize", "Sept", "Quatorze", "Dix"], 0,
      "Les sept cassettes ont treize faces, une par personne ou événement, la dernière ne compte qu'une face."],
  ]],
  [["The Hate U Give"], [
    [50, "Dans quel quartier Starr Carter habite-t-elle ?", ["Garden Heights", "Williamson", "Riverside", "Brooklyn"], 0,
      "Starr vit à Garden Heights mais étudie à Williamson, un lycée privé de quartier aisé."],
    [100, "Qui est tué lors d'un contrôle de police au début du roman ?", ["Khalil", "Seven", "Chris", "DeVante"], 0,
      "Khalil, l'ami d'enfance de Starr, est abattu par un policier lors d'un contrôle routier."],
  ]],
  [["Looking for Alaska"], [
    [50, "Quel surnom ses amis donnent-ils à Miles Halter ?", ["Pudge", "Colonel", "Takumi", "Eagle"], 0,
      "À Culver Creek, Miles est surnommé « Pudge » par ses nouveaux amis."],
    [100, "Quelle formule de Rabelais pousse Miles à partir en internat ?", ["Le Grand Peut-être", "Le Grand Voyage", "La Grande Question", "Le Grand Départ"], 0,
      "Miles part chercher le « Great Perhaps », les derniers mots attribués à François Rabelais."],
  ]],
  [["It Ends with Us"], [
    [50, "Quel commerce Lily Bloom ouvre-t-elle à Boston ?", ["Une boutique de fleurs", "Une librairie", "Un restaurant", "Une galerie d'art"], 0,
      "Lily ouvre une boutique de fleurs à Boston."],
    [100, "Quel est le métier de Ryle Kincaid ?", ["Neurochirurgien", "Avocat", "Chef cuisinier", "Architecte"], 0,
      "Ryle est neurochirurgien. C'est Atlas, le premier amour de Lily, qui est devenu chef."],
  ]],
  [["Red, White & Royal Blue"], [
    [50, "Qui est Alex Claremont-Diaz ?", ["Le fils de la présidente", "Un prince britannique", "Un journaliste", "Un garde du corps"], 0,
      "Alex est le « First Son », le fils de la présidente des États-Unis."],
    [100, "De qui Alex tombe-t-il amoureux ?", ["Du prince Henry", "De son assistant", "D'un sénateur", "D'un acteur"], 0,
      "Après une rivalité affichée, Alex tombe amoureux d'Henry, prince héritier britannique."],
  ]],
  [["Silo"], [
    [50, "Quel est le métier de Juliette au début de l'histoire ?", ["Mécanicienne", "Shérif", "Infirmière", "Informaticienne"], 0,
      "Juliette travaille aux machines du silo avant d'être choisie comme shérif."],
    [100, "Quelle punition attend ceux qui sont envoyés au nettoyage ?", ["Sortir laver les capteurs", "Être enfermés au fond", "Travailler aux machines", "Quitter leur étage"], 0,
      "Les condamnés sortent du silo pour nettoyer les capteurs qui montrent l'extérieur, et n'en reviennent pas."],
  ]],
  [["The Selection"], [
    [50, "À quelle caste appartient America Singer ?", ["Les Cinq", "Les Deux", "Les Six", "Les Huit"], 0,
      "America et sa famille sont des Cinq, une caste d'artistes."],
    [100, "Quel prince les candidates de la Sélection espèrent-elles épouser ?", ["Maxon", "Aspen", "Kile", "Carter"], 0,
      "La Sélection permet à 35 jeunes filles de concourir pour épouser le prince Maxon."],
  ]],
  [["The Elite"], [
    [50, "Qui est le premier amour d'America, devenu garde au palais ?", ["Aspen", "Maxon", "Carter", "Kile"], 0,
      "Aspen, son ancien petit ami, est entré dans la garde du palais."],
    [100, "Dans quel pays imaginaire se déroule la série ?", ["Illéa", "Panem", "Erudia", "Norta"], 0,
      "Illéa occupe l'ancienne Amérique du Nord et centrale."],
  ]],
  [["The One"], [
    [50, "Quelle est l'héroïne de la série de Kiera Cass ?", ["America Singer", "Eadlyn Schreave", "Marlee Tames", "Celeste Newsome"], 0,
      "America Singer est l'héroïne des trois premiers tomes."],
    [100, "Dans quel ordre se suivent les trois premiers tomes ?", ["The Selection, The Elite, The One", "The Elite, The Selection, The One", "The One, The Elite, The Selection", "The Selection, The One, The Elite"], 0,
      "La série commence par The Selection, puis The Elite et The One."],
  ]],
  [["The Crown"], [
    [50, "Qui est l'héroïne de ce dernier tome ?", ["Eadlyn", "America", "Marlee", "Kriss"], 0,
      "Eadlyn, fille d'America et Maxon, mène sa propre Sélection."],
    [100, "Combien d'années après l'histoire d'America se passent les derniers tomes ?", ["Vingt ans", "Cinq ans", "Cent ans", "Deux ans"], 0,
      "L'histoire d'Eadlyn se déroule vingt ans après celle de ses parents."],
  ]],
  [["After"], [
    [50, "Comment s'appellent les deux héros de la série ?", ["Tessa et Hardin", "Tessa et Landon", "Lily et Ryle", "Eden et Tyler"], 0,
      "La série d'Anna Todd suit l'histoire de Tessa Young et Hardin Scott."],
    [100, "Quel tome de la série est un préquel ?", ["Before", "After We Fell", "After Ever Happy", "After We Collided"], 0,
      "Before, cinquième livre, revient sur le passé avant le premier tome."],
  ]],
  [["After We Collided"], [
    [50, "Quelle est la place de ce livre dans la série After ?", ["Le tome 2", "Le tome 1", "Le tome 4", "Le préquel"], 0,
      "After We Collided est le deuxième tome, après After."],
    [100, "Quel tome vient juste après After We Collided ?", ["After We Fell", "After Ever Happy", "Before", "After"], 0,
      "L'ordre est After, After We Collided, After We Fell, After Ever Happy, puis Before."],
  ]],
  [["After Ever Happy"], [
    [50, "Quel est le nom de famille de Hardin ?", ["Scott", "Young", "Gibson", "Vance"], 0,
      "Hardin Scott est le héros de la série, face à Tessa Young."],
    [100, "Quelle est la place d'After Ever Happy dans la série ?", ["Le tome 4", "Le tome 2", "Le tome 3", "Le tome 5"], 0,
      "After Ever Happy est le quatrième tome, avant le préquel Before."],
  ]],
  [["Le Fils de Neptune"], [
    [50, "Dans quel camp Percy se réveille-t-il ?", ["Le camp Jupiter", "La Colonie des Sang-Mêlé", "Le camp Olympe", "Le camp Mars"], 0,
      "Percy arrive au camp Jupiter, le pendant romain de la Colonie des Sang-Mêlé."],
    [100, "Quels compagnons accompagnent Percy dans sa quête ?", ["Hazel et Frank", "Jason et Piper", "Annabeth et Leo", "Nico et Reyna"], 0,
      "Percy part en quête avec Hazel et Frank, deux demi-dieux romains."],
  ]],
  [["La Marque d'Athéna"], [
    [50, "Quel navire transporte les demi-dieux ?", ["L'Argo II", "Le Queen Anne's", "Le Nautilus", "L'Olympe"], 0,
      "Les héros voyagent à bord de l'Argo II, construit par Leo."],
    [100, "Que doit retrouver Annabeth en suivant la Marque d'Athéna ?", ["La statue d'Athéna Parthénos", "Le casque d'Hadès", "La toison d'or", "Le trident de Neptune"], 0,
      "La marque guide Annabeth jusqu'à la statue perdue de l'Athéna Parthénos."],
  ]],
  [["La Maison d'Hadès"], [
    [50, "Où Percy et Annabeth se retrouvent-ils au début du livre ?", ["Dans le Tartare", "Sur l'Olympe", "À la Colonie", "Dans le Labyrinthe"], 0,
      "À la fin du tome précédent, Percy et Annabeth sont tombés dans le Tartare."],
    [100, "Quel Titan amnésique les guide dans le Tartare ?", ["Japet, surnommé Bob", "Cronos, dit Luke", "Atlas, dit Zoë", "Hypérion, dit Red"], 0,
      "Bob, c'est-à-dire le Titan Japet, aide Percy et Annabeth à traverser le Tartare."],
  ]],
  [["L'Embrasement"], [
    [50, "Comment s'appelle la 75e édition des Hunger Games ?", ["L'Expiation", "La Moisson", "La Révolte", "Le Jubilé"], 0,
      "Pour cette édition spéciale, les tributs sont tirés au sort parmi les anciens vainqueurs."],
    [100, "Selon quel principe les dangers de l'arène se succèdent-ils ?", ["Comme sur un cadran d'horloge", "Selon la météo du jour", "Au hasard des sponsors", "Selon le district du tribut"], 0,
      "L'arène fonctionne comme une horloge : chaque secteur déclenche un danger à heure fixe."],
  ]],
  [["L'Épreuve : Le Remède mortel"], [
    [50, "Quelle est la place de ce livre dans la trilogie L'Épreuve ?", ["Le tome 3", "Le tome 1", "Le tome 2", "Un préquel"], 0,
      "La trilogie se compose du Labyrinthe, de La Terre brûlée puis du Remède mortel."],
    [100, "Comment s'appelle le virus contre lequel WICKED cherche un remède ?", ["La Braise", "La Cendre", "La Flamme", "La Rouille"], 0,
      "La Braise attaque le cerveau et rend peu à peu fou ; WICKED cherche à la guérir."],
  ]],
  [["Central Park"], [
    [50, "Comment Alice et Gabriel se réveillent-ils au début du roman ?", ["Menottés sur un banc", "Enfermés dans une cave", "Perdus dans un aéroport", "Endormis dans un train"], 0,
      "Ils se réveillent menottés l'un à l'autre sur un banc de Central Park, sans se connaître."],
    [100, "Quel est le métier de Gabriel ?", ["Pianiste de jazz", "Policier à New York", "Chirurgien", "Journaliste"], 0,
      "Alice est policière à Paris, Gabriel pianiste de jazz américain."],
  ]],
  [["Et après ..."], [
    [50, "Quel est le métier de Nathan Del Amico ?", ["Avocat", "Médecin", "Journaliste", "Policier"], 0,
      "Nathan est un brillant avocat new-yorkais."],
    [100, "Quel don possède Garrett Goodrich ?", ["Il sait qui va mourir", "Il lit dans les pensées", "Il voit le passé", "Il guérit les malades"], 0,
      "Goodrich est un « messager » : il sait reconnaître ceux qui vont bientôt mourir."],
  ]],
  [["Sauve-moi"], [
    [50, "Quel est le métier de Sam, que rencontre Juliette ?", ["Pédiatre", "Avocat", "Pompier", "Pianiste"], 0,
      "Juliette, une jeune Française, croise la route de Sam, pédiatre new-yorkais."],
    [100, "Que rêve de devenir Juliette ?", ["Actrice", "Chanteuse", "Romancière", "Danseuse"], 0,
      "Juliette enchaîne les petits boulots à New York en rêvant d'être actrice."],
  ]],
  [["7 ans après..."], [
    [50, "Quel événement réunit Nikki et Sebastian après leur divorce ?", ["La disparition de leur fils", "Le mariage de leur fille", "Un héritage commun", "Un procès"], 0,
      "Leur fils Jeremy disparaît mystérieusement, ce qui oblige ses parents à s'allier."],
    [100, "Comment s'appelle le fils disparu ?", ["Jeremy", "Camille", "Nathan", "Sam"], 0,
      "Jeremy disparaît ; sa sœur Camille vit avec Sebastian."],
  ]],
  [["La fille de Brooklyn"], [
    [50, "Quel est le métier du narrateur, Raphaël ?", ["Écrivain", "Policier", "Avocat", "Médecin"], 0,
      "Le narrateur est un romancier qui enquête sur le passé de sa fiancée."],
    [100, "Combien de temps avant leur mariage Anna disparaît-elle ?", ["Trois semaines", "Trois mois", "Un an", "Une nuit"], 0,
      "Anna, la femme de sa vie, disparaît alors que leur mariage est prévu trois semaines plus tard."],
  ]],
  [["L'Arabe du futur: (1984-1985)"], [
    [50, "Dans quel pays la famille vit-elle dans ce tome ?", ["La Syrie", "La Libye", "Le Liban", "L'Égypte"], 0,
      "Après la Libye, la famille Sattouf s'installe dans un village près de Homs, en Syrie."],
    [100, "Comment s'appelle le père de Riad ?", ["Abdel-Razak", "Hafez", "Mouammar", "Bachar"], 0,
      "Abdel-Razak Sattouf, Syrien fervent panarabiste, a épousé une Bretonne."],
  ]],
  [["Born to Run"], [
    [50, "Quel peuple de coureurs le livre fait-il découvrir ?", ["Les Tarahumaras", "Les Massaïs", "Les Kalenjins", "Les Navajos"], 0,
      "McDougall part à la rencontre des Tarahumaras, coureurs légendaires des Copper Canyons au Mexique."],
    [100, "Quel est le surnom de Micah True, qui organise la course ?", ["Caballo Blanco", "Coyote Rojo", "Lobo Negro", "Águila Real"], 0,
      "Micah True, dit Caballo Blanco, vit parmi les Tarahumaras et organise la grande course finale."],
  ]],
  [["Journal d'un corps"], [
    [50, "Que raconte le journal du narrateur ?", ["Son corps", "Ses rêves", "Ses voyages", "Ses lectures"], 0,
      "Le narrateur tient le journal de son corps, et non de ses pensées."],
    [100, "Jusqu'à quel âge le narrateur tient-il son journal ?", ["87 ans", "50 ans", "70 ans", "100 ans"], 0,
      "Commencé à douze ans, le journal court jusqu'à sa mort, à 87 ans."],
  ]],
  [["Les Yeux de Mona"], [
    [50, "Pourquoi le grand-père emmène-t-il Mona voir des œuvres d'art ?", ["Elle risque de perdre la vue", "Elle veut devenir peintre", "Elle prépare un examen", "Elle a gagné un concours"], 0,
      "Menacée de perdre la vue, Mona découvre une œuvre par semaine avec son grand-père."],
    [100, "Sur combien de semaines se déroulent leurs visites ?", ["52 semaines", "12 semaines", "100 semaines", "7 semaines"], 0,
      "Le grand-père, Dadé, lui fait découvrir une œuvre chaque mercredi pendant 52 semaines."],
  ]],
  [["Sur les chemins noirs"], [
    [50, "Quel accident est à l'origine de ce livre ?", ["Une chute d'un toit", "Un accident de voiture", "Une avalanche", "Un naufrage"], 0,
      "Gravement blessé après une chute d'un toit, Tesson se reconstruit en marchant."],
    [100, "Jusqu'où Tesson marche-t-il depuis le Mercantour ?", ["Le Cotentin", "Les Pyrénées", "Les Vosges", "La Bretagne sud"], 0,
      "Il traverse la France en diagonale, du Mercantour aux côtes du Cotentin, par les petits chemins."],
  ]],
  [["L'homme qui voulait être heureux"], [
    [50, "Où Julian passe-t-il ses vacances ?", ["À Bali", "Au Tibet", "En Inde", "Au Japon"], 0,
      "Julian, enseignant, s'offre un mois de vacances à Bali."],
    [100, "Que lui dit le guérisseur Samtyang lors de la première visite ?", ["Qu'il n'est pas heureux", "Qu'il est très malade", "Qu'il doit rentrer chez lui", "Qu'il va devenir riche"], 0,
      "Samtyang le trouve en parfaite santé mais pas vraiment heureux, ce qui lance leurs séances."],
  ]],
  [["La Secte des égoïstes"], [
    [50, "Où le narrateur découvre-t-il la trace de Gaspard Languenhaert ?", ["À la Bibliothèque nationale", "Dans un grenier", "Chez un antiquaire", "Dans une église"], 0,
      "Un chercheur tombe par hasard sur ce philosophe oublié du XVIIIe siècle à la Bibliothèque nationale."],
    [100, "Que soutenait la philosophie de Languenhaert ?", ["Que lui seul existait", "Que Dieu était partout", "Que tout est matière", "Que l'âme est mortelle"], 0,
      "Languenhaert défendait que la matière n'existe pas et que le monde n'est que son rêve : seul lui existait."],
  ]],
  [["Entre chiens et loups"], [
    [50, "Qui sont les deux héros de l'histoire ?", ["Sephy et Callum", "Tessa et Hardin", "Starr et Khalil", "Lily et Atlas"], 0,
      "Le roman alterne les points de vue de Sephy et de Callum."],
    [100, "Quelle est la particularité du monde du roman ?", ["Les Noirs y dominent les Blancs", "Les enfants y gouvernent", "Il n'y a plus d'écriture", "Chacun vit sous terre"], 0,
      "Malorie Blackman inverse la ségrégation : les Noirs sont dominants, les Blancs opprimés."],
  ]],
  [["Un animal sauvage"], [
    [50, "Dans quelle ville se déroule le braquage du roman ?", ["Genève", "Lausanne", "Paris", "Zurich"], 0,
      "Le 2 juillet 2022, deux malfaiteurs s'apprêtent à braquer une grande bijouterie de Genève."],
    [100, "Comment sont désignés les deux braqueurs ?", ["La Cagoule et la Casquette", "Le Grand et le Petit", "Le Loup et le Renard", "Le Blond et le Brun"], 0,
      "Les deux hommes sont désignés par leurs accessoires : la Cagoule et la Casquette."],
  ]],
  [["Geek Girl"], [
    [50, "Comment s'appelle l'héroïne de Geek Girl ?", ["Harriet Manners", "Eden Munro", "Tessa Young", "America Singer"], 0,
      "Harriet Manners est une adolescente un peu geek qui se lance dans le mannequinat."],
    [100, "De quoi Holly Smale s'est-elle inspirée pour écrire la série ?", ["De son passé de mannequin", "De sa vie de professeure", "D'un fait divers", "De la vie de sa sœur"], 0,
      "L'autrice s'est inspirée de ses propres débuts de mannequin à l'adolescence."],
  ]],
];

// La base accepte une seule question par palier et par livre : on garde la première de chaque palier
for (const b of BOOKS) { const seen = new Set(); b[1] = b[1].filter((q) => !seen.has(q[0]) && seen.add(q[0])); }
require("./quiz-overrides.js")(BOOKS);
const esc = (s) => s.replace(/'/g, "''");
let out = "-- Questions de lecture, lot 10 : livres connus avec certitude (généré par scripts/quiz-seed-10.js)\n";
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
fs.writeFileSync("supabase-quiz-seed-10.sql", out);
fs.mkdirSync("src/data/quiz", { recursive: true });
fs.writeFileSync("src/data/quiz/10.json", JSON.stringify(entries, null, 1));
console.log(rows.length + " lignes, " + BOOKS.length + " livres");
