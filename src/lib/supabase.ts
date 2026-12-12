import { createBrowserClient } from "@supabase/ssr";

/**
 * Cache des lectures (GET /rest/v1) pendant quelques minutes : en changeant d'onglet, l'écran s'affiche
 * tout de suite avec les données déjà vues, au lieu de tout recharger. Toute écriture (ajout, modification,
 * suppression) ou « tirer pour actualiser » vide le cache.
 */
const TTL_MS = 3 * 60 * 1000;
const MAX_ENTRIES = 200;
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;

type Entry = { t: number; status: number; statusText: string; headers: [string, string][]; body: string };
const store = new Map<string, Entry>();
const inflight = new Map<string, Promise<Response>>();

export function clearDataCache() {
  store.clear();
  inflight.clear();
}

function cacheKey(url: string, init?: RequestInit): string {
  const h = new Headers(init?.headers);
  // La clé tient compte de la session : un autre compte ne voit jamais les données du précédent
  return `${url}|${h.get("authorization") ?? ""}|${h.get("accept-profile") ?? ""}|${h.get("range") ?? ""}|${h.get("prefer") ?? ""}`;
}

const toResponse = (e: Entry) => new Response(e.body, { status: e.status, statusText: e.statusText, headers: e.headers });

async function cachedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const method = (init?.method ?? (typeof input === "object" && "method" in input ? input.method : "GET")).toUpperCase();
  const isRest = url.startsWith(`${SUPABASE_URL}/rest/v1/`);
  if (typeof window === "undefined") return fetch(input, init); // jamais de cache partagé côté serveur

  if (method !== "GET" && method !== "HEAD") {
    const res = await fetch(input, init);
    if (url.startsWith(SUPABASE_URL)) clearDataCache(); // toute écriture rend le cache périmé
    return res;
  }
  if (!isRest || method !== "GET") return fetch(input, init);

  const key = cacheKey(url, init);
  const hit = store.get(key);
  if (hit && Date.now() - hit.t < TTL_MS) return toResponse(hit);
  const pending = inflight.get(key);
  if (pending) return pending.then((r) => r.clone());

  const p = fetch(input, init).then(async (res) => {
    if (res.ok && res.status !== 204 && res.status !== 205) {
      const body = await res.clone().text();
      if (store.size >= MAX_ENTRIES) store.delete(store.keys().next().value as string);
      store.set(key, { t: Date.now(), status: res.status, statusText: res.statusText, headers: [...res.headers.entries()], body });
    }
    return res;
  }).finally(() => { inflight.delete(key); });
  inflight.set(key, p);
  return p.then((r) => r.clone());
}

export const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  { global: { fetch: cachedFetch } }
);

// Les écritures passées par nos propres routes (/api/...) changent aussi les données : le cache est vidé une fois la réponse reçue
if (typeof window !== "undefined") {
  const w = window as unknown as { __swenaFetchPatched?: boolean };
  if (!w.__swenaFetchPatched) {
    w.__swenaFetchPatched = true;
    const original = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const res = await original(input, init);
      try {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        const method = (init?.method ?? (typeof input === "object" && "method" in input ? input.method : "GET")).toUpperCase();
        if (method !== "GET" && method !== "HEAD" && (url.startsWith("/api/") || url.startsWith(`${window.location.origin}/api/`))) clearDataCache();
      } catch { /* ignore */ }
      return res;
    };
  }
}
