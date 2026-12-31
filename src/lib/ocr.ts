/**
 * Lecture du texte d'une photo de page, sur l'appareil (rien n'est envoyé à un serveur).
 *
 * Une photo prise à plat au-dessus d'un livre est souvent enregistrée couchée ou à l'envers, et presque toujours
 * un peu de travers : quelques degrés suffisent pour que des lignes entières soient sautées. On redresse donc la
 * photo, on essaie les autres sens si la lecture est mauvaise, et on préfère ne rien rendre qu'un texte illisible.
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

/** Lettres bien lues à partir desquelles on s'arrête à la première lecture. */
const ENOUGH = 25;
/** Inclinaison maximale recherchée, en degrés. */
const MAX_TILT = 16;

type Box = { x0: number; y0: number; x1: number; y1: number };
type OcrWord = { text: string; confidence: number; bbox: Box };
type OcrLine = OcrWord & { words?: OcrWord[] };
type OcrData = { text: string; confidence: number; blocks: { bbox: Box; paragraphs: { lines: OcrLine[] }[] }[] | null };
type Read = { data: OcrData; angle: number; width: number; height: number; score: number };

/** Remet en forme le texte lu : coupures de mots, retours à la ligne au milieu des phrases. */
/** Un passage imprimé tout en capitales est rendu en écriture normale, avec une majuscule à chaque début de phrase. */
function withoutCapitals(paragraph: string): string {
  const upper = (paragraph.match(/\p{Lu}/gu) ?? []).length;
  const all = (paragraph.match(/\p{L}/gu) ?? []).length;
  if (all < 12 || upper < all * 0.8) return paragraph;
  return paragraph.toLocaleLowerCase("fr-FR").replace(/(^|[.!?…]["”»]?\s+)([^\p{L}\p{N}]*)(\p{L})/gu, (_, before, signs, letter) => before + signs + letter.toLocaleUpperCase("fr-FR"));
}

function tidy(raw: string): string {
  return raw
    .replace(/-\n(?=\p{Ll})/gu, "")
    // Un « paragraphe » qui s'arrête en pleine phrase est un simple retour à la ligne (texte centré, aligné à droite)
    .replace(/([^.!?…:»"\n])\n{2,}/gu, "$1\n")
    .replace(/\n{2,}/g, "\u0000")
    .replace(/\n/g, " ")
    .replace(/\u0000/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim()
    .split("\n\n")
    .map(withoutCapitals)
    .join("\n\n");
}

const linesOf = (b: { paragraphs: { lines: OcrLine[] }[] }) => b.paragraphs.flatMap((p) => p.lines);
const letters = (t: string) => (t.match(/\p{L}/gu) ?? []).length;

/**
 * Texte d'une ligne sans les taches lues comme des lettres à ses deux bouts (pli du livre, ombre, doigt) :
 * des signes isolés, ou un bout mal lu et séparé du texte par un grand vide.
 */
function cleanLine(l: OcrLine): string {
  const words = [...(l.words ?? [])];
  if (!words.length) return l.text.trim();
  const heights = words.map((w) => w.bbox.y1 - w.bbox.y0).sort((a, b) => a - b);
  const height = heights[Math.floor(heights.length / 2)];
  const stain = (w: OcrWord, gap: number) => {
    if (!/[\p{L}\p{N}]/u.test(w.text)) return !/^[«»"“”'’—–\-.…!?:;]+$/.test(w.text) || w.confidence < 40 || gap > 1.2 * height;
    return w.confidence < 60 && gap > 1.2 * height;
  };
  while (words.length > 1 && stain(words[0], words[1].bbox.x0 - words[0].bbox.x1)) words.shift();
  while (words.length > 1 && stain(words[words.length - 1], words[words.length - 1].bbox.x0 - words[words.length - 2].bbox.x1)) words.pop();
  return words.map((w) => w.text).join(" ").trim();
}

/** Nombre de lettres lues avec assurance : la confiance globale peut être haute alors que presque rien n'a été lu. */
function scoreOf(data: OcrData): number {
  if (!data.blocks) return data.confidence >= GOOD ? letters(data.text) : 0;
  return data.blocks.flatMap(linesOf).filter((l) => l.confidence >= 70).reduce((n, l) => n + letters(l.text), 0);
}

/** Enlève la page voisine : un bloc à côté du texte principal et coupé par le bord de la photo. */
function withoutNeighbour(r: Read, photo: { width: number; height: number }) {
  const blocks = (r.data.blocks ?? []).filter((b) => linesOf(b).some((l) => l.confidence >= MIN_LINE && letters(l.text) > 1));
  if (blocks.length < 2) return blocks;
  const area = (b: { bbox: Box }) => (b.bbox.x1 - b.bbox.x0) * (b.bbox.y1 - b.bbox.y0);
  const main = blocks.reduce((a, b) => (area(b) > area(a) ? b : a));
  const rad = (-r.angle * Math.PI) / 180;
  // Abscisse d'un point de l'image redressée, dans la photo d'origine (remise dans le bon sens)
  const quarter = Math.round(r.angle / 90) * 90;
  const tilt = rad + (quarter * Math.PI) / 180;
  const w = quarter % 180 ? photo.height : photo.width;
  const back = (x: number, y: number) => (x - r.width / 2) * Math.cos(tilt) - (y - r.height / 2) * Math.sin(tilt) + w / 2;
  return blocks.filter((b) => {
    if (b === main) return true;
    const overlap = Math.min(b.bbox.x1, main.bbox.x1) - Math.max(b.bbox.x0, main.bbox.x0);
    if (overlap > 0.3 * (b.bbox.x1 - b.bbox.x0)) return true;
    const mid = (b.bbox.y0 + b.bbox.y1) / 2;
    const cut = b.bbox.x1 <= main.bbox.x0 + 0.3 * (main.bbox.x1 - main.bbox.x0)
      ? Math.min(...linesOf(b).map((l) => back(l.bbox.x0, (l.bbox.y0 + l.bbox.y1) / 2)), back(b.bbox.x0, mid)) < w * 0.03
      : Math.max(...linesOf(b).map((l) => back(l.bbox.x1, (l.bbox.y0 + l.bbox.y1) / 2)), back(b.bbox.x1, mid)) > w * 0.97;
    return !cut;
  });
}

function keepGoodLines(r: Read, photo: { width: number; height: number }): string {
  if (!r.data.blocks) return r.data.text;
  return withoutNeighbour(r, photo)
    .flatMap((b) => b.paragraphs)
    .map((p) => p.lines.filter((l) => l.confidence >= MIN_LINE && /\p{L}{2}/u.test(l.text)).map(cleanLine).join("\n"))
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
  const rad = (angle * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * cos + h * sin);
  canvas.height = Math.round(w * sin + h * cos);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#888";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(rad);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  return canvas;
}

/**
 * De combien de degrés tourner la page pour que ses lignes soient horizontales. On garde les traits plus sombres que
 * leur entourage (l'encre) et on cherche l'angle où ils s'empilent le mieux en lignes séparées par des blancs.
 */
function findTilt(img: HTMLImageElement, quarter: number): number {
  const canvas = draw(img, 640, quarter);
  const { width: w, height: h } = canvas;
  const px = canvas.getContext("2d")!.getImageData(0, 0, w, h).data;
  // Somme cumulée : moyenne de l'entourage de chaque point en temps constant
  const sum = new Float64Array((w + 1) * (h + 1));
  const lum = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      lum[i] = 0.3 * px[i * 4] + 0.59 * px[i * 4 + 1] + 0.11 * px[i * 4 + 2];
      row += lum[i];
      sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row;
    }
  }
  const R = 12;
  const ink: number[] = [];
  for (let y = R; y < h - R; y++) for (let x = R; x < w - R; x++) {
    const x0 = x - R, x1 = x + R + 1, y0 = y - R, y1 = y + R + 1;
    const mean = (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
    // Encre : nettement plus sombre qu'un entourage clair (la table ou un tissu sombre ne comptent pas)
    if (mean > 90 && lum[y * w + x] < mean * 0.8) ink.push(x - w / 2, y - h / 2);
  }
  if (ink.length < 400) return 0;
  const size = Math.ceil(Math.hypot(w, h)) + 2;
  const quality = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    const s = Math.sin(rad), c = Math.cos(rad);
    const rows = new Float64Array(size);
    for (let i = 0; i < ink.length; i += 2) rows[Math.round(ink[i] * s + ink[i + 1] * c + size / 2)]++;
    let q = 0;
    for (let i = 1; i < size; i++) q += (rows[i] - rows[i - 1]) ** 2;
    return q;
  };
  let best = 0;
  let top = quality(0) * 1.05; // à peine mieux : on laisse la photo telle quelle
  for (let d = -MAX_TILT; d <= MAX_TILT; d++) { const q = quality(d); if (q > top) { top = q; best = d; } }
  return best;
}

/** Texte lu sur la photo, ou chaîne vide si la page n'est pas lisible. */
export async function readPhoto(file: File, onProgress: (p: number) => void): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  let report: (p: number) => void = onProgress;
  const img = await loadPhoto(file);
  const worker = await createWorker("fra", 1, {
    logger: (m: { status: string; progress: number }) => { if (m.status === "recognizing text") report(m.progress); },
  });
  const read = async (side: number, angle: number): Promise<Read> => {
    const canvas = draw(img, side, angle);
    const data = (await worker.recognize(canvas, {}, { text: true, blocks: true })).data as unknown as OcrData;
    return { data, angle, width: canvas.width, height: canvas.height, score: scoreOf(data) };
  };
  try {
    const tilt = findTilt(img, 0);
    let best = await read(FULL_SIDE, tilt);
    const good = (r: Read) => r.data.confidence >= GOOD && r.score >= ENOUGH;
    if (!good(best)) {
      report = () => {};
      let angle: number | null = null;
      let top = best.score;
      for (const a of [...(tilt ? [0] : []), 90, 270, 180]) {
        const probe = await read(PROBE_SIDE, a && a + findTilt(img, a));
        if (probe.score > top) { top = probe.score; angle = probe.angle; }
        if (good(probe)) break;
      }
      if (angle !== null) {
        const turned = await read(FULL_SIDE, angle);
        if (turned.score > best.score) best = turned;
      }
    }
    if (best.data.confidence < MIN_PAGE) return "";
    const scale = Math.min(1, FULL_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    return tidy(keepGoodLines(best, { width: img.naturalWidth * scale, height: img.naturalHeight * scale }));
  } finally {
    await worker.terminate();
  }
}
