"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "../../components/SiteChrome";

type Platform = "ios" | "android" | "desktop";

const ShareIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="inline h-[18px] w-[18px] align-[-3px]" aria-hidden="true">
    <path d="M12 3v12M8 7l4-4 4 4" /><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
  </svg>
);
const DotsIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="inline h-[18px] w-[18px] align-[-3px]" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
);
const KebabIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="inline h-[18px] w-[18px] align-[-3px]" aria-hidden="true"><circle cx="12" cy="5" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="12" cy="19" r="1.8" /></svg>
);
const PlusSquare = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="inline h-[18px] w-[18px] align-[-3px]" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><path d="M12 8v8M8 12h8" /></svg>
);

const STEPS: Record<Platform, { title: string; body: React.ReactNode }[]> = {
  ios: [
    { title: "Ouvre Swena dans Safari", body: <>Le site doit être ouvert dans <b>Safari</b>, le navigateur bleu avec une boussole. Si tu as reçu le lien dans une autre appli (Instagram, WhatsApp, Messenger…), touche le lien, puis <b>« Ouvrir dans Safari »</b>.</> },
    { title: "Touche le bouton Partager", body: <>En bas de l&apos;écran, touche le bouton <b>Partager</b> <span className="rounded-md border border-line bg-card px-1.5 py-0.5 text-violet-deep"><ShareIcon /></span> (un carré avec une flèche vers le haut). Sur les iPhone récents, il est parfois caché dans le menu <span className="rounded-md border border-line bg-card px-1.5 py-0.5 text-violet-deep"><DotsIcon /></span> en bas à droite : touche d&apos;abord ce menu.</> },
    { title: "Choisis « Sur l'écran d'accueil »", body: <>Fais défiler la liste vers le haut jusqu&apos;à trouver <b>« Sur l&apos;écran d&apos;accueil »</b> <span className="rounded-md border border-line bg-card px-1.5 py-0.5 text-violet-deep"><PlusSquare /></span>, puis touche-le. S&apos;il propose <b>« Ouvrir comme app web »</b>, laisse-le activé.</> },
    { title: "Touche « Ajouter »", body: <>En haut à droite, touche <b>« Ajouter »</b>. L&apos;icône Swena apparaît sur ton écran d&apos;accueil, comme n&apos;importe quelle appli.</> },
    { title: "Ouvre Swena depuis l'icône", body: <>À partir de maintenant, ouvre toujours Swena <b>depuis cette icône</b> (et non depuis Safari) : tu auras l&apos;écran en plein format, sans barre de navigateur, et les notifications.</> },
  ],
  android: [
    { title: "Ouvre Swena dans Chrome", body: <>Va sur Swena avec <b>Chrome</b>. Si le lien vient d&apos;une autre appli, touche <b>« Ouvrir dans Chrome »</b>.</> },
    { title: "Ouvre le menu", body: <>En haut à droite, touche les trois points <span className="rounded-md border border-line bg-card px-1.5 py-0.5 text-violet-deep"><KebabIcon /></span>.</> },
    { title: "Touche « Installer l'application »", body: <>Choisis <b>« Installer l&apos;application »</b> (ou <b>« Ajouter à l&apos;écran d&apos;accueil »</b> selon ton téléphone), puis confirme avec <b>« Installer »</b>.</> },
    { title: "Ouvre Swena depuis l'icône", body: <>L&apos;icône Swena est maintenant sur ton écran d&apos;accueil. Ouvre-la : Swena s&apos;affiche en plein écran, comme une vraie appli.</> },
  ],
  desktop: [
    { title: "Ouvre Swena dans Chrome ou Edge", body: <>Va sur Swena avec <b>Chrome</b> ou <b>Edge</b> (Safari sur Mac : menu Fichier, puis « Ajouter au Dock »).</> },
    { title: "Clique sur l'icône d'installation", body: <>À droite de la barre d&apos;adresse, clique sur l&apos;icône <b>« Installer »</b> (un écran avec une flèche vers le bas). Sinon, ouvre le menu <span className="rounded-md border border-line bg-card px-1.5 py-0.5 text-violet-deep"><KebabIcon /></span>, puis <b>« Installer Swena »</b>.</> },
    { title: "Confirme", body: <>Clique sur <b>« Installer »</b>. Swena s&apos;ouvre dans sa propre fenêtre et reste dans ta barre des tâches.</> },
  ],
};

