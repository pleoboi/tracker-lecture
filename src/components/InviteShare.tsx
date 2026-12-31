"use client";

import { useEffect, useState } from "react";
import { Button, Modal } from "./ui";
import { LogoCloud } from "./SwenaLogo";
import { inviteUrl } from "../lib/invite";

/** QR code dessiné sur l'appareil (le lien n'est envoyé à aucun service). Toujours sombre sur blanc : lisible en mode sombre aussi. */
function QrCode({ value }: { value: string }) {
  const [qr, setQr] = useState<{ size: number; path: string } | null>(null);
  useEffect(() => {
    let alive = true;
    import("@zxing/library")
      .then(({ QRCodeEncoder, QRCodeDecoderErrorCorrectionLevel }) => {
        // Niveau M : 15 % du code peut être caché, le nuage du centre en couvre environ 4 %
        const m = QRCodeEncoder.encode(value, QRCodeDecoderErrorCorrectionLevel.M).getMatrix();
        const size = m.getWidth();
        let path = "";
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (m.get(x, y) === 1) path += `M${x} ${y}h1v1h-1z`;
        if (alive) setQr({ size, path });
      })
      .catch(() => { /* le lien reste disponible en dessous */ });
    return () => { alive = false; };
  }, [value]);

  return (
    <div className="relative aspect-square w-full max-w-[250px] rounded-3xl border border-line bg-white p-5">
      {qr && (
        <>
          <svg viewBox={`0 0 ${qr.size} ${qr.size}`} role="img" aria-label="QR code d'invitation" shapeRendering="crispEdges" className="h-full w-full">
            <path d={qr.path} fill="#241b33" />
          </svg>
          <span className="absolute left-1/2 top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-xl bg-white text-[#723fd1]">
            <LogoCloud className="w-8" />
          </span>
        </>
      )}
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
