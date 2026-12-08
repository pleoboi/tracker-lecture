/**
 * Saga d'un livre d'après Wikidata (propriété « fait partie de la série » avec son numéro d'ordre).
 * Sert à renseigner automatiquement la saga et le tome à l'ajout d'un livre ; renvoie null si le livre
 * n'appartient à aucune saga connue (les champs restent alors vides).
 */

export type WikidataSeries = { series: string; number: number | null; titleFr: string | null };

const API = "https://www.wikidata.org/w/api.php";
const UA = { "User-Agent": "Swena/1.0 (detection de saga)" };

const norm = (s: string) => (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const words = (s: string) => norm(s).split(" ").filter((w) => w.length > 2);
const dice = (a: string, b: string) => {
  const wa = norm(a).split(" ").filter(Boolean), wb = new Set(norm(b).split(" ").filter(Boolean));
  if (!wa.length || !wb.size) return 0;
  return (2 * wa.filter((w) => wb.has(w)).length) / (wa.length + wb.size);
};

async function wd<T>(params: Record<string, string>): Promise<T | null> {
  const q = new URLSearchParams({ format: "json", origin: "*", ...params });
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(`${API}?${q}`, { headers: UA, signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        const text = await res.text();
        try { return JSON.parse(text) as T; } catch { /* « too many requests » en texte : on patiente */ }
      }
    } catch { /* on retente */ }
    await new Promise((r) => setTimeout(r, 2500 * (i + 1)));
  }
  return null;
}

type Claim = { mainsnak?: { datavalue?: { value?: { id?: string } | string } }; qualifiers?: Record<string, { datavalue?: { value?: unknown } }[]> };
type Entity = { id: string; labels?: Record<string, { value: string }>; claims?: Record<string, Claim[]> };

const idOf = (c: Claim) => {
  const v = c.mainsnak?.datavalue?.value;
  return typeof v === "object" && v ? v.id : undefined;
};

export async function wikidataSeries(title: string, author: string | null): Promise<WikidataSeries | null> {
  const base = title.replace(/\(.*?\)/g, "").replace(/\s*#\d+.*$/, "").trim();
  if (base.length < 2) return null;
  const found = new Map<string, Entity>();
  for (const lang of ["fr", "en"]) {
    const s = await wd<{ search?: { id: string }[] }>({ action: "wbsearchentities", search: base, language: lang, uselang: lang, type: "item", limit: "6" });
    const ids = (s?.search ?? []).map((x) => x.id).filter((id) => !found.has(id));
    if (!ids.length) continue;
    const e = await wd<{ entities?: Record<string, Entity> }>({ action: "wbgetentities", ids: ids.join("|"), props: "claims|labels", languages: "fr|en" });
    for (const [id, ent] of Object.entries(e?.entities ?? {})) found.set(id, ent);
    if ([...found.values()].some((x) => x.claims?.P179?.length || x.claims?.P156?.length)) break;
  }
  // Candidats : un livre (a une série), dont le titre ressemble au nôtre
  const cands = [...found.values()].filter((e) => {
    if (!e.claims?.P179?.length && !e.claims?.P156?.length) return false;
    const labels = Object.values(e.labels ?? {}).map((l) => l.value);
    return labels.some((l) => dice(l, base) >= 0.8);
  });
  if (!cands.length) return null;
  // Auteur : l'un des auteurs (P50) de la fiche doit partager un nom avec le nôtre
  const authorIds = [...new Set(cands.flatMap((e) => (e.claims?.P50 ?? []).map(idOf).filter(Boolean) as string[]))];
  const authorLabels = new Map<string, string>();
  if (authorIds.length) {
    const a = await wd<{ entities?: Record<string, Entity> }>({ action: "wbgetentities", ids: authorIds.join("|"), props: "labels", languages: "fr|en" });
    for (const [id, ent] of Object.entries(a?.entities ?? {})) authorLabels.set(id, Object.values(ent.labels ?? {}).map((l) => l.value).join(" "));
  }
  const wa = words(author ?? "");
  cands.sort((a, b) => (b.claims?.P179?.length ? 1 : 0) - (a.claims?.P179?.length ? 1 : 0));
  const ok = cands.find((e) => {
    if (!wa.length) return true;
    const names = (e.claims?.P50 ?? []).map(idOf).map((id) => (id ? authorLabels.get(id) ?? "" : "")).join(" ");
    if (!names) return false;
    const wn = words(names);
    return wa.some((w) => wn.some((x) => x === w || x.includes(w) || w.includes(x)));
  });
  if (!ok) return null;
  const ordOf = (c: Claim) => {
    const v = c.qualifiers?.P1545?.[0]?.datavalue?.value;
    return typeof v === "string" && /^d+(.d+)?$/.test(v.trim()) ? parseFloat(v) : null;
  };
  let seriesId: string | undefined;
  let number: number | null = null;
  if (ok.claims?.P179?.length) {
    seriesId = idOf(ok.claims.P179[0]);
    number = ordOf(ok.claims.P179[0]);
  } else {
    // Pas de série renseignée sur ce livre (souvent le premier tome) : on la lit sur le livre suivant
    const nextId = idOf(ok.claims!.P156![0]);
    if (!nextId) return null;
    const n = await wd<{ entities?: Record<string, Entity> }>({ action: "wbgetentities", ids: nextId, props: "claims", languages: "fr|en" });
    const nc = n?.entities?.[nextId]?.claims?.P179?.[0];
    if (!nc) return null;
    seriesId = idOf(nc);
    const nextOrd = ordOf(nc);
    number = nextOrd !== null && nextOrd >= 2 ? nextOrd - 1 : null;
  }
  if (!seriesId) return null;
  const se = await wd<{ entities?: Record<string, Entity> }>({ action: "wbgetentities", ids: seriesId, props: "labels", languages: "fr|en" });
  const lab = se?.entities?.[seriesId]?.labels;
  const name = (lab?.fr?.value ?? lab?.en?.value ?? "").replace(/\s*\(.*?\)\s*$/, "").trim();
  if (!name) return null;
  return { series: name, number, titleFr: ok.labels?.fr?.value ?? null };
}
