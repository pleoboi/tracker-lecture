import { useEffect, useState } from "react";

/**
 * Mobile : la conversation occupe exactement la zone visible (clavier exclu), comme WhatsApp.
 * Sur iPhone le clavier ne réduit pas la page : il la fait glisser vers le haut, et l'en-tête, le fil
 * et la saisie se retrouvaient décalés (le message qu'on vient d'envoyer passait sous le clavier).
 */
export function useChatViewport(): { className: string; style?: React.CSSProperties } {
  const [vv, setVv] = useState<{ top: number; height: number; kb: boolean } | null>(null);
  useEffect(() => {
    const v = window.visualViewport;
    const mq = window.matchMedia("(max-width: 767px)");
    if (!v) return;
    const update = () => {
      if (!mq.matches) { setVv(null); return; }
      if (v.offsetTop !== 0 || window.scrollY !== 0) window.scrollTo(0, 0);
      setVv({ top: v.offsetTop, height: v.height, kb: window.innerHeight - v.height > 120 });
    };
    update();
    v.addEventListener("resize", update);
    v.addEventListener("scroll", update);
    mq.addEventListener("change", update);
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      v.removeEventListener("resize", update);
      v.removeEventListener("scroll", update);
      mq.removeEventListener("change", update);
      document.documentElement.style.overflow = prev;
    };
  }, []);
  return {
    className: vv ? "fixed inset-x-0 z-[70] flex flex-col bg-paper px-5 pt-3" : "flex h-[calc(100dvh-190px)] flex-col pt-3 md:h-[calc(100dvh-140px)]",
    style: vv ? { top: vv.top, height: vv.height, paddingTop: "max(var(--sat), 0.75rem)", paddingBottom: vv.kb ? 6 : "max(env(safe-area-inset-bottom), 10px)" } : undefined,
  };
}
