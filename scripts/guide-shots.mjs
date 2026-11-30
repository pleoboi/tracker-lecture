// Refait les captures du tutoriel et des nouveautes depuis le VRAI site.
//
//   npm run guide:shots              -> apercu : affiche ce qui serait cree, n'ecrit RIEN
//   npm run guide:shots -- --yes     -> cree des comptes fictifs, prend les captures, supprime tout
//
// Prerequis : le site tourne en local (npm run dev) et .env.local contient la cle service.
// Les images sont ecrites dans public/guide/<id>.jpg (liste : src/lib/guide-content.json).
// Les comptes fictifs sont TOUJOURS supprimes a la fin (suppression en cascade des donnees).

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = new Set(process.argv.slice(2));
const WRITE = args.has("--yes");

// --- environnement --------------------------------------------------------
const env = Object.fromEntries(
  fs.readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/)
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "")]),
);
const SB = env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = env.SUPABASE_SERVICE_ROLE_KEY;
if (!SB || !KEY) throw new Error("NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY manquant dans .env.local");
const SITE = process.env.SHOT_URL || "http://localhost:3000";
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(SITE) && !args.has("--allow-remote")) {
  throw new Error(`SHOT_URL=${SITE} n'est pas local (ajoute --allow-remote si c'est voulu).`);
}

const content = JSON.parse(fs.readFileSync(path.join(root, "src/lib/guide-content.json"), "utf8"));
const outDir = path.join(root, "public", "guide");

