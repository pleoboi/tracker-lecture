import { adminSupabase, sendPushToUser } from "./push.server";
import { CO_ADMIN_IDS } from "./admins";

let cachedAdminId: string | null = null;

/** Identifiant du compte admin principal (celui de NEXT_PUBLIC_ADMIN_EMAIL), mis en cache pour la durée de l'instance. */
async function adminUserId(): Promise<string | null> {
  if (cachedAdminId) return cachedAdminId;
  const email = (process.env.NEXT_PUBLIC_ADMIN_EMAIL ?? "").trim().toLowerCase();
  if (!email) return null;
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await adminSupabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error || !data?.users?.length) return null;
    const hit = data.users.find((u) => (u.email ?? "").toLowerCase() === email);
    if (hit) { cachedAdminId = hit.id; return hit.id; }
    if (data.users.length < 200) return null;
  }
  return null;
}

/** Notification push à tous les admins (appli Swena Admin) : jamais bloquante, jamais filtrée par les préférences. */
export async function notifyAdmin(payload: { title: string; body: string; url: string }): Promise<void> {
  try {
    const main = await adminUserId();
    const ids = [...new Set([...(main ? [main] : []), ...CO_ADMIN_IDS])];
    // Un envoi raté pour l'un n'empêche pas les autres
    const results = await Promise.allSettled(ids.map((id) => sendPushToUser(id, payload)));
    for (const r of results) if (r.status === "rejected") console.error("[notifyAdmin]", (r.reason as Error)?.message);
  } catch (e) {
    console.error("[notifyAdmin]", (e as Error).message);
  }
}