const LABEL: Record<Platform, string> = { ios: "iPhone / iPad", android: "Android", desktop: "Ordinateur" };

/** Guide pas à pas pour installer Swena comme une appli (l'ordre des explications dépend de ton appareil). */
export default function InstallerPage() {
  const [platform, setPlatform] = useState<Platform>("ios");
  const [installed, setInstalled] = useState(false);
  const [prompt, setPrompt] = useState<(Event & { prompt: () => Promise<void> }) | null>(null);

  useEffect(() => {
    const ua = navigator.userAgent;
    const iOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setPlatform(iOS ? "ios" : /Android/i.test(ua) ? "android" : "desktop");
    setInstalled(window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as Event & { prompt: () => Promise<void> }); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  const steps = STEPS[platform];

  return (
    <div className="min-h-dvh bg-paper">
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-5 pb-20 pt-10">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-deep">Installation</p>
        <h1 className="mt-1.5 font-serif text-[34px] font-black leading-tight text-ink">Installe Swena sur ton téléphone</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-muted">
          Swena est un site qui devient une vraie appli une fois ajouté à ton écran d&apos;accueil : une icône, le plein écran, et les notifications (messages, clubs, amis). Ça prend moins d&apos;une minute, et c&apos;est gratuit.
        </p>

        {installed && (
          <p className="mt-5 rounded-2xl border border-violet/30 bg-violet-soft px-4 py-3 text-[13.5px] font-semibold text-violet-deep">Swena est déjà installée sur cet appareil. Tu peux la retrouver sur ton écran d&apos;accueil.</p>
        )}

        <div className="mt-6 grid grid-cols-3 gap-1 rounded-full border border-line bg-card p-1">
          {(["ios", "android", "desktop"] as const).map((p) => (
            <button key={p} type="button" onClick={() => setPlatform(p)} className={`rounded-full py-2 text-[12.5px] font-semibold transition-colors ${platform === p ? "bg-violet text-cream" : "text-muted hover:text-ink"}`}>
              {LABEL[p]}
            </button>
          ))}
        </div>

        {prompt && platform !== "ios" && (
          <button type="button" onClick={() => void prompt.prompt()} className="mt-5 w-full rounded-2xl bg-violet py-3.5 text-[15px] font-bold text-cream transition-transform active:scale-[0.98]">
            Installer Swena maintenant
          </button>
        )}

        <ol className="mt-6 flex flex-col gap-3">
          {steps.map((s, i) => (
            <li key={s.title} className="flex gap-4 rounded-2xl border border-line bg-card p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet font-serif text-[17px] font-black text-cream">{i + 1}</span>
              <div className="min-w-0">
                <h2 className="font-serif text-[16px] font-bold text-ink">{s.title}</h2>
                <p className="mt-1 text-[14px] leading-relaxed text-ink-2">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-8 rounded-2xl border border-dashed border-line px-4 py-4 text-[13px] leading-relaxed text-muted">
          <b className="text-ink">Ça ne marche pas ?</b> Vérifie que tu es bien dans <b>{platform === "ios" ? "Safari" : platform === "android" ? "Chrome" : "Chrome ou Edge"}</b>{" "}et pas dans le navigateur d&apos;une autre appli. Sur iPhone, l&apos;option n&apos;apparaît pas dans une fenêtre de navigation privée. Écris-nous depuis le formulaire en bas de l&apos;accueil et on t&apos;aide.
        </div>

        <div className="mt-6 text-center">
          <Link href="/accueil" className="text-[13px] font-semibold text-violet-deep hover:underline">Retour à Swena</Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
