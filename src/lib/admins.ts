/**
 * Comptes qui ont accès à Swena Admin : le compte principal (NEXT_PUBLIC_ADMIN_EMAIL)
 * et les co-admins, désignés par l'identifiant de leur compte (jamais par leur email : ce code est public).
 * Pour retirer un accès : supprimer sa ligne puis redéployer.
 */
export const CO_ADMIN_IDS: string[] = [
  "15712cf8-5d45-4257-8f80-30bc3a596e56", // Reyan
];

/** À n'utiliser côté serveur qu'avec un utilisateur validé par Supabase (auth.getUser). */
export function isAdminUser(user: { id: string; email?: string | null } | null | undefined): boolean {
  if (!user) return false;
  const main = process.env.NEXT_PUBLIC_ADMIN_EMAIL ?? "";
  return (!!main && user.email === main) || CO_ADMIN_IDS.includes(user.id);
}
