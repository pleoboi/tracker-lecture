// Copie les couvertures de livres déjà en base dans le stockage Supabase (bucket book-covers).
// node --experimental-strip-types scripts/covers-mirror.mts [limite]
import fs from "node:fs";
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "")]));
Object.assign(process.env, env);
const { mirrorCover, isMirrored } = await import("../src/lib/coverMirror.server.ts");
const SB = env.NEXT_PUBLIC_SUPABASE_URL, KEY = env.SUPABASE_SERVICE_ROLE_KEY;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const limit = Number(process.argv[2]) || Infinity;

const urls = new Set<string>();
for (let from = 0; ; from += 1000) {
  const r = await fetch(`${SB}/rest/v1/books?select=cover_url&cover_url=like.http*&order=id&offset=${from}&limit=1000`, { headers: H });
  const page = (await r.json()) as { cover_url: string }[];
  page.forEach((b) => { if (!isMirrored(b.cover_url)) urls.add(b.cover_url); });
  if (page.length < 1000) break;
}
const list = [...urls].slice(0, limit);
console.log(`${urls.size} adresses à copier, traitement de ${list.length}`);
const map: Record<string, string> = {};
let ok = 0, fail = 0, i = 0;
const worker = async () => {
  for (let u = list[i++]; u; u = list[i++]) {
    const m = await mirrorCover(u);
    if (!m) { fail++; continue; }
    const r = await fetch(`${SB}/rest/v1/books?cover_url=eq.${encodeURIComponent(u)}`, { method: "PATCH", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify({ cover_url: m }) });
    if (r.ok) { map[u] = m; ok++; } else fail++;
    if ((ok + fail) % 50 === 0) console.log(`${ok + fail}/${list.length} (échecs ${fail})`);
  }
};
await Promise.all(Array.from({ length: 6 }, worker));
fs.writeFileSync("scripts/covers-mirror-map.json", JSON.stringify(map, null, 1));
console.log(`terminé : ${ok} copiées, ${fail} échecs`);
