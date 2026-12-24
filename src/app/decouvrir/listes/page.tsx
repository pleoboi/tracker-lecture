// Listes publiques : lisibles sans compte (Top 500, prix littéraires, genres, listes de la communauté).
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "../../../lib/supabase-server";
import { publicCatalog, publicMemberLists } from "../../../lib/publicData.server";
import { CANONICAL_GENRES } from "../../../lib/genres";
import { LISTS, matchList, genresWithLists, genreSlug, topRows, TOP_SLUG } from "../../../lib/curatedLists";
import { SiteHeader, SiteFooter } from "../../../components/SiteChrome";
import { ListLine } from "../../../components/explore/ListLines";

export const revalidate = 600;
export const metadata: Metadata = { title: "Listes · Swena", description: "Le Top 500 Swena, les prix littéraires, les meilleurs livres par genre et les listes des membres." };

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mt-6 border-b border-line pb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-muted">{children}</h2>;
}

export default async function PublicListsPage() {
  const { data } = await (await createClient()).auth.getUser();
  if (data.user) redirect("/communaute/listes");

  const [catalog, members] = await Promise.all([publicCatalog(), publicMemberLists(12)]);
  const top = topRows(catalog);
  const prizes = LISTS.map((l) => { const rows = matchList(l, catalog); return { l, total: rows.length, found: rows.filter((r) => r.book) }; }).filter((c) => c.found.length > 0);
  const genres = genresWithLists(catalog, CANONICAL_GENRES);

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-8 md:py-12">
        <h1 className="font-serif text-[32px] font-black leading-tight text-ink">Listes</h1>
        <p className="mt-1 text-[14.5px] text-ink-2">Les livres préférés de la communauté, les prix littéraires et les sélections des membres.</p>

        {top.length > 0 && (
          <>
            <SectionTitle>Swena</SectionTitle>
            <ul><ListLine href={`/decouvrir/listes/${TOP_SLUG}`} title="Top 500 Swena" sub={`${top.length} livres · classé par note moyenne, mis à jour automatiquement`} covers={top.slice(0, 5).map((r) => ({ url: r.book!.cover, title: r.book!.title }))} /></ul>
          </>
        )}
        {members.length > 0 && (
          <>
            <SectionTitle>Listes de la communauté</SectionTitle>
            <ul>{members.map((l) => <ListLine key={l.id} href={`/decouvrir/listes/m-${l.id}`} title={l.title} sub={`${l.count} livres · par ${l.owner}${l.likes ? ` · ${l.likes} j'aime` : ""}`} covers={l.covers.map((url) => ({ url, title: l.title }))} />)}</ul>
          </>
        )}
        {prizes.length > 0 && (
          <>
            <SectionTitle>Prix et classements</SectionTitle>
            <ul>{prizes.map(({ l, total, found }) => <ListLine key={l.slug} href={`/decouvrir/listes/${l.slug}`} title={l.title} sub={`${found.length} sur ${total} dans Swena`} covers={found.slice(0, 5).map((r) => ({ url: r.book!.cover, title: r.book!.title }))} />)}</ul>
          </>
        )}
        {genres.length > 0 && (
          <>
            <SectionTitle>Par genre</SectionTitle>
            <ul>{genres.map(({ genre, books }) => <ListLine key={genre} href={`/decouvrir/listes/${genreSlug(genre)}`} title={genre} sub={`${books.length} livres · les mieux notés`} covers={books.slice(0, 5).map((b) => ({ url: b.cover, title: b.title }))} />)}</ul>
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
