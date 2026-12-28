import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import crypto from "node:crypto";

export const dynamic = "force-dynamic";

// Photos de la messagerie : stockées dans un espace PRIVÉ (jamais d'adresse publique).
// Chaque photo est rangée sous l'identifiant de son auteur ; seules les deux personnes de la
// conversation reçoivent une adresse temporaire (voir photo-url).
const BUCKET = "chat-photos";
const MAX_BYTES = 6 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const token = (req.headers.get("authorization") ?? "").replace("Bearer ", "");
  if (!token) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return NextResponse.json({ error: "Envoi de photos indisponible" }, { status: 503 });

  const anon = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  const { data: { user }, error: authErr } = await anon.auth.getUser(token);
  if (authErr || !user) return NextResponse.json({ error: "Session expirée" }, { status: 401 });

  const form = await req.formData();
  const file = form.get("file") as File | null;
  if (!file) return NextResponse.json({ error: "Photo manquante" }, { status: 400 });
  if (file.type !== "image/jpeg") return NextResponse.json({ error: "Format non supporté" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Photo trop lourde" }, { status: 400 });

  const buffer = Buffer.from(await file.arrayBuffer());
  // Une vraie photo JPEG commence par FF D8
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    return NextResponse.json({ error: "Photo illisible" }, { status: 400 });
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: buckets } = await admin.storage.listBuckets();
  if (!buckets?.some((b) => b.name === BUCKET)) {
    const { error } = await admin.storage.createBucket(BUCKET, { public: false, fileSizeLimit: MAX_BYTES, allowedMimeTypes: ["image/jpeg"] });
    if (error && !/already exists/i.test(error.message)) return NextResponse.json({ error: "Espace photos indisponible" }, { status: 500 });
  }

  const path = `${user.id}/${Date.now()}-${crypto.randomBytes(4).toString("hex")}.jpg`;
  const { error: upErr } = await admin.storage.from(BUCKET).upload(path, buffer, { contentType: "image/jpeg", upsert: false, cacheControl: "31536000" });
  if (upErr) return NextResponse.json({ error: "La photo n'est pas partie, réessaie." }, { status: 500 });

  return NextResponse.json({ path });
}
