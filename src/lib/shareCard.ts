// Sticker de partage « façon Letterboxd » : la couverture, l'avatar du membre,
// le titre, la note en étoiles et la signature Swena, sur fond transparent (PNG).
import { CLOUD, WORD } from "../components/SwenaLogo";

export type ShareCardInput = {
  title: string;
  author: string;
  coverUrl: string | null;
  /** 0 = pas de note (aucune étoile dessinée). Demi-étoiles acceptées. */
  rating: number;
  avatarUrl: string | null;
  name: string;
};


/** Les images externes passent par notre proxy : sans lui, le canvas serait « souillé » et inexportable. */
function sameOriginUrl(url: string) {
  if (url.startsWith("data:") || url.startsWith("blob:") || url.startsWith("/")) return url;
  try { if (new URL(url).origin === location.origin) return url; } catch { /* url relative */ }
  return `/api/image-proxy?url=${encodeURIComponent(url)}`;
}

function loadImage(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = sameOriginUrl(url);
  });
}

/** Couleur dominante (moyenne pondérée par la saturation) : donne le ton du fond. */
function dominantColor(img: HTMLImageElement | null): [number, number, number] {
  const fallback: [number, number, number] = [91, 63, 176];
  if (!img) return fallback;
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 24;
    const g = c.getContext("2d")!;
    g.drawImage(img, 0, 0, 24, 24);
    const d = g.getImageData(0, 0, 24, 24).data;
    let r = 0, gr = 0, b = 0, wsum = 0;
    for (let i = 0; i < d.length; i += 4) {
      const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
      const w = 0.15 + (mx - mn) / 255; // les couleurs vives comptent plus que les gris
      r += d[i] * w; gr += d[i + 1] * w; b += d[i + 2] * w; wsum += w;
    }
    return wsum ? [r / wsum, gr / wsum, b / wsum] : fallback;
  } catch { return fallback; }
}

const mix = (c: [number, number, number], k: number, to = 0) => `rgb(${c.map((v) => Math.round(v * k + to * (1 - k))).join(",")})`;

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function star(g: CanvasRenderingContext2D, cx: number, cy: number, R: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? R : R * 0.46;
    g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  g.closePath();
}

