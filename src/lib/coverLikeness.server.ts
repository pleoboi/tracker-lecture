import sharp from "sharp";

/**
 * Ressemblance entre la photo d'un livre et une couverture trouvée sur le web, de 0 à 1.
 * On compare la disposition des couleurs sur une petite image : la lumière de la photo n'a presque pas d'effet,
 * et on essaie plusieurs cadrages car la photo n'est jamais coupée exactement au bord du livre.
 */
const W = 24, H = 36;
type Layout = Float32Array;

async function layout(image: sharp.Sharp): Promise<Layout | null> {
  const { data } = await image.resize(W, H, { fit: "fill" }).blur(0.8).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const out = new Float32Array(W * H * 3);
  let energy = 0;
  for (let c = 0; c < 3; c++) {
    let mean = 0;
    for (let i = 0; i < W * H; i++) mean += data[i * 3 + c];
    mean /= W * H;
    for (let i = 0; i < W * H; i++) { const v = data[i * 3 + c] - mean; out[i * 3 + c] = v; energy += v * v; }
  }
  if (energy < W * H * 3 * 9) return null; // image unie : rien à comparer
  const norm = Math.sqrt(energy);
  for (let i = 0; i < out.length; i++) out[i] /= norm;
  return out;
}

/** La photo, vue avec plusieurs cadrages. */
export async function photoLayouts(photo: Buffer): Promise<Layout[]> {
  const base = await sharp(photo).rotate().resize(240, 360, { fit: "fill" }).removeAlpha().png().toBuffer();
  const crops: Promise<Layout | null>[] = [];
  for (const sw of [1, 0.93, 0.86, 0.79]) for (const sh of [1, 0.93, 0.86, 0.79]) {
    if (Math.abs(sw - sh) > 0.1) continue;
    const w = Math.round(240 * sw), h = Math.round(360 * sh);
    for (const fx of sw === 1 ? [0] : [0, 0.5, 1]) for (const fy of sh === 1 ? [0] : [0, 0.5, 1]) {
      crops.push(layout(sharp(base).extract({ left: Math.round((240 - w) * fx), top: Math.round((360 - h) * fy), width: w, height: h })));
    }
  }
  return (await Promise.all(crops)).filter((x): x is Layout => !!x);
}

export async function likeness(photo: Layout[], cover: Buffer): Promise<number> {
  const c = await layout(sharp(cover));
  if (!c) return 0;
  let best = 0;
  for (const p of photo) { let s = 0; for (let i = 0; i < c.length; i++) s += p[i] * c[i]; if (s > best) best = s; }
  return best;
}
