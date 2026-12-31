import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

/**
 * Copie une couverture externe (Google Books, Amazon, Open Library...) dans notre propre stockage :
 * elle se charge ensuite depuis Supabase, réduite et légère, au lieu d'un site tiers lent ou capricieux.
 * Renvoie l'adresse de la copie, ou null si la copie échoue (l'adresse d'origine reste alors utilisée).
 */
const BUCKET = "book-covers";
const WIDTH = 480;

let admin: ReturnType<typeof createClient> | null = null;
let bucketReady = false;

function client() {
  if (!admin) {
    admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  }
  return admin;
}

async function ensureBucket() {
  if (bucketReady) return;
  const { data } = await client().storage.listBuckets();
  if (!data?.some((b) => b.name === BUCKET)) {
    await client().storage.createBucket(BUCKET, { public: true, fileSizeLimit: 2 * 1024 * 1024, allowedMimeTypes: ["image/webp"] });
  }
  bucketReady = true;
}

export function isMirrored(url: string | null | undefined): boolean {
  return !!url && url.includes(`/storage/v1/object/public/${BUCKET}/`);
}

export async function mirrorCover(url: string | null | undefined, fixedPath?: string): Promise<string | null> {
  if (!url || !/^https?:\/\//i.test(url) || isMirrored(url)) return null;
  try {
    await ensureBucket();
    const path = fixedPath ?? `${createHash("sha1").update(url).digest("hex")}.webp`;

    // MangaDex refuse (403) les agents qui se font passer pour un navigateur : on s'y présente tel quel
    const ua = /(^|\.)mangadex\.org$/i.test(new URL(url).hostname) ? "Swena/1.0 (miroir de couvertures)" : "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36";
    const res = await fetch(url, {
      headers: { "User-Agent": ua, Accept: "image/*" },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 800 || buf.length > 12 * 1024 * 1024) return null;
    return await storeCover(buf, path);
  } catch {
    return null;
  }
}

/** Range une image de couverture dans notre stockage, réduite et légère. Renvoie son adresse, ou null. */
export async function storeCover(buf: Buffer, path: string): Promise<string | null> {
  try {
    await ensureBucket();
    const img = sharp(buf);
    const meta = await img.metadata();
    // Les espaces réservés (image 1x1, « pas de couverture ») ne valent pas la peine d'être gardés
    if (!meta.width || !meta.height || meta.width < 60 || meta.height < 80) return null;
    const out = await img.resize({ width: WIDTH, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
    const { error } = await client().storage.from(BUCKET).upload(path, out, { contentType: "image/webp", upsert: true, cacheControl: "31536000" });
    if (error) return null;
    return client().storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  } catch {
    return null;
  }
}

/** Couvertures de tomes déjà copiées pour une série MangaDex : { numéro de tome: adresse }. */
export async function listVolumeCovers(mangadexId: string): Promise<Record<number, string>> {
  await ensureBucket();
  const out: Record<number, string> = {};
  const { data } = await client().storage.from(BUCKET).list(`volumes/${mangadexId}`, { limit: 1000 });
  for (const f of data ?? []) {
    const n = Number(f.name.replace(/\.webp$/, ""));
    if (Number.isFinite(n)) out[n] = client().storage.from(BUCKET).getPublicUrl(`volumes/${mangadexId}/${f.name}`).data.publicUrl;
  }
  return out;
}

export function volumeCoverPath(mangadexId: string, volume: number): string {
  return `volumes/${mangadexId}/${volume}.webp`;
}
