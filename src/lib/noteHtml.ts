// Notes de session / de log : texte simple (anciennes notes) ou HTML de l'éditeur (texte, images, GIF).

export const isHtmlNote = (n: string | null | undefined): boolean => !!n && n.trimStart().startsWith("<");

/** Texte seul d'une note (pour les aperçus sur une ligne). */
export function noteText(n: string | null | undefined): string {
  if (!n) return "";
  if (!isHtmlNote(n)) return n;
  return n
    .replace(/<\/(p|li|div)>/gi, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** Première image (photo ou GIF) d'une note HTML. */
export function noteFirstImage(n: string | null | undefined): string | null {
  if (!isHtmlNote(n)) return null;
  const m = (n as string).match(/<img[^>]+src=["']([^"']+)["']/i);
  return m ? m[1].replace(/&amp;/g, "&") : null;
}

/** Note en HTML (une ancienne note texte devient des paragraphes). */
export function noteToHtml(n: string): string {
  if (isHtmlNote(n)) return n;
  const esc = n.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return esc.split(/\n+/).map((l) => `<p>${l}</p>`).join("");
}
