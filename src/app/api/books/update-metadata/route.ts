import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const ADMIN_EMAIL = process.env.NEXT_PUBLIC_ADMIN_EMAIL;

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization") ?? "";
  const token = authHeader.replace("Bearer ", "").trim();

  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Vérifie l'identité de l'appelant via son JWT
  const userClient = createClient(SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: { user } } = await userClient.auth.getUser();

  if (!user || user.email !== ADMIN_EMAIL) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { title, author, seriesNumber, update } = await req.json() as {
    title: string;
    author?: string | null;
    /** Numéro de tome de la fiche modifiée (avant modification) : null si ce n'est pas un tome. */
    seriesNumber?: number | null;
    update: Record<string, unknown>;
  };

  if (!title || !update) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  // Service role → bypass RLS → mise à jour de toutes les copies DU MÊME LIVRE :
  // même titre, même auteur et même numéro de tome. Deux tomes peuvent porter le même
  // titre (« Des origines à la chute », tomes 1 et 2) : sans le numéro, corriger l'un
  // écrasait l'autre.
  const adminClient = createClient(SUPABASE_URL, SERVICE_KEY);
  const escaped = title.replace(/[%_]/g, "\\$&");
  let q = adminClient.from("books").update(update).ilike("title", escaped);
  // Nom de famille tel qu'écrit (accents compris) : « William L. Shirer » → « Shirer »
  const surname = (author ?? "").trim().split(/\s+/).filter((w) => w.length > 2).pop();
  if (surname) q = q.ilike("author", `%${surname.replace(/[%_]/g, "\\$&")}%`);
  if (seriesNumber != null) q = q.eq("series_number", seriesNumber);
  else if (seriesNumber === null) q = q.is("series_number", null);
  const { error } = await q;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
