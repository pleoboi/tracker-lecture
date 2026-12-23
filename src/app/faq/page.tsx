import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SiteFooter, CONTACT_EMAIL } from "../../components/SiteChrome";

export const metadata: Metadata = {
  title: "FAQ · Swena",
  description: "Les réponses aux questions fréquentes sur Swena : compte, données, installation, import.",
};

const QUESTIONS: { q: string; a: React.ReactNode }[] = [
  {
    q: "Swena, c'est quoi ?",
    a: "Un carnet de lecture vivant. Tu notes ce que tu lis, tu vois ta progression et tes statistiques, et tu partages tout ça avec tes amis lecteurs, côté livres comme côté manga.",
  },
  {
    q: "Est-ce gratuit ?",
    a: "Oui, Swena est gratuit sur mobile et sur ordinateur.",
  },
  {
    q: "Comment ajouter un livre ?",
    a: "Appuie sur le bouton + (en haut de l'accueil sur ordinateur), puis cherche ton livre par son titre ou scanne son code-barres. La couverture, le résumé, l'année et le nombre de pages sont récupérés automatiquement.",
  },
  {
    q: "Puis-je me connecter avec Google ?",
    a: "Oui. Tu peux créer ton compte et te connecter avec Google, ou avec une adresse e-mail et un mot de passe.",
  },
  {
    q: "Je viens de Goodreads, puis-je importer mon historique ?",
    a: "Oui, l'import se fait depuis la page Mon compte.",
  },
  {
    q: "Comment installer Swena sur mon téléphone ?",
    a: (
      <>
        Sur iPhone : bouton Partager, puis « Sur l&apos;écran d&apos;accueil ». Sur Android : menu ⋮, puis « Ajouter à l&apos;écran d&apos;accueil ». L&apos;application s&apos;ouvre ensuite comme une vraie app.{" "}
        <Link href="/installer" className="font-semibold text-violet-deep underline underline-offset-2">Voir le guide pas à pas</Link>.
      </>
    ),
  },
  {
    q: "Qui peut voir mes lectures ?",
    a: "Tes amis voient ton activité. Tu peux passer ton compte en privé dans Mon compte, et rendre privées tes notes de session et tes citations.",
  },
  {
    q: "Comment supprimer mon compte ?",
    a: "Dans Mon compte, tu peux supprimer ton compte. Tes livres, sessions de lecture, statistiques et ton profil sont alors définitivement supprimés.",
  },
  {
    q: "Une question, un problème, une idée ?",
    a: (
      <>
        Écris-nous à{" "}
        <a className="text-violet-deep underline underline-offset-2" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </>
    ),
  },
];

export default function FaqPage() {
  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <SiteHeader current="faq" />

      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <p className="text-[11px] font-bold uppercase tracking-wider text-violet-deep">Aide</p>
        <h1 className="mt-1.5 font-serif text-[34px] font-black leading-tight text-ink">Questions fréquentes</h1>
        <p className="mt-2 text-[14px] text-muted">Tout ce qu&apos;il faut savoir pour bien démarrer sur Swena.</p>

        <div className="mt-8 flex flex-col gap-2.5">
          {QUESTIONS.map(({ q, a }) => (
            <details key={q} className="group rounded-2xl border border-line bg-card px-5 py-4 transition-colors duration-[140ms] open:border-violet/40">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-serif text-[16px] font-bold text-ink [&::-webkit-details-marker]:hidden">
                {q}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0 text-muted transition-transform duration-[140ms] group-open:rotate-180">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </summary>
              <p className="mt-3 text-[14px] leading-relaxed text-ink-2">{a}</p>
            </details>
          ))}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
