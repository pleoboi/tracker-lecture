/** Lien d'invitation personnel : page qui présente Swena, puis inscription et installation. */
export function inviteUrl(userId: string, universe?: "books" | "manga"): string {
  return `${window.location.origin}/rejoindre?ref=${userId}${universe ? `&univers=${universe === "manga" ? "manga" : "livres"}` : ""}`;
}
