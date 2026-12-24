// Contrôle de la résolution d'une image avant de l'accepter comme photo de couverture.
export async function imageSize(file: File): Promise<{ w: number; h: number } | null> {
  try {
    const bmp = await createImageBitmap(file);
    const s = { w: bmp.width, h: bmp.height };
    bmp.close();
    return s;
  } catch {
    return null;
  }
}

/** Renvoie un message d'erreur si l'image est trop petite, sinon null (une image illisible est laissée aux contrôles existants). */
export async function tooSmall(file: File, minW: number, minH: number): Promise<string | null> {
  const s = await imageSize(file);
  if (!s) return null;
  if (s.w >= minW && s.h >= minH) return null;
  return `Image trop petite (${s.w} × ${s.h} px) : choisis-en une d'au moins ${minW} × ${minH} px pour qu'elle reste nette.`;
}

/** Tailles minimales des photos de couverture. */
export const MIN_BANNER = { w: 1000, h: 350 };
export const MIN_CLUB_COVER = { w: 800, h: 450 };
