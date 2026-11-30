import { SiteHeader, SiteFooter } from "./SiteChrome";

/** Mise en page commune aux pages légales (accessibles sans compte). */
export default function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <SiteHeader />

      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <h1 className="font-serif text-[32px] font-black leading-tight text-ink">{title}</h1>
        <p className="mt-2 text-[12px] text-muted">Dernière mise à jour : {updated}</p>
        <div className="legal-body mt-8 flex flex-col gap-6">{children}</div>
      </main>

      <SiteFooter />
    </div>
  );
}

/** Section titrée d'une page légale. */
export function LegalSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-serif text-[19px] font-bold text-ink">{title}</h2>
      <div className="flex flex-col gap-2 text-[14px] leading-relaxed text-ink-2">{children}</div>
    </section>
  );
}
