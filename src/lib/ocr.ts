/**
 * Lecture du texte d'une photo de page, sur l'appareil (rien n'est envoyé à un serveur).
 *
 * Une photo prise à plat au-dessus d'un livre est souvent enregistrée couchée ou à l'envers : le lecteur
 * renvoie alors une bouillie de lettres. On redresse donc la photo, on essaie les autres sens si la lecture
 * est mauvaise, et on préfère ne rien rendre plutôt qu'un texte illisible.
 */

/** Côté le plus long de l'image lue : au-delà, c'est plus lent sans être plus juste. */
const FULL_SIDE = 2000;
/** Petite version pour trouver le bon sens de la page. */
const PROBE_SIDE = 1200;
/** Confiance (0 à 100) à partir de laquelle la lecture est jugée bonne du premier coup. */
const GOOD = 75;
/** En dessous, le texte n'est pas exploitable. */
const MIN_PAGE = 55;
/** Lignes parasites (bord de page, ombre, table) écartées. */
const MIN_LINE = 45;

type OcrLine = { text: string; confidence: number };
type OcrData = { text: string; confidence: number; blocks: { paragraphs: { lines: OcrLine[] }[] }[] | null };

/** Remet en forme le texte lu : coupures de mots, retours à la ligne au milieu des phrases. */
function tidy(raw: string): string {
  return raw
    .replace(/-\n(?=\p{Ll})/gu, "")
    .replace(/\n{2,}/g, "\u0000")
    .replace(/\n/g, " ")
    .replace(/\u0000/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function keepGoodLines(data: OcrData): string {
  if (!data.blocks) return data.text;
  return data.blocks
    .flatMap((b) => b.paragraphs)
    .map((p) => p.lines.filter((l) => l.confidence >= MIN_LINE && /\p{L}{2}/u.test(l.text)).map((l) => l.text.trim()).join("\n"))
    .filter(Boolean)
    .join("\n\n");
}

/** Le navigateur applique lui-même le sens enregistré dans la photo quand il la dessine. */
async function loadPhoto(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function draw(img: HTMLImageElement, side: number, angle: number): HTMLCanvasElement {
  const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * scale);
  const h = Math.round(img.naturalHeight * scale);
  const turned = angle % 180 !== 0;
  const canvas = document.createElement("canvas");
  canvas.width = turned ? h : w;
  canvas.height = turned ? w : h;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((angle * Math.PI) / 180);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  return canvas;
}

/** Texte lu sur la photo, ou chaîne vide si la page n'est pas lisible. */
export async function readPhoto(file: File, onProgress: (p: number) => void): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  let report: (p: number) => void = onProgress;
  const img = await loadPhoto(file);
  const worker = await createWorker("fra", 1, {
    logger: (m: { status: string; progress: number }) => { if (m.status === "recognizing text") report(m.progress); },
  });
  const read = async (side: number, angle: number) =>
    (await worker.recognize(draw(img, side, angle), {}, { text: true, blocks: true })).data as unknown as OcrData;
  try {
    let best = await read(FULL_SIDE, 0);
    if (best.confidence < GOOD) {
      report = () => {};
      let angle = 0;
      let top = best.confidence;
      for (const a of [90, 270, 180]) {
        const probe = await read(PROBE_SIDE, a);
        if (probe.confidence > top) { top = probe.confidence; angle = a; }
        if (top >= GOOD) break;
      }
      if (angle) {
        const turned = await read(FULL_SIDE, angle);
        if (turned.confidence > best.confidence) best = turned;
      }
    }
    return best.confidence < MIN_PAGE ? "" : tidy(keepGoodLines(best));
  } finally {
    await worker.terminate();
  }
}
