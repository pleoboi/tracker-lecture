import { NextRequest, NextResponse } from "next/server";
import { parseSeries } from "../../../../lib/series";
import { knownBook } from "../../../../lib/knownSeries";
import { wikidataSeries } from "../../../../lib/wikidataSeries";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Saga d'un livre qu'on ajoute : « (Saga, #n) » dans le titre, puis liste des sagas connues, puis Wikidata.
 * Aucune saga trouvée → champs vides (le livre n'est pas dans une saga, ou on ne le sait pas).
 */
export async function POST(req: NextRequest) {
  const { title, author } = (await req.json()) as { title?: string; author?: string | null };
  if (!title?.trim()) return NextResponse.json({ series: null, number: null });
  const p = parseSeries(title);
  if (p.series) return NextResponse.json({ series: p.series, number: p.number });
  const k = knownBook(title);
  if (k?.series) return NextResponse.json({ series: k.series, number: k.number });
  const w = await wikidataSeries(title, author ?? null).catch(() => null);
  return NextResponse.json({ series: w?.series ?? null, number: w?.number ?? null });
}
