// Une seule version de chaque livre : aligne titre et auteur de chaque groupe sur l'écriture canonique.
// Aperçu : node scripts/books-merge.mjs      Écriture (avec sauvegarde) : node scripts/books-merge.mjs --write
import fs from "node:fs";
import { coreTitle, sameAuthor, authorWords, pickCanonicalTitle, pickCanonicalAuthor } from "../src/lib/bookMatch.ts";
const WRITE = process.argv.includes("--write");
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")]; }));
const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY, "Content-Type": "application/json" };
const U = env.NEXT_PUBLIC_SUPABASE_URL;
const rows = [];
for (let from = 0; ; from += 1000) {
  const r = await fetch(`${U}/rest/v1/books?select=id,user_id,title,author,status&order=id&limit=1000&offset=${from}`, { headers: H });
  const page = await r.json(); rows.push(...page); if (page.length < 1000) break;
}
const parent = rows.map((_, i) => i);
const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
const index = new Map();
rows.forEach((b, i) => {
  const c = coreTitle(b.title); const a = authorWords(b.author)[0] ?? "";
  if (!c) return;
  const k = "t:" + c + "|" + a;
  if (index.has(k)) parent[find(i)] = find(index.get(k)); else index.set(k, i);
});
const groups = new Map();
rows.forEach((b, i) => { const g = find(i); (groups.get(g) ?? groups.set(g, []).get(g)).push(b); });
const updates = [];
for (const g of groups.values()) {
  if (!g.every((b) => sameAuthor(b.author, g[0].author))) continue;
  const title = pickCanonicalTitle(g.map((b) => b.title));
  const author = pickCanonicalAuthor(g.map((b) => b.author));
  const touched = g.filter((b) => b.title !== title || (author && b.author !== author));
  if (!touched.length) continue;
  const byUser = new Map(); g.forEach((b) => byUser.set(b.user_id, (byUser.get(b.user_id) ?? 0) + 1));
  console.log(`→ « ${title} » — ${author}   (${g.length} fiches, ${touched.length} à aligner${[...byUser.values()].some((n) => n > 1) ? ", DOUBLON chez un même membre" : ""})`);
  for (const b of touched) console.log(`     #${b.id} ${JSON.stringify(b.title)} / ${JSON.stringify(b.author)}`);
  touched.forEach((b) => updates.push({ id: b.id, title: b.title, author: b.author, newTitle: title, newAuthor: author || b.author }));
}
console.log(`\n${updates.length} fiches à aligner.`);
if (WRITE) {
  fs.writeFileSync("scripts/books-merge-backup.json", JSON.stringify(updates, null, 1));
  for (const u of updates) {
    const r = await fetch(`${U}/rest/v1/books?id=eq.${u.id}`, { method: "PATCH", headers: H, body: JSON.stringify({ title: u.newTitle, author: u.newAuthor }) });
    if (!r.ok) console.log("échec", u.id, await r.text());
  }
  console.log("écrit (sauvegarde : scripts/books-merge-backup.json)");
}
