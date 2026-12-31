import { NextRequest, NextResponse } from "next/server";
import { adminSupabase } from "../../../../lib/push.server";
import { storeCover } from "../../../../lib/coverMirror.server";
import { likeness, photoLayouts } from "../../../../lib/coverLikeness.server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_BYTES = 4 * 1024 * 1024;
/** Sites d'où viennent les couvertures proposées : on ne télécharge rien d'ailleurs. */
const HOSTS = [/^books\.google\.[a-z.]{2,6}$/, /^books\.googleusercontent\.com$/, /^is\d-ssl\.mzstatic\.com$/, /^covers\.openlibrary\.org$/];

function allowed(raw: unknown): string | null {
  try {
    const u = new URL(String(raw));
    return u.protocol === "https:" && HOSTS.some((h) => h.test(u.hostname)) ? u.href : null;
  } catch { return null; }
}

async function download(url: string): Promise<Buffer | null> {
  try {
    const res = await fetch(url, { headers: { Accept: "image/*" }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 800 && buf.length < 6 * 1024 * 1024 ? buf : null;
  } catch { return null; }
}

/**
 * Photo de la couverture d'un livre (déjà recadrée).
 * - avec `urls` : renvoie la ressemblance de chacune de ces couvertures avec la photo, la meilleure d'abord ;
 * - avec `save` : garde la photo elle-même comme couverture et renvoie son adresse.
 */
export async function POST(req: NextRequest) {
  const token = (req.headers.get("authorization") ?? "").replace("Bearer ", "");
  const { data: { user } } = token ? await adminSupabase.auth.getUser(token) : { data: { user: null } };
  if (!user) return NextResponse.json({ error: "Non connecté" }, { status: 401 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("photo");
  if (!(file instanceof File) || file.size > MAX_BYTES) return NextResponse.json({ error: "Photo manquante ou trop lourde" }, { status: 400 });
  const photo = Buffer.from(await file.arrayBuffer());

  try {
    if (form!.get("save")) {
      const url = await storeCover(photo, `photos/${user.id}/${Date.now()}.webp`);
      return url ? NextResponse.json({ url }) : NextResponse.json({ error: "Envoi impossible" }, { status: 502 });
    }
    const list = JSON.parse(String(form!.get("urls") ?? "[]"));
    const urls = [...new Set((Array.isArray(list) ? list : []).map(allowed).filter((u): u is string => !!u))].slice(0, 45);
    const layouts = await photoLayouts(photo);
    const scored = await Promise.all(urls.map(async (url) => {
      const buf = await download(url);
      return { url, score: buf ? await likeness(layouts, buf).catch(() => 0) : 0 };
    }));
    return NextResponse.json({ matches: scored.sort((a, b) => b.score - a.score) });
  } catch {
    return NextResponse.json({ error: "Photo illisible" }, { status: 400 });
  }
}
