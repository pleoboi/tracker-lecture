// Détecte les livres identiques écrits différemment (apostrophes, traductions, série entre parenthèses).
// Lecture seule : node scripts/books-groups.mjs
import fs from "node:fs";
import { coreTitle, sameAuthor, authorWords } from "../src/lib/bookMatch.ts";
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")]; }));
const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY };
const rows = [];
for (let from = 0; ; from += 1000) {
  const r = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/books?select=id,user_id,title,author,isbn13,pages,published_year,cover_url,summary,genre,status,openlibrary_work_id&order=id&limit=1000&offset=${from}`, { headers: H });
  const page = await r.json(); rows.push(...page); if (page.length < 1000) break;
}
console.log(rows.length, "lignes");
// union-find : même clé (titre de base + auteur), même œuvre Open Library, ou même ISBN
const parent = rows.map((_, i) => i);
const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
const union = (a, b) => { parent[find(a)] = find(b); };
const index = new Map();
const link = (k, i) => { if (index.has(k)) union(i, index.get(k)); else index.set(k, i); };
rows.forEach((b, i) => {
  const c = coreTitle(b.title); const a = authorWords(b.author)[0] ?? "";
  if (c) link("t:" + c + "|" + a, i);
  if (b.openlibrary_work_id) link("w:" + b.openlibrary_work_id, i);
  if (b.isbn13) link("i:" + b.isbn13, i);
});
const groups = new Map();
rows.forEach((b, i) => { const g = find(i); (groups.get(g) ?? groups.set(g, []).get(g)).push(b); });
let n = 0, rowsAff = 0;
const out = [];
for (const g of groups.values()) {
  const titles = [...new Set(g.map((b) => b.title))];
  // vérifie que les auteurs sont compatibles (sinon fusion douteuse)
  const okAuthor = g.every((b) => sameAuthor(b.author, g[0].author));
  if (titles.length > 1) { n++; rowsAff += g.length; out.push({ titles, authors: [...new Set(g.map((b) => b.author))], n: g.length, okAuthor }); }
}
out.sort((a, b) => b.n - a.n);
console.log(n, "livres écrits de plusieurs façons,", rowsAff, "lignes concernées");
for (const o of out.slice(0, 60)) console.log((o.okAuthor ? "" : "[AUTEURS DIFFÉRENTS] ") + o.n + " × " + o.titles.map((t) => JSON.stringify(t)).join("  /  ") + "  —  " + o.authors.join(" / "));
