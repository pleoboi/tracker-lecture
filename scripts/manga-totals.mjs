// Met à jour, pour toutes les séries manga / manhwa en base : genre Manhwa/Manhua, statut, nombre de chapitres
// et de tomes (AniList), identifiant MangaDex, dernier chapitre et dernier tome sortis (MangaDex).
// Aperçu par défaut ; --write écrit en base (sauvegarde scripts/manga-totals-backup.json faite avant).
import fs from "node:fs";
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]));
const BASE = env.NEXT_PUBLIC_SUPABASE_URL + "/rest/v1";
const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY, "Content-Type": "application/json" };
const WRITE = process.argv.includes("--write");
const UA = { "User-Agent": "Swena/1.0 (tracker de lecture perso)" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const rows = await (await fetch(`${BASE}/mangas?select=*&order=id`, { headers: H })).json();
const ids = [...new Set(rows.map((r) => r.anilist_id).filter(Boolean))];

const Q = `query($id:Int){Media(id:$id,type:MANGA){countryOfOrigin format status chapters volumes}}`;
async function anilist(id) {
  for (let t = 0; t < 4; t++) {
    const r = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: Q, variables: { id } }) });
    if (r.status === 429) { await sleep(20000); continue; }
    return (await r.json()).data?.Media ?? null;
  }
  return null;
}
async function md(path) {
  try { const r = await fetch("https://api.mangadex.org" + path, { headers: UA }); return r.ok ? await r.json() : null; } catch { return null; }
}
async function mdResolve(title, al) {
  const q = new URLSearchParams({ title, limit: "15" });
  ["safe", "suggestive", "erotica"].forEach((c) => q.append("contentRating[]", c));
  const j = await md(`/manga?${q}`);
  return j?.data?.find((m) => m.attributes.links?.al === String(al))?.id ?? null;
}
async function mdLatest(id) {
  for (const langs of [["fr"], null]) {
    const q = new URLSearchParams({ manga: id, limit: "30", "order[chapter]": "desc" });
    langs?.forEach((l) => q.append("translatedLanguage[]", l));
    ["safe", "suggestive", "erotica"].forEach((c) => q.append("contentRating[]", c));
    const j = await md(`/chapter?${q}`);
    const ch = (j?.data ?? []).filter((c) => c.attributes.chapter && !isNaN(Number(c.attributes.chapter)));
    if (ch.length) {
      const max = Math.max(...ch.map((c) => Number(c.attributes.chapter)));
      const ref = ch.filter((c) => Number(c.attributes.chapter) === max)[0];
      return { number: max, title: ref.attributes.title, at: ref.attributes.publishAt, lang: ref.attributes.translatedLanguage };
    }
  }
  return null;
}
async function mdVolume(id) {
  const j = await md(`/manga/${id}/aggregate`);
  const n = Object.values(j?.volumes ?? {}).map((v) => Number(v.volume)).filter((x) => Number.isFinite(x) && x > 0);
  return n.length ? Math.floor(Math.max(...n)) : null;
}

const plan = [];
for (const al of ids) {
  const mine = rows.filter((r) => r.anilist_id === al);
  const a = await anilist(al); await sleep(800);
  if (!a) { console.log("AniList introuvable", al, mine[0].title); continue; }
  const first = mine[0];
  const patch = {};
  // genre
  const extra = a.countryOfOrigin === "KR" ? "Manhwa" : a.countryOfOrigin === "CN" ? "Manhua" : null;
  const genres = first.genres ?? [];
  if (extra && !genres.includes(extra)) patch.genres = [...genres, extra];
  const fmt = a.countryOfOrigin === "KR" ? "MANHWA" : a.countryOfOrigin === "CN" ? "MANHUA" : a.format;
  if (!first.format && fmt) patch.format = fmt;
  // statut et totaux (on ne touche pas aux séries déjà marquées terminées en base, ex. Vagabond en hiatus)
  if (!first.publication_status && a.status) patch.publication_status = a.status;
  const status = patch.publication_status ?? first.publication_status;
  if (a.status === "FINISHED" || status === "FINISHED") {
    if (a.chapters && a.chapters !== first.total_chapters && (first.total_chapters == null || a.status === "FINISHED" && first.publication_status === "FINISHED")) patch.total_chapters = a.chapters;
    if (a.volumes && a.volumes !== first.total_volumes && (first.total_volumes == null || a.status === "FINISHED" && first.publication_status === "FINISHED")) patch.total_volumes = a.volumes;
  }
  // MangaDex : identifiant, puis derniers numéros sortis pour les séries en cours de parution
  let mdId = first.mangadex_id;
  if (!mdId) { mdId = await mdResolve(first.title, al); await sleep(300); if (mdId) patch.mangadex_id = mdId; }
  if (mdId && status === "RELEASING") {
    const l = await mdLatest(mdId); await sleep(300);
    const v = await mdVolume(mdId); await sleep(300);
    if (l && l.number !== first.latest_chapter) Object.assign(patch, { latest_chapter: l.number, latest_chapter_title: l.title, latest_chapter_at: l.at });
    if (v && v !== first.latest_volume) patch.latest_volume = v;
    patch._lang = l?.lang;
  }
  if (Object.keys(patch).filter((k) => k !== "_lang").length) plan.push({ al, ids: mine.map((r) => r.id), title: first.title, patch });
}

console.log(`\n${plan.length} séries à mettre à jour sur ${ids.length} :\n`);
for (const p of plan) console.log(`- ${p.title} (${p.ids.join(",")}) :`, JSON.stringify(p.patch));
if (!WRITE) { console.log("\nAperçu seulement. Relancer avec --write pour appliquer."); process.exit(0); }

fs.writeFileSync("scripts/manga-totals-backup.json", JSON.stringify(rows, null, 1));
for (const p of plan) {
  const { _lang, ...patch } = p.patch;
  const r = await fetch(`${BASE}/mangas?id=in.(${p.ids.join(",")})`, { method: "PATCH", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify(patch) });
  console.log(p.title, r.status, r.ok ? "" : await r.text());
}
