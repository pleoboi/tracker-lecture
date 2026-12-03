import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { coreTitle, sameAuthor, tidyTitle, pickCanonicalTitle, pickCanonicalAuthor } from "../../../../lib/bookMatch";

export const dynamic = "force-dynamic";

/**
 * Une seule version de chaque livre : pour un titre et un auteur saisis, renvoie l'écriture déjà utilisée
 * par les membres (même livre = même titre de base et même numéro de tome, auteur compatible). Sans
 * correspondance, renvoie le titre simplement nettoyé. « Les Misérables » et « Les Misérables, tome 1 »
 * restent deux livres.
 */
type Item = { title: string; author?: string | null };
type Row = { title: string; author: string | null };

let cache: { at: number; rows: Row[] } | null = null;

async function allBooks(): Promise<Row[]> {
  if (cache && Date.now() - cache.at < 30_000) return cache.rows;
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await db.from("books").select("title, author").range(from, from + 999);
    const page = (data as Row[]) ?? [];
    rows.push(...page);
    if (page.length < 1000) break;
  }
  cache = { at: Date.now(), rows };
  return rows;
}

export async function POST(req: NextRequest) {
  const { items } = (await req.json()) as { items?: Item[] };
  const list = (items ?? []).slice(0, 600);
  if (!list.length) return NextResponse.json({ results: [] });

  const rows = await allBooks();
  const byCore = new Map<string, Row[]>();
  for (const r of rows) {
    const c = coreTitle(r.title);
    if (c) (byCore.get(c) ?? byCore.set(c, []).get(c)!).push(r);
  }

  const results = list.map((it) => {
    const tidy = tidyTitle(it.title);
    const group = (byCore.get(coreTitle(tidy)) ?? []).filter((r) => sameAuthor(it.author, r.author));
    if (!group.length) return { title: tidy, author: it.author ?? null, matched: false };
    const title = pickCanonicalTitle(group.map((r) => r.title));
    const author = pickCanonicalAuthor(group.map((r) => r.author)) || (it.author ?? null);
    return { title: title || tidy, author, matched: true };
  });
  return NextResponse.json({ results });
}
