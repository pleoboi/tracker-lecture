// Une liste publique : livres cliquables (fiche publique), rang sous chaque couverture. Lisible sans compte.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "../../../../lib/supabase-server";
import { publicCatalog, publicMemberList } from "../../../../lib/publicData.server";
import { norm, type CatalogBook } from "../../../../lib/explore";
import { CANONICAL_GENRES } from "../../../../lib/genres";
import { listBySlug, matchList, genreListFromSlug, topRows, TOP_SLUG, TOP_MIN_RATINGS, type ListRow } from "../../../../lib/curatedLists";
import { SiteHeader, SiteFooter } from "../../../../components/SiteChrome";

export const revalidate = 600;

type P = { params: Promise<{ slug: string }> };
type Head = { title: string; blurb: string; source: string; rows: ListRow[]; fixed: boolean };

const lastWord = (a: string) => norm(a).split(" ").pop() ?? "";
const cleanTitle = (t: string) => norm(t.replace(/\([^)]*\)/g, " "));

async function resolve(slug: string): Promise<Head | null> {
  const catalog = await publicCatalog();
  if (slug.startsWith("m-")) {
    const l = await publicMemberList(slug.slice(2));
    if (!l) return null;
    const rows: ListRow[] = l.items.map((it, i) => {
      const book: CatalogBook | null = catalog.find((c) => lastWord(c.author) === lastWord(it.author) && cleanTitle(c.title) === cleanTitle(it.title)) ?? null;
      return { label: String(i + 1), author: it.author, title: it.title, book: book ?? { key: `x${i}`, id: 0, title: it.title, author: it.author, cover: it.cover } as CatalogBook };
    });
    return { title: l.title, blurb: l.description ?? "", source: `Liste de ${l.owner}${l.likes ? ` · ${l.likes} j'aime` : ""}`, rows, fixed: true };
  }
  const list = listBySlug(slug);
  if (list) {
    const r = matchList(list, catalog);
    return { title: list.title, blurb: list.blurb, source: `Source : ${list.source}`, rows: list.entries.every((e) => /^\d{4}$/.test(e[0])) ? [...r].reverse() : r, fixed: false };
  }
  if (slug === TOP_SLUG) return { title: "Top 500 Swena", blurb: `Les livres classés par note moyenne des membres, mis à jour automatiquement. Il faut au moins ${TOP_MIN_RATINGS} notes pour y figurer.`, source: "Calculé en direct sur les notes des membres de Swena", rows: topRows(catalog), fixed: true };
  const g = genreListFromSlug(slug, catalog, CANONICAL_GENRES);
  return g ? { ...g, source: "Calculée sur les notes des membres de Swena", fixed: true } : null;
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params;
  const h = await resolve(slug).catch(() => null);
  return h ? { title: `${h.title} · Listes Swena`, description: h.blurb || undefined } : { title: "Liste · Swena" };
}

export default async function PublicListPage({ params }: P) {
  const { slug } = await params;
  const { data } = await (await createClient()).auth.getUser();
  if (data.user) redirect(slug.startsWith("m-") ? `/listes/${slug.slice(2)}` : `/communaute/listes/${slug}`);
  const head = await resolve(slug);
  if (!head) notFound();
  const found = head.rows.filter((r) => r.book);
  const shown = head.fixed ? head.rows : found;

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-8 md:py-12">
        <Link href="/decouvrir/listes" className="text-[13px] font-semibold text-muted hover:text-ink">← Listes</Link>
        <h1 className="mt-2 font-serif text-[30px] font-black leading-tight text-ink">{head.title}</h1>
        {head.blurb && <p className="mt-1 text-[14.5px] text-ink-2">{head.blurb}</p>}
        <p className="mt-1 text-[12px] text-muted">{head.source}</p>
        <p className="mt-4 text-[13px] font-semibold text-violet-deep">{head.fixed ? `${shown.length} livres` : `${found.length} sur ${head.rows.length} dans Swena`}</p>

        <ul className="mt-4 grid grid-cols-4 gap-x-3 gap-y-5 sm:grid-cols-5 md:grid-cols-6">
          {shown.map((r, i) => {
            const bk = r.book;
            const clickable = !!bk && bk.id > 0;
            const tile = (
              <span className="block aspect-[2/3] w-full overflow-hidden rounded-[4px] bg-card ring-1 ring-line transition-[transform,box-shadow] duration-200 group-hover:-translate-y-1 group-hover:ring-2 group-hover:ring-violet/70">
                {bk?.cover
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={bk.cover} alt={bk.title} loading="lazy" className="h-full w-full object-cover" />
                  : <span className="flex h-full items-center justify-center p-1 text-center text-[8px] font-semibold leading-tight text-muted">{r.title}</span>}
              </span>
            );
            const rank = <span className="mt-1 block text-center text-[11px] font-semibold text-muted">{r.label}</span>;
            return (
              <li key={`${r.label}-${i}`} className={bk ? "" : "opacity-60"}>
                {clickable ? <Link href={`/l/${bk!.id}`} className="group block">{tile}{rank}</Link> : <div className="group">{tile}{rank}</div>}
              </li>
            );
          })}
        </ul>

        <div className="mt-10 rounded-2xl border border-line bg-card p-5 text-center">
          <p className="font-serif text-[17px] font-bold text-ink">Garde cette liste et crée les tiennes</p>
          <p className="mt-1 text-[13.5px] text-muted">Avec un compte gratuit, tu suis ta progression livre par livre et tu partages tes listes.</p>
          <Link href="/register" className="mt-4 inline-block rounded-xl bg-violet px-6 py-2.5 text-[14px] font-semibold text-cream transition-opacity hover:opacity-85">Créer mon compte</Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
