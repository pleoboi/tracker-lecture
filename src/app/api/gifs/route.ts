import { NextRequest, NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase-server";

export const dynamic = "force-dynamic";

/**
 * GET ?type=gifs|stickers&q=…&offset=0 : tendances (sans q) ou recherche Giphy, pour la messagerie.
 * La clé GIPHY_API_KEY reste côté serveur ; réservé aux membres connectés.
 */
export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connecte-toi." }, { status: 401 });
  const key = process.env.GIPHY_API_KEY;
  if (!key) return NextResponse.json({ error: "unconfigured" }, { status: 503 });

  const sp = req.nextUrl.searchParams;
  const kind = sp.get("type") === "stickers" ? "stickers" : "gifs";
  const q = (sp.get("q") ?? "").trim().slice(0, 60);
  const offset = Math.max(0, Math.min(Number(sp.get("offset") ?? 0) || 0, 500));
  const url = new URL(`https://api.giphy.com/v1/${kind}/${q ? "search" : "trending"}`);
  url.searchParams.set("api_key", key);
  url.searchParams.set("limit", "24");
  url.searchParams.set("offset", String(offset));
  url.searchParams.set("rating", "pg-13");
  url.searchParams.set("bundle", "messaging_non_clips");
  if (q) { url.searchParams.set("q", q); url.searchParams.set("lang", "fr"); }

  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000), next: { revalidate: 300 } });
    if (!r.ok) return NextResponse.json({ error: "Giphy indisponible." }, { status: 502 });
    const j = (await r.json()) as { data?: { id: string; title?: string; images?: Record<string, { url?: string; width?: string; height?: string }> }[] };
    const items = (j.data ?? []).flatMap((g) => {
      const small = g.images?.fixed_width_small ?? g.images?.fixed_width;
      const full = g.images?.fixed_height ?? g.images?.fixed_width;
      if (!small?.url || !full?.url) return [];
      return [{ id: g.id, title: g.title ?? "", preview: small.url, url: full.url, w: Number(full.width) || 200, h: Number(full.height) || 200 }];
    });
    return NextResponse.json({ items });
  } catch {
    return NextResponse.json({ error: "Giphy ne répond pas." }, { status: 502 });
  }
}
