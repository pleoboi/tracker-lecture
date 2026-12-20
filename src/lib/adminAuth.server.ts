import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const ADMIN_EMAIL = process.env.NEXT_PUBLIC_ADMIN_EMAIL ?? "";

/**
 * Vérifie côté serveur que l'appel vient bien du compte admin : le jeton de session
 * (en-tête Authorization) est validé par Supabase, puis l'email comparé à l'admin.
 * Ne jamais se fier à un email envoyé dans le corps de la requête.
 */
export async function requireAdmin(
  req: NextRequest
): Promise<{ user: User; db: SupabaseClient } | { error: NextResponse }> {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token || !ADMIN_EMAIL) return { error: NextResponse.json({ error: "Accès refusé" }, { status: 403 }) };
  const anon = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
  const { data } = await anon.auth.getUser(token);
  const user = data.user;
  if (!user || user.email !== ADMIN_EMAIL) {
    return { error: NextResponse.json({ error: "Accès refusé" }, { status: 403 }) };
  }
  const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  return { user, db };
}

/** Lit toutes les lignes d'une requête par pages de 1000 (limite de l'API). */
export async function fetchAllRows<T>(build: (from: number, to: number) => PromiseLike<{ data: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < 50_000; from += 1000) {
    const data = (await build(from, from + 999)).data as T[] | null;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export async function listAuthUsers(db: SupabaseClient) {
  const users: { id: string; created_at: string; last_sign_in_at?: string | null }[] = [];
  for (let page = 1; page < 20; page++) {
    const { data } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    users.push(...(data?.users ?? []));
    if (!data || data.users.length < 1000) break;
  }
  return users;
}