const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const rest = async (method, p, body, prefer = "return=representation") => {
  const r = await fetch(`${SB}/rest/v1/${p}`, { method, headers: { ...H, Prefer: prefer }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} ${p} -> ${r.status} ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
};

// --- jeu de donnees fictif ------------------------------------------------
const CAST = [
  { key: "me", name: "Camille", bio: "Lectrice de polars et de classiques." },
  { key: "sara", name: "Sara", bio: "Toujours un livre dans le sac." },
  { key: "nico", name: "Nicolas", bio: "SF, essais et café noir." },
  { key: "ines", name: "Inès", bio: "Romans graphiques et poésie." },
];
const WANTED_TITLES = ["Nineteen Eighty", "Petit Prince", "Étranger", "Fahrenheit", "Ferme des animaux", "Harry Potter", "Dune", "Seigneur des anneaux", "Germinal", "Misérables", "Gatsby", "Alchimiste", "Orgueil et préjugés", "Rouge et le noir", "Hunger Games", "Da Vinci", "Millénium", "Soeurs March", "Bel-Ami"];

const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

function plan(books) {
  return {
    comptes: CAST.map((c) => c.name),
    livres_du_catalogue: books.map((b) => b.title),
    pour_Camille: "2 livres en cours, 4 lus (notés), 2 à lire, ~25 jours de sessions, objectifs 12 000 pages / 24 livres",
    pour_les_amis: "1 livre en cours + une session aujourd'hui chacun, abonnements croisés, 2 messages",
    captures: content.shots.map((s) => `${s.id} (${s.path})`),
    suppression: "les 4 comptes et toutes leurs données sont supprimés à la fin, même en cas d'erreur",
  };
}

async function pickBooks() {
  const found = [];
  for (const t of WANTED_TITLES) {
    const rows = await rest("GET", `books?select=title,author,pages,cover_url,genre,summary,published_year&cover_url=not.is.null&pages=gt.60&title=ilike.${encodeURIComponent(`*${t}*`)}&limit=1`);
    if (rows?.[0] && !found.some((f) => f.title === rows[0].title)) found.push(rows[0]);
  }
  return found;
}

// --- comptes ---------------------------------------------------------------
const created = [];
async function createUser(c) {
  const email = `guide-${c.key}-${crypto.randomBytes(4).toString("hex")}@swena-demo.invalid`;
  const password = crypto.randomBytes(12).toString("base64url") + "aA1!";
  const r = await fetch(`${SB}/auth/v1/admin/users`, {
    method: "POST", headers: H,
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { display_name: c.name, universes: ["books"], onboarded: true } }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`creation ${c.name}: ${JSON.stringify(j).slice(0, 200)}`);
  const u = { ...c, id: j.id, email, password };
  created.push(u);
  await rest("POST", "user_profiles?on_conflict=id", { id: u.id, display_name: c.name, bio: c.bio, has_seen_onboarding: true, is_private: true }, "resolution=merge-duplicates");
  return u;
}

async function purge() {
  for (const u of created) {
    try {
      const r = await fetch(`${SB}/auth/v1/admin/users/${u.id}`, { method: "DELETE", headers: H });
      if (!r.ok) console.error(`  ! suppression ${u.name} : ${r.status} ${await r.text()}`);
    } catch (e) { console.error(`  ! suppression ${u.name} :`, e.message); }
  }
  if (!created.length) return;
  const ids = created.map((u) => u.id).join(",");
  const left = await rest("GET", `user_profiles?select=id&id=in.(${ids})`);
  console.log(left.length === 0 ? "Comptes fictifs supprimes : 0 reste en base." : `ATTENTION : ${left.length} profil(s) fictif(s) restent, a supprimer a la main.`);
}

async function seed(books) {
  const [me, sara, nico, ines] = await Promise.all(CAST.map(createUser));
  const friends = [sara, nico, ines];

  // abonnements croises
  const all = [me, ...friends];
  const follows = [];
  for (const a of all) for (const b of all) if (a.id !== b.id) follows.push({ follower_id: a.id, following_id: b.id });
  await rest("POST", "user_follows", follows, "return=minimal");

  await rest("POST", "user_goals", [{ user_id: me.id, reading_pages_year: 12000, reading_books_year: 24 }], "return=minimal");

  const mkBook = (u, b, status, extra = {}) => ({
    user_id: u.id, title: b.title, author: b.author, pages: b.pages, cover_url: b.cover_url,
    genre: b.genre, summary: b.summary, published_year: b.published_year, status,
    progress: 0, rating: null, date_started: null, date_read: null, ...extra,
  });
  const rating = [4.5, 4, 5, 4, 3.5, 4.5];

  // Camille : 2 en cours, 4 lus, 2 a lire
  const mine = [
    ...books.slice(0, 2).map((b) => mkBook(me, b, "reading", { progress: Math.round(b.pages * 0.46), date_started: daysAgo(12) })),
    ...books.slice(2, 6).map((b, i) => mkBook(me, b, "completed", { progress: b.pages, rating: rating[i], date_started: daysAgo(70 - i * 12), date_read: daysAgo(40 - i * 8) })),
    ...books.slice(6, 8).map((b) => mkBook(me, b, "to-read", { progress: 0 })),
  ];
  const myRows = await rest("POST", "books", mine);

  // sessions de Camille sur ~25 jours (livres en cours) + historique des livres lus
  const logs = [];
  for (const row of myRows.filter((r) => r.status === "reading")) {
    let page = 0;
    const target = row.progress;
    const days = [24, 22, 21, 19, 17, 16, 14, 12, 11, 9, 7, 6, 4, 3, 2, 1, 0];
    days.forEach((d, i) => {
      const end = i === days.length - 1 ? target : Math.min(target, Math.round((target * (i + 1)) / days.length));
      if (end > page) { logs.push({ book_id: row.id, user_id: me.id, date: daysAgo(d), end_page: end, pages_read: end - page }); page = end; }
    });
  }
  for (const row of myRows.filter((r) => r.status === "completed")) {
    const span = [30, 24, 18, 12, 6].map((d, i) => ({ d: d + Math.round(Math.random() * 3), i }));
    let page = 0;
    span.forEach(({ d, i }) => {
      const end = i === span.length - 1 ? row.pages : Math.round((row.pages * (i + 1)) / span.length);
      logs.push({ book_id: row.id, user_id: me.id, date: daysAgo(d + 20), end_page: end, pages_read: end - page });
      page = end;
    });
  }
  if (logs.length) await rest("POST", "reading_logs", logs, "return=minimal");

  // amis : un livre en cours et une session aujourd'hui
  for (const [i, f] of friends.entries()) {
    const b = books[(i + 3) % books.length];
    const rows = await rest("POST", "books", [mkBook(f, b, "reading", { progress: Math.round(b.pages * (0.3 + i * 0.15)), date_started: daysAgo(9) })]);
    const end = rows[0].progress;
    await rest("POST", "reading_logs", [
      { book_id: rows[0].id, user_id: f.id, date: daysAgo(1), end_page: Math.max(1, end - 25 - i * 9), pages_read: 20 + i * 4 },
      { book_id: rows[0].id, user_id: f.id, date: daysAgo(0), end_page: end, pages_read: 25 + i * 9 },
    ], "return=minimal");
  }

  // messages
  const t = books[0].title;
  await rest("POST", "direct_messages", [
    { sender_id: sara.id, recipient_id: me.id, body: `Tu as fini ${t} ?`, created_at: new Date(Date.now() - 3600e3).toISOString() },
    { sender_id: me.id, recipient_id: sara.id, body: "Presque, la fin est incroyable.", created_at: new Date(Date.now() - 3000e3).toISOString() },
    { sender_id: sara.id, recipient_id: me.id, body: "Dis-moi ce que tu en as pensé !", created_at: new Date(Date.now() - 1800e3).toISOString() },
  ], "return=minimal");

  return me;
}

// --- captures --------------------------------------------------------------
async function shoot(me) {
  const { chromium } = await import("playwright-core");
  const exe = process.env.CHROMIUM_PATH
    || path.join(process.env.LOCALAPPDATA || "", "ms-playwright", "chromium-1243", "chrome-win64", "chrome.exe");
  const browser = await chromium.launch(fs.existsSync(exe) ? { executablePath: exe } : {});
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: "fr-FR" });
  await ctx.addInitScript(() => {
    try { Object.defineProperty(Notification, "permission", { get: () => "denied" }); } catch { /* ignore */ }
    try {
      localStorage.setItem("swena_cookie_consent", JSON.stringify({ v: 1, at: new Date().toISOString(), analytics: false }));
      const get = Storage.prototype.getItem;
      Storage.prototype.getItem = function (k) {
        if (typeof k === "string" && (k.startsWith("whats_new_seen_") || k.startsWith("referral_prompt_seen_") || k.startsWith("onboarding_done_") || k.startsWith("weeklyRecap_") || k.startsWith("swena_wrapped_seen_"))) return "1";
        return get.call(this, k);
      };
    } catch { /* ignore */ }
  });
  const page = await ctx.newPage();
  const hideDev = () => page.addStyleTag({ content: "nextjs-portal, [data-nextjs-toast], #__next-build-watcher { display: none !important; }" }).catch(() => {});

  await page.goto(`${SITE}/login`, { waitUntil: "networkidle" });
  await page.fill('input[type="email"]', me.email);
  await page.fill('input[type="password"]', me.password);
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !/\/(login|register|bienvenue)/.test(u.pathname), { timeout: 30000 });

  const taken = [];
  for (const s of content.shots) {
    await page.goto(`${SITE}${s.path}`, { waitUntil: "load", timeout: 60000 });
    await hideDev();
    await page.waitForTimeout(3500);
    // L'adresse du compte fictif ne doit pas apparaitre sur les captures
    await page.evaluate(() => {
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (n.nodeValue && n.nodeValue.includes("@swena-demo.invalid")) n.nodeValue = "camille@exemple.fr";
      }
    });
    await page.evaluate(() => window.scrollTo(0, 0));
    // Securite : une fenetre (recap, nouveautes...) par-dessus la page = capture inutilisable
    // et susceptible de montrer de vrais membres. On echoue sans rien ecrire.
    const overlay = await page.evaluate(() => document.querySelectorAll("div.fixed.inset-0, div.fixed.inset-x-4").length);
    if (overlay > 0) throw new Error(`une fenetre masque la page ${s.path} : aucune image ecrite`);
    taken.push([s.id, await page.screenshot({ type: "jpeg", quality: 82 })]);
    console.log(`  capture ${s.id}`);
  }
  await browser.close();
  fs.mkdirSync(outDir, { recursive: true });
  for (const [id, buf] of taken) fs.writeFileSync(path.join(outDir, `${id}.jpg`), buf);
}

// --- main ------------------------------------------------------------------
const books = await pickBooks();
console.log(`Livres du catalogue trouves : ${books.length}`);
if (books.length < 8) throw new Error(`Il faut au moins 8 livres avec couverture dans le catalogue (trouves : ${books.length}).`);
console.log(JSON.stringify(plan(books), null, 2));

if (!WRITE) {
  console.log("\nApercu seulement : rien n'a ete ecrit. Relance avec --yes pour creer, capturer puis supprimer.");
  process.exit(0);
}

let failed = false;
try {
  console.log("\nCreation des comptes fictifs...");
  const me = await seed(books);
  console.log("Captures...");
  await shoot(me);
} catch (e) {
  failed = true;
  console.error("ERREUR :", e.message);
} finally {
  console.log("Suppression des comptes fictifs...");
  await purge();
}
process.exit(failed ? 1 : 0);
