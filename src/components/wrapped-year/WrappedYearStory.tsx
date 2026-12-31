"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { WrappedYearData } from "../../lib/wrappedYear";
import { buildSlides, nb, slideImages } from "./slides";
import "./wrapped-year.css";

const SECONDS = 7;
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

/** Poppins glissée dans l'image partagée : sans ça, elle sort avec la police du téléphone. */
let fontCss: Promise<string> | null = null;
function loadFonts(el: HTMLElement): Promise<string> {
  const family = getComputedStyle(el).fontFamily.split(",")[0].replace(/["']/g, "").trim();
  fontCss ??= (async () => {
    const jobs: Promise<string>[] = [];
    for (const sheet of [...document.styleSheets]) {
      let rules: CSSRule[] = [];
      try { rules = [...sheet.cssRules]; } catch { continue; }
      for (const r of rules) {
        if (!(r instanceof CSSFontFaceRule)) continue;
        const s = r.style;
        if (s.getPropertyValue("font-family").replace(/["']/g, "").trim() !== family || s.getPropertyValue("font-style") === "italic" || Number(s.getPropertyValue("font-weight")) < 500) continue;
        const src = /url\(["']?([^"')]+)/.exec(s.getPropertyValue("src"))?.[1];
        if (!src) continue;
        jobs.push((async () => {
          const blob = await (await fetch(new URL(src, sheet.href ?? location.href))).blob();
          const url = await new Promise<string>((ok) => { const f = new FileReader(); f.onload = () => ok(f.result as string); f.readAsDataURL(blob); });
          return `@font-face{font-family:"${family}";font-weight:${s.getPropertyValue("font-weight")};src:url(${url}) format("woff2")}`;
        })());
      }
    }
    return (await Promise.all(jobs)).join("");
  })().catch((e) => { fontCss = null; throw e; });
  return fontCss;
}

/** La scène de 360 px de large, agrandie pour remplir l'écran (ou centrée, sur ordinateur). */
function useStage() {
  const [stage, setStage] = useState({ scale: 1, height: 640, full: true });
  useEffect(() => {
    const fit = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const full = w <= 600 && w / h < 0.72;
      const scale = full ? Math.min(w / 360, h / 600) : (h * 0.94) / 660;
      setStage({ scale, height: full ? h / scale : 660, full });
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return stage;
}

function Frame({ children, stage, phoneRef, className = "", ...rest }: { children: React.ReactNode; stage: ReturnType<typeof useStage>; phoneRef?: React.Ref<HTMLDivElement> } & React.HTMLAttributes<HTMLDivElement>) {
  const { scale, height, full } = stage;
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Wrapped de l'année" data-no-pull className="fixed inset-0 z-[95] flex items-center justify-center overflow-hidden bg-[#0f0b14]">
      <div style={{ width: 360 * scale, height: height * scale, overflow: "hidden", borderRadius: full ? 0 : 30, flex: "none" }}>
        <div ref={phoneRef} className={`wy ${className}`} style={{ height, transform: `scale(${scale})` }} {...rest}>{children}</div>
      </div>
    </div>,
    document.body
  );
}

export function WrappedYearNotice({ title, text, progress, onClose }: { title: string; text: string; progress?: number; onClose?: () => void }) {
  const stage = useStage();
  return (
    <Frame stage={stage}>
      <div className="wy-load">
        <div className="big">{title}</div>
        <p>{text}</p>
        {progress !== undefined && <div className="wy-lbar"><i style={{ width: `${progress}%` }} /></div>}
        {onClose && <button type="button" className="wy-btn" style={{ flex: "none", padding: "13px 28px" }} onClick={onClose}>Retour à Swena</button>}
      </div>
    </Frame>
  );
}

export default function WrappedYearStory({ data, onClose }: { data: WrappedYearData; onClose: () => void }) {
  const stage = useStage();
  const phone = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(0);
  const [index, setIndex] = useState(0);
  const [card, setCard] = useState(0);
  const [paused, setPaused] = useState(false);
  const [share, setShare] = useState<null | "busy" | { file: File; url: string; can: boolean }>(null);
  const [toast, setToast] = useState<string | null>(null);
  const slides = useMemo(() => buildSlides(data, setCard), [data]);
  const images = useMemo(() => slideImages(data), [data]);
  const slide = slides[index];
  const seconds = slide.dur ?? SECONDS;
  const cards = (data.books ? 1 : 0) + (data.manga ? 1 : 0);
  const loaded = ready >= images.length;

  // Tout est chargé avant le premier écran ; une image lente ne bloque pas plus de 12 s
  useEffect(() => {
    let alive = true;
    const keep = images.map((src) => {
      const im = new Image();
      im.onload = im.onerror = () => { if (alive) setReady((n) => n + 1); };
      im.src = src;
      return im;
    });
    const t = setTimeout(() => { if (alive) setReady(images.length); }, 12000);
    return () => { alive = false; clearTimeout(t); keep.forEach((im) => { im.onload = im.onerror = null; }); };
  }, [images]);

  const go = useCallback((d: number) => setIndex((i) => Math.min(slides.length - 1, Math.max(0, i + d))), [slides.length]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    document.addEventListener("keydown", key);
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", key); document.body.style.overflow = old; };
  }, [go, onClose]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  /** Image de 1080 × 1920 de l'écran affiché, sans barre de progression ni bouton. */
  const makeImage = async () => {
    const root = phone.current!;
    const el = slide.final ? (root.querySelectorAll<HTMLElement>(".wy-card")[card] ?? root.querySelector<HTMLElement>(".wy-card")!) : root.querySelector<HTMLElement>(".wy-slide")!;
    const [{ toBlob }, css] = await Promise.all([import("html-to-image"), loadFonts(root), document.fonts.ready]);
    const height = root.style.height;
    root.classList.add("snap");
    root.style.height = "640px";
    try {
      root.querySelectorAll<HTMLElement>("[data-count]").forEach((e) => { e.textContent = nb(Number(e.dataset.count)); });
      await nextFrame();
      // includeQueryParams : sans lui, toutes les couvertures passées par /api/image-proxy seraient la même
      const opt = { includeQueryParams: true, pixelRatio: 3, width: 360, height: 640, fontEmbedCSS: css, backgroundColor: "#1C1720" };
      // Safari oublie parfois les images au premier passage : on en fait un pour rien
      if (/^((?!chrome|android|crios).)*safari/i.test(navigator.userAgent)) await toBlob(el, opt);
      const blob = await toBlob(el, opt);
      if (!blob) throw new Error("image vide");
      return new File([blob], `swena-wrapped-${data.year}.png`, { type: "image/png" });
    } finally {
      root.classList.remove("snap");
      root.style.height = height;
    }
  };

  const openShare = async () => {
    if (share) return;
    setPaused(true);
    setShare("busy");
    try {
      await nextFrame();
      const file = await makeImage();
      setShare({ file, url: URL.createObjectURL(file), can: !!navigator.canShare?.({ files: [file] }) });
    } catch {
      setShare(null);
      setPaused(false);
      setToast("Impossible de créer l'image, réessaie");
    }
  };
  const closeShare = () => {
    if (share && share !== "busy") { const { url } = share; setTimeout(() => URL.revokeObjectURL(url), 4000); }
    setShare(null);
    setPaused(false);
  };
  const send = async (how: "share" | "save") => {
    if (!share || share === "busy") return;
    try {
      if (how === "share") await navigator.share({ files: [share.file] });
      else {
        const a = document.createElement("a");
        a.href = share.url;
        a.download = share.file.name;
        a.click();
        setToast("Image enregistrée");
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setToast("Partage impossible ici, enregistre l'image");
    }
  };

  // Toucher à gauche / à droite ; garder le doigt posé met en pause
  const press = useRef<{ t: number; x: number } | null>(null);
  const down = (e: React.PointerEvent) => {
    if (share || (e.target as HTMLElement).closest("button")) return;
    press.current = { t: Date.now(), x: e.clientX };
    if (!slide.final) setPaused(true);
  };
  const up = (e: React.PointerEvent) => {
    const p = press.current;
    press.current = null;
    if (!p || share) return;
    setPaused(false);
    if (Date.now() - p.t > 260 || Math.abs(e.clientX - p.x) > 12) return;
    const r = phone.current!.getBoundingClientRect();
    go(e.clientX - r.left < r.width * 0.33 ? -1 : 1);
  };
  const cancel = () => { if (press.current) { press.current = null; setPaused(false); } };

  if (!loaded) return <WrappedYearNotice title={String(data.year)} text="Préparation de ton Wrapped" progress={(ready / images.length) * 100} />;

  // Installée, l'app commence sous la barre d'état ; ailleurs on laisse la place de l'encoche
  const top = `calc(14px + var(--sat) / ${stage.scale})`;
  const bottom = (n: number) => `calc(${n}px + env(safe-area-inset-bottom) / ${stage.scale})`;
  const d = slide.dark ? "d" : "";
  return (
    <Frame stage={stage} phoneRef={phone} className={paused ? "paused" : ""} onPointerDown={down} onPointerUp={up} onPointerCancel={cancel} onPointerLeave={cancel} onContextMenu={(e) => { if (!share) e.preventDefault(); }}>
      <div className={`wy-bars ${d}`} style={{ top, "--dur": `${seconds}s` } as React.CSSProperties}>
        {slides.map((s, i) => (
          <i key={s.key} className={i < index || (i === index && s.final) ? "done" : i === index ? "on" : ""}>
            <b onAnimationEnd={i === index ? () => go(1) : undefined} />
          </i>
        ))}
      </div>
      <div className={`wy-tools ${d}`} style={{ top: `calc(26px + var(--sat) / ${stage.scale})` }}>
        {!slide.final && (
          <button type="button" onClick={openShare} aria-label="Partager cet écran">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V3" /><path d="M8 7l4-4 4 4" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></svg>
          </button>
        )}
        <button type="button" onClick={onClose} aria-label="Fermer">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <div key={slide.key} className={`wy-slide ${slide.dark ? "dark" : ""} ${slide.manga ? "m" : ""} ${slide.final ? "final" : ""}`} style={slide.bg ? { background: slide.bg } : undefined}>
        {slide.art && <div className={`wy-art ${index % 3 === 1 ? "flip" : ""}`} style={{ backgroundImage: `url(/wrapped/${slide.art}.webp)` }} />}
        {slide.render()}
      </div>
      {slide.final && (
        <>
          {cards > 1 && <div className="wy-nav" style={{ bottom: bottom(76) }}><i className={card === 0 ? "on" : ""} /><i className={card === 1 ? "on" : ""} /></div>}
          <button type="button" className="wy-btn wy-share" style={{ bottom: bottom(18) }} onClick={openShare}>{cards > 1 ? `Partager la carte ${card === 0 ? "Livres" : "Manga"}` : "Partager mon Wrapped"}</button>
        </>
      )}
      {share && (
        <div className="wy-prev">
          {share === "busy" ? <p>Préparation de l&apos;image</p> : (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={share.url} alt="Aperçu de l'image à partager" />
              <div className="wy-acts">
                {share.can && <button type="button" className="wy-btn" onClick={() => send("share")}>Partager</button>}
                <button type="button" className={`wy-btn ${share.can ? "alt" : ""}`} onClick={() => send("save")}>Enregistrer</button>
              </div>
              <button type="button" className="wy-back" onClick={closeShare}>Retour</button>
            </>
          )}
        </div>
      )}
      {toast && <div className="wy-toast">{toast}</div>}
    </Frame>
  );
}
