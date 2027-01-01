/**
 * Photo d'un écran du Wrapped (1080 × 1920).
 * Safari dessine souvent l'image avant d'avoir décodé les couvertures : elles sortaient vides. On lui donne donc des
 * images déjà chargées et réduites, puis on redessine jusqu'à ce que chacune soit vraiment à sa place.
 */
const RATIO = 3;
const W = 360;
const H = 640;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, ko) => { const im = new Image(); im.onload = () => ok(im); im.onerror = ko; im.src = src; });
}

function newCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return { c, x: c.getContext("2d", { willReadFrequently: true })! };
}

/** Image réduite à sa taille d'affichage, intégrée telle quelle dans la photo. */
function embed(im: HTMLImageElement, boxW: number, boxH: number, opaque: boolean) {
  const k = Math.min(1, Math.max((boxW * RATIO) / im.naturalWidth, (boxH * RATIO) / im.naturalHeight));
  const { c, x } = newCanvas(im.naturalWidth * k, im.naturalHeight * k);
  x.drawImage(im, 0, 0, c.width, c.height);
  return opaque ? c.toDataURL("image/jpeg", 0.9) : c.toDataURL("image/png");
}

/** Couleur moyenne d'un petit carré autour d'un point. */
function colour(x: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  const size = Math.max(1, Math.round(r * 2));
  const { data } = x.getImageData(Math.round(cx - r), Math.round(cy - r), size, size);
  const sum = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += data[i + k];
  return sum.map((v) => v / (data.length / 4));
}

/** Réglages des dessins (courbe, genres) que Safari perd en copiant l'écran : on les écrit sur chaque trait. */
const SVG_PROPS = ["fill", "fill-opacity", "stroke", "stroke-width", "stroke-dasharray", "stroke-dashoffset", "stroke-linecap", "stroke-linejoin", "stroke-opacity", "opacity", "font-size", "font-weight", "letter-spacing"];

type Check = { x: number; y: number; r: number; want: number[] };

export async function snapshot(el: HTMLElement, fontEmbedCSS: string): Promise<Blob> {
  const { toSvg } = await import("html-to-image");
  const undo: (() => void)[] = [];
  const checks: Check[] = [];
  const area = el.getBoundingClientRect();
  const scale = area.width / W;
  try {
    await Promise.all([...el.querySelectorAll<HTMLImageElement>("img")].map(async (img) => {
      const src = img.getAttribute("src");
      if (!src || !img.offsetWidth) return;
      const im = await load(src).catch(() => null);
      if (!im) return;
      const w = img.offsetWidth;
      const h = img.offsetHeight;
      const opaque = !img.classList.contains("wy-logo");
      const box = img.getBoundingClientRect();
      const data = embed(im, w, h, opaque);
      undo.push(() => img.setAttribute("src", src));
      img.setAttribute("src", data);
      await img.decode().catch(() => {});
      // Seules les images nettes, droites et bien visibles servent de contrôle
      const st = getComputedStyle(img);
      if (!opaque || st.filter !== "none" || st.opacity !== "1" || st.transform !== "none" || st.objectPosition !== "50% 50%") return;
      // Ce qu'on doit voir au centre : l'image recadrée comme à l'écran (object-fit: cover)
      const cover = Math.max(w / im.naturalWidth, h / im.naturalHeight);
      const { c, x } = newCanvas(w, h);
      x.drawImage(im, (w - im.naturalWidth * cover) / 2, (h - im.naturalHeight * cover) / 2, im.naturalWidth * cover, im.naturalHeight * cover);
      const r = Math.min(w, h) / 5;
      checks.push({ x: (box.left + box.width / 2 - area.left) / scale, y: (box.top + box.height / 2 - area.top) / scale, r, want: colour(x, c.width / 2, c.height / 2, r) });
    }));
    await Promise.all([...el.querySelectorAll<HTMLElement>(".wy-art")].map(async (art) => {
      const old = art.style.backgroundImage;
      const url = /url\(["']?([^"')]+)/.exec(old)?.[1];
      const im = url ? await load(url).catch(() => null) : null;
      if (!im) return;
      undo.push(() => { art.style.backgroundImage = old; });
      art.style.backgroundImage = `url(${embed(im, W, H, true)})`;
    }));

    for (const s of el.querySelectorAll<SVGElement>("svg *")) {
      const st = getComputedStyle(s);
      const old = s.getAttribute("style");
      const set = SVG_PROPS.map((p) => [p, st.getPropertyValue(p)] as const).filter(([, v]) => v);
      const had = set.map(([p]) => [p, s.getAttribute(p)] as const);
      for (const [p, v] of set) { s.setAttribute(p, v); s.style.setProperty(p, v); }
      undo.push(() => {
        for (const [p, v] of had) { if (v === null) s.removeAttribute(p); else s.setAttribute(p, v); }
        if (old === null) s.removeAttribute("style"); else s.setAttribute("style", old);
      });
    }

    const picture = await load(await toSvg(el, { width: W, height: H, fontEmbedCSS, backgroundColor: "#1C1720" }));
    await picture.decode().catch(() => {});
    const { c, x } = newCanvas(W * RATIO, H * RATIO);
    const draw = () => { x.fillStyle = "#1C1720"; x.fillRect(0, 0, c.width, c.height); x.drawImage(picture, 0, 0, c.width, c.height); };
    const missing = () => checks.filter((k) => colour(x, k.x * RATIO, k.y * RATIO, k.r * RATIO).some((v, i) => Math.abs(v - k.want[i]) > 24)).length;
    draw();
    for (let i = 0; i < 15 && (missing() > 0 || i < 2); i++) { await wait(120); draw(); }
    return await new Promise<Blob>((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("image vide"))), "image/png"));
  } finally {
    undo.forEach((f) => f());
  }
}
