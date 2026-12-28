// Recherche d'un livre sur Hardcover (puis Open Library en secours) : genres et couverture.
// Sert à Swena Admin (onglet Compléter) et au remplissage automatique des genres à l'ajout d'un livre.
import { normalizeGenres } from "./genres";
import { coreTitle } from "./bookMatch";

const norm = (t: string) => (t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const words = (a: string) => norm(a).split(" ").filter((w) => w.length > 2);

export type Suggestion = { source: "Hardcover" | "Open Library"; title: string; readers: number | null; hcGenres: string[]; genre: string | null; cover: string | null };

function titleOk(book: string, cand: string[]) {
  const tb = coreTitle(book);
  return cand.map(coreTitle).filter(Boolean).some((t) => t === tb || (t.length > 3 && tb.includes(t)) || (tb.length > 3 && t.includes(tb)));
}
function authorOk(book: string, cand: string[]) {
  const ln = words(book);
  return !ln.length || ln.some((w) => norm(cand.join(" ")).includes(w));
}

export async function hardcover(title: string, author: string, isbn: string): Promise<Suggestion | null> {
  const token = (process.env.HARDCOVER_API_TOKEN ?? "").replace(/^bearer\s+/i, "");
  if (!token) return null;
  const gql = async (query: string, variables: Record<string, unknown>) => {
    try {
      const r = await fetch("https://api.hardcover.app/v1/graphql", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}`, "user-agent": "Swena/1.0" },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(9000),
      });
      return r.ok ? await r.json() : null;
    } catch { return null; }
  };
  const cleanTitle = title.replace(/\(.*?\)/g, "").replace(/#\s*\d+/g, "").trim();
  const a1 = author.split(/ et |,|&/)[0].trim();
  const tries = [...(isbn.length >= 10 ? [isbn] : []), `${cleanTitle} ${a1}`.trim(), cleanTitle];
  for (const q of tries) {
    const d = await gql(`query($q:String!){ search(query:$q, query_type:"Book", per_page:5, page:1){ results } }`, { q });
    const hits = ((d?.data?.search?.results?.hits ?? []) as { document?: Record<string, unknown> }[]).map((h) => h.document ?? {});
    const ok = hits.filter((doc) => {
      const titles = [doc.title as string, ...((doc.alternative_titles as string[]) ?? [])].filter(Boolean);
      const isbnHit = q === isbn && ((doc.isbns as string[]) ?? []).some((x) => String(x).replace(/\D/g, "") === isbn);
      return authorOk(author, (doc.author_names as string[]) ?? []) && (titleOk(title, titles) || isbnHit);
    });
    const doc = ok[0];
    if (!doc) continue;
    const hcGenres = [...new Set(((doc.genres as string[]) ?? []).flatMap((g) => String(g).split(/[;/]/)).map((g) => g.replace(/["[\]]/g, "").trim())
      .filter((g) => g && !/^(general|fiction|did-not-finish|dnf|to-read|owned|favorites?)$/i.test(g)))].slice(0, 6);
    let cover: string | null = null;
    const im = await gql(`query($ids:[Int!]){ books(where:{id:{_in:$ids}}){ id image{ url width height } } }`, { ids: [Number(doc.id)] });
    const img = im?.data?.books?.[0]?.image;
    if (img?.url && (img.height ?? 0) >= 300) cover = img.url as string;
    return {
      source: "Hardcover", title: String(doc.title ?? cleanTitle), readers: Number(doc.users_count ?? 0), hcGenres,
      genre: hcGenres.length ? normalizeGenres(hcGenres).genre || null : null, cover,
    };
  }
  return null;
}

export async function openLibrary(title: string, author: string, isbn: string): Promise<Suggestion | null> {
  const cleanTitle = title.replace(/\(.*?\)/g, "").replace(/#\s*\d+/g, "").trim();
  const params = new URLSearchParams({ limit: "5", fields: "title,author_name,cover_i,subject,isbn" });
  if (isbn.length >= 10) params.set("isbn", isbn); else { params.set("title", cleanTitle); if (author) params.set("author", author.split(/ et |,|&/)[0].trim()); }
  try {
    const r = await fetch(`https://openlibrary.org/search.json?${params}`, { signal: AbortSignal.timeout(9000), headers: { "user-agent": "Swena/1.0" } });
    if (!r.ok) return null;
    const docs = ((await r.json()).docs ?? []) as { title?: string; author_name?: string[]; cover_i?: number; subject?: string[] }[];
    const doc = docs.find((d) => titleOk(title, [d.title ?? ""]) && authorOk(author, d.author_name ?? [])) ?? (isbn.length >= 10 ? docs[0] : undefined);
    if (!doc) return null;
    const subjects = (doc.subject ?? []).slice(0, 25);
    const n = subjects.length ? normalizeGenres(subjects).genre || null : null;
    return { source: "Open Library", title: doc.title ?? cleanTitle, readers: null, hcGenres: subjects.slice(0, 6), genre: n, cover: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg` : null };
  } catch { return null; }
}

