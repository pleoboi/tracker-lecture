// Repérage des propos haineux ou injurieux pour la modération (Swena Admin).
// Simple liste de termes (français et anglais), comparée sur le texte normalisé
// (minuscules, sans accents, chiffres remplacés par les lettres qu'ils imitent).
// Ce n'est qu'un premier filtre : c'est l'admin qui décide de supprimer ou non.

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e").replace(/4/g, "a").replace(/5/g, "s").replace(/@/g, "a").replace(/\$/g, "s")
    .replace(/[^a-z\s']/g, " ")
    .replace(/\s+/g, " ");

// Racines : un mot qui commence par l'une d'elles est signalé (ex. « encul » couvre enculé, enculer…).
// Suffixe « = » : mot entier uniquement (« pede= » ne signale pas « pédagogie »).
const STEMS: { stem: string; kind: "haine" | "insulte" | "menace" }[] = [
  // Haine visant une origine, une religion, une orientation, un handicap
  ...["negr", "bougnoul", "bicot", "youpin", "youtr", "feuj de merde", "sale arabe", "sale noir", "sale juif", "sale blanc", "sale renoi", "sale rebeu", "chinetoque", "niakou", "bamboula", "macaque", "nigger", "nigga", "kike=", "chink=", "spic=", "wetback", "raghead", "sand nigger", "pede=", "pedes=", "tarlouz", "tapette", "gouine", "fiotte", "enculeur", "faggot", "fag=", "fags=", "dyke=", "tranny", "travelo", "mongol=", "gogol=", "retarded", "triso=", "sale pute"].map((stem) => ({ stem, kind: "haine" as const })),
  // Injures
  ...["connard", "connasse", "salope", "salaud", "pute=", "putes=", "encul", "batard", "fils de pute", "ntm=", "nique ta", "niquer ta", "ta gueule", "ferme ta gueule", "pauvre con=", "grosse merde", "sous merde", "bitch", "whore", "slut", "cunt", "asshole", "motherfucker", "fuck you", "dickhead", "pouffiasse", "trou du cul", "va te faire"].map((stem) => ({ stem, kind: "insulte" as const })),
  // Menaces, incitation au suicide
  ...["je vais te tuer", "je vais te buter", "va mourir", "va crever", "suicide toi", "suicides toi", "tue toi", "kill yourself", "kys=", "je sais ou tu habites", "on va te retrouver"].map((stem) => ({ stem, kind: "menace" as const })),
];

const PATTERNS = STEMS.map(({ stem, kind }) => {
  const whole = stem.endsWith("=");
  const term = whole ? stem.slice(0, -1) : stem;
  return { kind, stem: term, re: new RegExp(`(^|[\\s'])${term.replace(/ /g, "\\s+")}${whole ? "(?=$|[\\s'])" : ""}`) };
});

export type Flag = { kind: "haine" | "insulte" | "menace"; term: string };

/** Termes problématiques trouvés dans un texte (vide si rien). */
export function findFlags(text: string | null | undefined): Flag[] {
  if (!text) return [];
  const t = ` ${norm(text)} `;
  const out: Flag[] = [];
  for (const p of PATTERNS) if (p.re.test(t)) out.push({ kind: p.kind, term: p.stem });
  return out;
}
