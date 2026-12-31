"use client";

import { useEffect, useState } from "react";
import { Button, Modal } from "./ui";
import { LogoCloud, LogoLockup } from "./SwenaLogo";
import { inviteUrl } from "../lib/invite";

/** Repère d'angle du QR code, arrondi (7 modules de côté). */
function Eye({ x, y }: { x: number; y: number }) {
  return (
    <>
      <rect x={x + 0.5} y={y + 0.5} width="6" height="6" rx="1.9" fill="none" stroke="#5A1DCA" strokeWidth="1" />
      <rect x={x + 2} y={y + 2} width="3" height="3" rx="1" fill="#723FD1" />
    </>
  );
}

/**
 * QR code aux couleurs de Swena, dessiné sur l'appareil (le lien n'est envoyé à aucun service).
 * Toujours violet foncé sur blanc : le contraste reste suffisant pour tous les appareils photo, en mode sombre aussi.
 */
function QrCode({ value }: { value: string }) {
  const [qr, setQr] = useState<{ size: number; path: string } | null>(null);
  useEffect(() => {
    let alive = true;
    import("@zxing/library")
      .then(({ QRCodeEncoder, QRCodeDecoderErrorCorrectionLevel }) => {
        // Niveau M : 15 % du code peut être caché, le nuage du centre en couvre environ 5 %
        const m = QRCodeEncoder.encode(value, QRCodeDecoderErrorCorrectionLevel.M).getMatrix();
        const size = m.getWidth();
        const eye = (x: number, y: number) => (y < 7 && (x < 7 || x >= size - 7)) || (y >= size - 7 && x < 7);
        const logo = (x: number, y: number) => Math.abs(x - (size - 1) / 2) < size * 0.12 && Math.abs(y - (size - 1) / 2) < size * 0.085;
        const on = (x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size && !eye(x, y) && !logo(x, y) && m.get(x, y) === 1;
        // Des points ronds, reliés entre voisins d'une même ligne
        let path = "";
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
          if (!on(x, y) || on(x - 1, y)) continue;
          let n = 1;
          while (on(x + n, y)) n++;
          path += `M${x + 0.5} ${y + 0.04}h${n - 1}a.46 .46 0 0 1 0 .92h-${n - 1}a.46 .46 0 0 1 0 -.92z`;
        }
        if (alive) setQr({ size, path });
      })
      .catch(() => { /* le lien reste disponible en dessous */ });
    return () => { alive = false; };
  }, [value]);

  return (
    <div className="flex w-full max-w-[270px] flex-col items-center gap-3 rounded-[28px] p-3 pb-3.5" style={{ background: "linear-gradient(160deg, #AA8CE2, #723FD1 45%, #5A1DCA)" }}>
      <div className="relative aspect-square w-full rounded-[20px] bg-white p-[18px]">
        {qr && (
          <>
            <svg viewBox={`0 0 ${qr.size} ${qr.size}`} role="img" aria-label="QR code d'invitation" className="h-full w-full">
              <path d={qr.path} fill="#5A1DCA" />
              <Eye x={0} y={0} /><Eye x={qr.size - 7} y={0} /><Eye x={0} y={qr.size - 7} />
            </svg>
            <LogoCloud className="absolute left-1/2 top-1/2 w-[42px] -translate-x-1/2 -translate-y-1/2 text-[#723FD1]" />
          </>
        )}
      </div>
      <LogoLockup mono className="h-[20px] w-auto text-white" />
    </div>
  );
}

/** QR code à faire scanner, et le même lien à envoyer ou à copier. */
export default function InviteShare({ userId, universe }: { userId: string; universe?: "books" | "manga" }) {
  const [copied, setCopied] = useState(false);
  const link = inviteUrl(userId, universe);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* presse-papiers indisponible : le lien reste affiché */ }
  };
  const send = async () => {
    if (!navigator.share) return copy();
    const text = universe === "manga"
      ? "Rejoins-moi sur Swena : suis tes mangas, note tes chapitres et vois ce que lisent tes amis. C'est gratuit."
      : "Rejoins-moi sur Swena : suis tes lectures, fixe-toi des objectifs et vois ce que lisent tes amis. C'est gratuit.";
    try {
      await navigator.share({ title: "Rejoins-moi sur Swena", text, url: link });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) await copy();
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <QrCode value={link} />
      <p className="max-w-[290px] text-center text-[13px] leading-relaxed text-muted">
        Fais scanner ce code avec l&apos;appareil photo : ton ami découvre Swena, crée son compte et l&apos;installe.
      </p>
      <Button onClick={send} className="w-full py-3">Envoyer le lien</Button>
      <div className="flex w-full items-center gap-2 rounded-xl border border-line bg-input px-3 py-2.5">
        <span className="min-w-0 flex-1 truncate text-[11.5px] text-muted">{link.replace(/^https?:\/\//, "")}</span>
        <button type="button" onClick={copy} className="shrink-0 text-[12px] font-semibold text-violet-deep">{copied ? "Copié ✓" : "Copier"}</button>
      </div>
    </div>
  );
}

export function InviteModal({ open, onClose, userId, universe }: { open: boolean; onClose: () => void; userId: string; universe?: "books" | "manga" }) {
  return (
    <Modal open={open} onClose={onClose} title="Inviter un ami">
      <InviteShare userId={userId} universe={universe} />
    </Modal>
  );
}