function wrap(g: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (g.measureText(t).width <= maxW || !cur) cur = t;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last.length > 1 && g.measureText(`${last}…`).width > maxW) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last}…`;
    return kept;
  }
  return lines;
}

/**
 * Sticker PNG à fond transparent (couverture, avatar, titre, note, signature) : une fois collé dans une story,
 * on le déplace et on l'agrandit où on veut. Le texte porte une ombre pour rester lisible sur n'importe quel fond.
 */
export async function renderShareCard(inp: ShareCardInput): Promise<{ blob: Blob; tone: string }> {
  const family = getComputedStyle(document.body).fontFamily || "sans-serif";
  try { await Promise.all([document.fonts.load(`700 40px ${family}`), document.fonts.load(`400 40px ${family}`)]); } catch { /* police système */ }

  const [cover, avatar] = await Promise.all([loadImage(inp.coverUrl), loadImage(inp.avatarUrl)]);
  const tone = dominantColor(cover);

  const W = 900, PAD = 70;
  const pw = 600, ph = 900, px = (W - pw) / 2;
  const ar = 84;
  const py = PAD + ar + 9; // l'avatar est à cheval sur le haut de la couverture

  // Mise en page : on mesure le texte avant de fixer la hauteur du canvas
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.font = `700 60px ${family}`;
  const lines = wrap(probe, inp.title, 800, 2);
  const titleY = py + ph + 105;
  const authorY = titleY + (lines.length - 1) * 72 + 66;
  const hasAuthor = !!inp.author;
  const starsY = (hasAuthor ? authorY + 46 : authorY - 6) + 50;
  const logoY = (inp.rating > 0 ? starsY + 36 : starsY - 40) + 70;
  const H = logoY + 90 + PAD;

  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const shadow = (blur: number, dy = 0, a = 0.55) => { g.shadowColor = `rgba(0,0,0,${a})`; g.shadowBlur = blur; g.shadowOffsetY = dy; };
  const noShadow = () => { g.shadowColor = "transparent"; g.shadowBlur = 0; g.shadowOffsetY = 0; };

  // Couverture
  g.save();
  shadow(50, 22);
  roundRect(g, px, py, pw, ph, 26); g.fillStyle = "#1a1822"; g.fill();
  g.restore();
  g.save();
  roundRect(g, px, py, pw, ph, 26); g.clip();
  if (cover) {
    const k = Math.max(pw / cover.width, ph / cover.height); // « cover » : on remplit le cadre en recadrant
    g.drawImage(cover, px + (pw - cover.width * k) / 2, py + (ph - cover.height * k) / 2, cover.width * k, cover.height * k);
  } else {
    const f = g.createLinearGradient(px, py, px + pw, py + ph);
    f.addColorStop(0, "#7a4fe0"); f.addColorStop(1, "#3b2a86");
    g.fillStyle = f; g.fillRect(px, py, pw, ph);
    g.fillStyle = "#fff"; g.textAlign = "center"; g.font = `700 54px ${family}`;
    wrap(g, inp.title, pw - 100, 5).forEach((l, i) => g.fillText(l, W / 2, py + 330 + i * 70));
  }
  g.restore();
  g.save(); roundRect(g, px, py, pw, ph, 26); g.lineWidth = 3; g.strokeStyle = "rgba(255,255,255,0.16)"; g.stroke(); g.restore();

  // Avatar
  const ax = W / 2, ay = py;
  g.save();
  shadow(18, 6, 0.4);
  g.beginPath(); g.arc(ax, ay, ar + 9, 0, Math.PI * 2); g.fillStyle = "#fff"; g.fill();
  g.restore();
  g.save();
  g.beginPath(); g.arc(ax, ay, ar, 0, Math.PI * 2); g.clip();
  if (avatar) {
    const k = Math.max((ar * 2) / avatar.width, (ar * 2) / avatar.height);
    g.drawImage(avatar, ax - (avatar.width * k) / 2, ay - (avatar.height * k) / 2, avatar.width * k, avatar.height * k);
  } else {
    g.fillStyle = "#723fd1"; g.fillRect(ax - ar, ay - ar, ar * 2, ar * 2);
    g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `700 80px ${family}`;
    g.fillText((inp.name.trim()[0] ?? "S").toUpperCase(), ax, ay + 4);
  }
  g.restore();

  // Titre, auteur, note
  g.textAlign = "center"; g.textBaseline = "alphabetic";
  g.save();
  shadow(16, 3, 0.7);
  g.fillStyle = "#fff"; g.font = `700 60px ${family}`;
  lines.forEach((l, i) => g.fillText(l, W / 2, titleY + i * 72));
  if (hasAuthor) {
    g.fillStyle = "rgba(255,255,255,0.82)"; g.font = `400 36px ${family}`;
    g.fillText(inp.author, W / 2, authorY);
  }
  if (inp.rating > 0) {
    const R = 36, gap = 20, n = Math.ceil(Math.min(5, inp.rating));
    const total = n * R * 2 + (n - 1) * gap;
    let sx = W / 2 - total / 2 + R;
    for (let i = 0; i < n; i++) {
      const full = inp.rating >= i + 1;
      g.save();
      star(g, sx, starsY, R); g.clip();
      g.fillStyle = "#e9b949";
      g.fillRect(sx - R, starsY - R, full ? R * 2 : R, R * 2);
      g.restore();
      sx += R * 2 + gap;
    }
  }

  // Signature : même lockup que l'en-tête de l'app (nuage et mot blancs, même ligne de base)
  const k = 1.35;
  const lw = 251 * k;
  const lx = W / 2 - lw / 2;
  g.save(); g.translate(lx, logoY); g.scale(k, k);
  g.save(); g.scale(0.5, 0.5); g.fillStyle = "#fff"; CLOUD.forEach((d) => g.fill(new Path2D(d))); g.restore();
  g.save(); g.translate(106, 9.4); g.fillStyle = "#fff"; WORD.forEach((d) => g.fill(new Path2D(d))); g.restore();
  g.restore();
  g.restore();
  noShadow();

  const blob = await new Promise<Blob>((resolve, reject) => c.toBlob((bl) => (bl ? resolve(bl) : reject(new Error("Image impossible à créer"))), "image/png"));
  return { blob, tone: mix(tone, 0.5, 12) };
}

/**
 * Copie le sticker dans le presse-papiers puis ouvre l'appareil photo des stories d'Instagram : dans la story,
 * on touche l'écran puis « Coller » pour poser le sticker, qu'on déplace et agrandit. (Instagram ne laisse
 * à une page web aucun moyen de lui passer l'image directement : c'est réservé aux applications natives.)
 */
export async function openInstagramStory(blob: Blob): Promise<"opened" | "copy-failed"> {
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
  } catch {
    return "copy-failed";
  }
  window.location.href = "instagram://story-camera";
  return "opened";
}

/** Menu de partage du téléphone (Instagram, WhatsApp, Messages…) avec l'image ; sinon, téléchargement. */
export async function shareImage(blob: Blob, fileName: string, text: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], fileName, { type: "image/png" });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text });
      return "shared";
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return "downloaded";
}
