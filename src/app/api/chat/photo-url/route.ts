import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const BUCKET = "chat-photos";
const PATH = /^([0-9a-f-]{36})\/[0-9]+-[0-9a-f]+\.jpg$/;

// Adresse temporaire (1 h) d'une photo de messagerie, uniquement pour l'auteur et le destinataire
// d'un message qui porte cette photo. Tout autre demandeur reçoit « introuvable ».
export async function GET(req: NextRequest) {
  const token = (req.headers.get("authorization") ?? "").replace("Bearer ", "");
  if (!token) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return NextResponse.json({ error: "Indisponible" }, { status: 503 });

  const anon = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  const { data: { user }, error: authErr } = await anon.auth.getUser(token);
  if (authErr || !user) return NextResponse.json({ error: "Session expirée" }, { status: 401 });

  const path = req.nextUrl.searchParams.get("path") ?? "";
  const m = path.match(PATH);
  if (!m) return NextResponse.json({ error: "Introuvable" }, { status: 404 });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  // L'auteur de la photo y a toujours accès ; le destinataire seulement si un message la lui a envoyée.
  let allowed = m[1] === user.id;
  if (!allowed) {
    const { data } = await admin
      .from("direct_messages")
      .select("id")
      .eq("recipient_id", user.id)
      .eq("sender_id", m[1])
      .like("body", `⟦photo:${path}⟧%`)
      .limit(1);
    allowed = !!data?.length;
  }
  if (!allowed) return NextResponse.json({ error: "Introuvable" }, { status: 404 });

  const { data, error } = await admin.storage.from(BUCKET).createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) return NextResponse.json({ error: "Introuvable" }, { status: 404 });
  return NextResponse.json({ url: data.signedUrl });
}
